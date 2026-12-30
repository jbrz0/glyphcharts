import { table, type TableInput } from "../core/data.ts";
import { begin, LABEL, LIT, type Options, widest } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { extent } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";
import { legend, seriesStyle } from "./line.ts";

export type RadarOptions = Options & { max?: number; rings?: number };

/** One spoke per measure, one outline per series. */
export function radar(data: TableInput, options: RadarOptions = {}): Grid {
  const { labels, series } = table(data);
  const f = begin(options, 48, 18);
  const { grid, cs } = f;
  let area = { ...f.area };
  if (series.length > 1 && area.h > 9) {
    legend(
      f,
      0,
      area.y + area.h - 1,
      area.w,
      series.map((s) => s.name),
    );
    area = { ...area, h: area.h - 2 };
  }
  const n = labels.length;
  if (n < 3) return grid;
  const side = Math.min(widest(labels), Math.floor(area.w / 4));
  const angle = (i: number) => (i / n) * Math.PI * 2;
  // Room for a name above and below, and beside
  const r = Math.max(2, Math.min((area.h - 2) * 2 - 1, area.w - side * 2 - 3));
  const [cx, cy] = [area.w - 0.5, area.h * 2 - 0.5];
  const [, hi] = extent(series.flatMap((s) => s.values));
  const max = options.max ?? (hi || 1);
  const at = (i: number, v: number) =>
    [cx + Math.sin(angle(i)) * r * v, cy - Math.cos(angle(i)) * r * v] as [number, number];

  const web = new Raster(area.w, area.h);
  const rings = cs.ascii ? 1 : (options.rings ?? (r > 18 ? 4 : r > 9 ? 2 : 1));
  for (let k = 1; k <= rings; k++)
    web.path(
      labels.map((_, i) => at(i, k / rings)),
      -1,
      k === rings ? undefined : [1, 2],
      true,
    );
  for (let i = 0; i < n; i++) web.line(cx, cy, ...at(i, 1), -1, cs.ascii ? [1, 9] : [1, 2]);
  // Box and block have no fine slanted lines, so the web borrows braille
  web.ink(
    grid,
    0,
    area.y,
    cs,
    { shade: 0, role: "grid" },
    { thin: true, hand: cs.ascii ? "ascii" : "braille" },
  );
  if (cs.ascii)
    for (let y = area.y; y < area.y + area.h; y++)
      for (let x = 0; x < area.w; x++) if (grid.at(x, y) !== " ") grid.set(x, y, ".");

  for (let s = series.length - 1; s >= 0; s--) {
    const pts = series[s]!.values.map((v, i) => at(i, Math.max(0, Math.min(1, (v || 0) / max))));
    if (series.length === 1) {
      const fill = new Raster(area.w, area.h);
      fill.paint((x, y) =>
        y % 2 === 1 && x % 2 === ((y - 1) >> 1) % 2 && within(pts, x, y) ? 1 : 0,
      );
      if (!cs.ascii)
        fill.ink(
          grid,
          0,
          area.y,
          cs,
          { shade: 1, role: "fill", series: s },
          { thin: true, hand: "braille" },
        );
    }
    const r2 = new Raster(area.w, area.h);
    r2.path(pts, -1, cs.line === "braille" && s ? [3, 2] : undefined, true);
    r2.ink(grid, 0, area.y, cs, seriesStyle(s), {
      thin: true,
      hand: cs.line === "box" ? "braille" : cs.line,
    });
    if (series.length === 1)
      for (const [x, y] of pts)
        grid.set(Math.round(x) >> 1, area.y + (Math.round(y) >> 2), cs.point, seriesStyle(s));
  }
  series.forEach((s) =>
    labels.forEach((label, i) =>
      grid.datum({
        label,
        value: s.values[i]!,
        series: s.name || undefined,
        text: `${s.name ? `${s.name}, ` : ""}${label} ${f.say(s.values[i]!)}`,
      }),
    ),
  );
  for (let y = 0; y < area.h; y++)
    for (let x = 0; x < area.w; x++) {
      const [dx, dy] = [x * 2 + 0.5 - cx, y * 4 + 1.5 - cy];
      const i = Math.round(((Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1) * n) % n;
      const d = Math.hypot(dx, dy) / r;
      let best = 0;
      series.forEach((s, k) => {
        if (
          Math.abs((s.values[i] || 0) / max - d) <
          Math.abs((series[best]!.values[i] || 0) / max - d)
        )
          best = k;
      });
      grid.zone(x, area.y + y, 1, 1, best * n + i);
    }
  labels.forEach((label, i) => {
    const lit = f.lit >= 0 && f.lit % n === i;
    const d = grid.data[f.lit];
    const text = lit && d ? `${label} ${f.say(d.value!)}` : f.fit(label, Math.max(3, side));
    const [x, y] = at(i, 1);
    const s = Math.sin(angle(i));
    const c = Math.cos(angle(i));
    const w = widthOf(text);
    const col =
      Math.abs(s) < 0.2
        ? Math.round((x + 0.5) / 2 - w / 2)
        : s > 0
          ? Math.ceil((x + 1) / 2) + 1
          : Math.floor(x / 2) - 1 - w + 1;
    const row =
      Math.abs(s) < 0.2
        ? c > 0
          ? Math.floor(y / 4) - 1
          : Math.floor(y / 4) + 1
        : Math.floor((y + 0.5) / 4);
    grid.text(
      Math.max(0, Math.min(area.w - w, col)),
      area.y + Math.max(0, Math.min(area.h - 1, row)),
      text,
      lit ? LIT : { ...LABEL, datum: i },
    );
    if (lit && d) {
      const [px, py] = at(i, Math.max(0, Math.min(1, (d.value || 0) / max)));
      grid.set(Math.round(px) >> 1, area.y + (Math.round(py) >> 2), cs.point, LIT);
    }
  });
  return grid;
}

export function within(pts: readonly (readonly [number, number])[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
