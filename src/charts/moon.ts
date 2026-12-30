import { begin, LABEL, type Options } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster, shadeOf } from "../core/raster.ts";
import { widthOf } from "../core/text.ts";

export type MoonOptions = Options & {
  ink?: "light" | "dark";
  /** Which half is lit first. The other one, below the equator. */ south?: boolean;
};

const NAMES = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
];
/** Craters and seas: where, how big, how dark. */
const SPOTS = [
  [-0.35, 0.38, 0.3, 0.2],
  [0.28, 0.32, 0.22, 0.24],
  [0.5, 0.02, 0.16, 0.2],
  [-0.1, -0.1, 0.16, 0.12],
  [-0.58, -0.05, 0.2, 0.2],
  [-0.2, -0.52, 0.14, -0.14],
  [0.3, -0.45, 0.12, 0.1],
  [0.05, 0.68, 0.12, 0.14],
] as const;

export const moonName = (phase: number) => NAMES[Math.round((((phase % 1) + 1) % 1) * 8) % 8]!;

/** The moon at a point in its month: 0 is new, 0.5 is full. */
export function moon(phase: number, options: MoonOptions = {}): Grid {
  const f = begin(options, 24, 12);
  const { grid, cs, area } = f;
  const p = ((phase % 1) + 1) % 1;
  const name = moonName(p);
  const named = area.h > 6 && widthOf(name) <= area.w;
  const h = area.h - (named ? 2 : 0);
  const r = new Raster(area.w, h);
  const R = Math.min(r.w, r.h) / 2 - 0.5;
  const a = p * Math.PI * 2;
  const sun = [Math.sin(a) * (options.south ? -1 : 1), -Math.cos(a)] as const;
  const dark = options.ink === "dark";
  r.paint((x, y) => {
    const [dx, dy] = [(x + 0.5 - r.w / 2) / R, (r.h / 2 - y - 0.5) / R];
    const d = dx * dx + dy * dy;
    if (d > 1) return 0;
    const dz = Math.sqrt(1 - d);
    let lit = Math.max(0, dx * sun[0] + dz * sun[1]) ** 0.45;
    for (const [sx, sy, sr, deep] of SPOTS) {
      const q = Math.hypot(dx - sx, dy - sy) / sr;
      if (q < 1) lit *= 1 - deep * 1.6 * (1 - q * q * 0.6);
    }
    // The dark side keeps a rim, so a new moon is still there
    const rim = d > 0.9 ? 0.2 : 0.05;
    lit = Math.max(rim, Math.min(1, lit));
    return dark ? 1 - lit * 0.94 : lit;
  });
  const id = grid.datum({ label: name, value: p, text: name });
  r.ink(grid, area.x, area.y, cs, (_, tone) => ({
    shade: shadeOf(tone),
    role: "fill",
    series: 0,
    datum: id,
  }));
  if (named)
    grid.text((area.w - widthOf(name)) >> 1, area.y + area.h - 1, name, { ...LABEL, datum: id });
  if (f.lit === id) grid.light(id);
  return grid;
}
