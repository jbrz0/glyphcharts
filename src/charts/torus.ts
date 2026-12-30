import { items, type ItemsInput } from "../core/data.ts";
import { begin, LABEL, type Options, VALUE, widest } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster, shadeOf } from "../core/raster.ts";
import { widthOf } from "../core/text.ts";
import type { View } from "./surface.ts";

export type TorusOptions = Options &
  View & {
    /** How fat the ring is next to its size, 0.1 to 0.6. */
    fat?: number;
    /** How far each slice moves out from the middle. */
    apart?: number;
    names?: boolean;
    zoom?: number;
    /** Changes how bright a point is: around the ring and around the tube, both 0 to 1. */
    paint?: (hit: { around: number; tube: number; lit: number; slice: number }) => number;
  };

const RAD = Math.PI / 180;

/** A donut chart that is a donut: solid, lit, and able to turn. */
export function torus(data: ItemsInput, options: TorusOptions = {}): Grid {
  const list = items(data).filter((d) => d.value > 0);
  const f = begin(options, 64, 20);
  const { grid, cs, area } = f;
  const total = list.reduce((t, d) => t + d.value, 0);
  if (!total) return grid;
  const shares = list.map((d) => `${Math.round((d.value / total) * 100)}%`);
  const ids = list.map((d, i) =>
    grid.datum({ label: d.label, value: d.value, text: `${d.label} ${shares[i]}` }),
  );
  const nameW = widest(list.map((d, i) => `${d.label} ${shares[i]}`)) + 2;
  const named = options.names !== false && area.w >= nameW + 24 && list.length > 1;
  const w = area.w - (named ? nameW + 2 : 0);
  const r = new Raster(w, area.h);
  const depth = new Float32Array(r.w * r.h).fill(-Infinity);

  const tube = Math.max(0.1, Math.min(0.6, options.fat ?? 0.42));
  const apart = list.length > 1 ? (options.apart ?? 0.06) : 0;
  const tilt = (options.tilt ?? 50) * RAD;
  const turn = (options.turn ?? 0) * RAD;
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const [la, lh] = [(options.light?.[0] ?? -50) * RAD, (options.light?.[1] ?? 40) * RAD];
  // x to the right, y up the page, z toward the reader
  const sun = [Math.sin(la) * Math.cos(lh), Math.sin(lh), Math.cos(la) * Math.cos(lh)] as const;
  const dark = options.ink === "dark";
  const lift = f.lit >= 0 ? 0.1 : 0;
  const R = 1 - tube / 2;
  const t = tube / 2;
  const reach = 1 + apart + lift;
  const scale =
    Math.min(r.w / (2 * reach), r.h / (2 * (reach * Math.abs(st) + t * Math.abs(ct)))) *
    (options.zoom ?? 1);
  const [cx, cy] = [r.w / 2 - 0.5, r.h / 2 - 0.5];
  // Close enough together that no sample on the page is missed
  const rounds = Math.ceil(scale * 2 * Math.PI * 1.5);
  const loops = Math.max(24, Math.ceil(scale * t * 2 * Math.PI * 1.6));
  const loop = Array.from(
    { length: loops },
    (_, k) => [Math.cos((k / loops) * Math.PI * 2), Math.sin((k / loops) * Math.PI * 2)] as const,
  );
  let sum = 0;
  const ends = list.map((d) => (sum += d.value / total));
  const put = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    i: number,
    around: number,
    at: number,
  ) => {
    // Lean the ring toward the reader
    const [py, pz] = [y * st + z * ct, z * st - y * ct];
    const [my, mz] = [ny * st + nz * ct, nz * st - ny * ct];
    const [sx, sy] = [Math.round(cx + x * scale), Math.round(cy - py * scale)];
    if (sx < 0 || sy < 0 || sx >= r.w || sy >= r.h) return;
    const q = sy * r.w + sx;
    if (pz <= depth[q]!) return;
    depth[q] = pz;
    const face = nx * sun[0] + my * sun[1] + mz * sun[2];
    // A little shine, so it looks glazed
    const shine = Math.max(0, 2 * face * mz - sun[2]) ** 14 * 0.35;
    let lit = Math.max(0, Math.min(1, 0.14 + 0.78 * Math.max(0, face) + shine));
    if (options.paint) lit = options.paint({ around, tube: at, lit, slice: i });
    r.tone[q] = Math.max(0.04, dark ? 1 - lit : lit);
    r.owner[q] = i;
  };
  let i = 0;
  for (let k = 0; k < rounds; k++) {
    const around = (k + 0.5) / rounds;
    while (around > ends[i]! && i < list.length - 1) i++;
    const a = around * Math.PI * 2 + turn;
    const [ca, sa] = [Math.sin(a), Math.cos(a)];
    const mid = (((ends[i - 1] ?? 0) + ends[i]!) / 2) * Math.PI * 2 + turn;
    const out = apart + (f.lit === ids[i] ? lift : 0);
    const [ox, oy] = [Math.sin(mid) * out, Math.cos(mid) * out];
    for (let j = 0; j < loops; j++) {
      const [c, s] = loop[j]!;
      const d = R + t * c;
      put(ca * d + ox, sa * d + oy, s * t, ca * c, sa * c, s, i, around, j / loops);
    }
  }
  // The cut ends, flat
  if (list.length > 1)
    list.forEach((_, n) => {
      const [from, to] = [ends[n - 1] ?? 0, ends[n]!];
      const mid = ((from + to) / 2) * Math.PI * 2 + turn;
      const out = apart + (f.lit === ids[n] ? lift : 0);
      for (const [share, way] of [
        [from, -1],
        [to, 1],
      ] as const) {
        const a = share * Math.PI * 2 + turn;
        const [ca, sa] = [Math.sin(a), Math.cos(a)];
        const n2 = Math.ceil(t * scale * 1.5);
        for (let p = -n2; p <= n2; p++)
          for (let q = -n2; q <= n2; q++) {
            const [e, s] = [(p / n2) * t, (q / n2) * t];
            if (e * e + s * s > t * t) continue;
            put(
              ca * (R + e) + Math.sin(mid) * out,
              sa * (R + e) + Math.cos(mid) * out,
              s,
              way * sa,
              -way * ca,
              0,
              n,
              share,
              0,
            );
          }
      }
    });
  r.ink(grid, area.x, area.y, cs, (o, tone) => {
    const id = ids[Math.max(0, o)]!;
    return {
      shade: shadeOf(tone),
      role: f.lit === id ? "highlight" : "fill",
      series: Math.max(0, o),
      datum: id,
    };
  });
  if (named) {
    const x = w + 2;
    const step = list.length * 2 - 1 <= area.h ? 2 : 1;
    const top = area.y + Math.max(0, (area.h - (list.length * step - (step - 1))) >> 1);
    list.forEach((d, n) => {
      const y = top + n * step;
      if (y >= area.y + area.h) return;
      const lit = f.lit === ids[n];
      grid.zone(x, y, area.w - x, 1, ids[n]!);
      const name = f.fit(d.label, area.w - x - widthOf(shares[n]!) - 1);
      grid.text(
        x,
        y,
        name,
        lit
          ? { shade: 4, role: "highlight", datum: ids[n]! }
          : { ...LABEL, shade: 3, datum: ids[n]! },
      );
      grid.text(
        x + widthOf(name) + 1,
        y,
        shares[n]!,
        lit
          ? { shade: 4, role: "highlight", datum: ids[n]! }
          : { ...VALUE, shade: 2, datum: ids[n]! },
      );
    });
  }
  return grid;
}
