import { table, type TableInput } from "../core/data.ts";
import { begin, LABEL, type Options, widest } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { spread } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";
import { draw, tracer } from "./line.ts";

export type RidgeOptions = Options & {
  /** How far a ridge may rise into the ones behind it, in lanes. */
  overlap?: number;
};

/** One curve behind another, the near ones hiding the far ones. */
export function ridge(data: TableInput, options: RidgeOptions = {}): Grid {
  const { labels, series } = table(data);
  const n = series.length;
  const f = begin(options, 64, n * 2 + 5);
  const { grid, cs, area } = f;
  if (!n) return grid;
  const names = series.map((s) => s.name);
  const labelW = Math.min(widest(names), Math.max(1, Math.floor(area.w * 0.25)));
  const x0 = labelW ? labelW + 1 : 0;
  const w = Math.max(2, area.w - x0);
  const foot = area.h > n + 2 ? 1 : 0;
  const h = Math.max(1, area.h - foot);
  const overlap = options.overlap ?? 2.4;
  const top = Math.max(1e-9, ...series.flatMap((s) => s.values.filter(Number.isFinite)));
  const low = Math.min(0, ...series.flatMap((s) => s.values.filter(Number.isFinite)));
  const lane = (h * 4 - 2) / (n - 1 + overlap);
  const r = new Raster(w, h);
  const dots = cs.line === "braille" || cs.line === "block";
  const m = labels.length;
  series.forEach((s, i) => {
    const id = grid.datum({
      label: s.name,
      series: s.name,
      text: `${s.name}, most ${f.say(Math.max(...s.values.filter(Number.isFinite)))} at ${labels[s.values.indexOf(Math.max(...s.values))] ?? ""}`,
    });
    const floor = h * 4 - 2 - (n - 1 - i) * lane;
    const ys = tracer(
      s.values.map((v, k) => [
        m > 1 ? (k * (w * 2 - 1)) / (m - 1) : 0,
        floor - ((v - low) / (top - low)) * lane * overlap,
      ]),
      "smooth",
      w * 2,
    );
    // Clear everything under this curve first: it stands in front
    if (dots) {
      for (let x = 0; x < r.w; x++) {
        if (Number.isNaN(ys[x]!)) continue;
        for (let j = Math.max(0, Math.floor(ys[x]!)); j < r.h; j++) r.tone[j * r.w + x] = 0;
      }
      for (let x = 1; x < r.w; x++)
        if (!Number.isNaN(ys[x - 1]!) && !Number.isNaN(ys[x]!))
          r.line(x - 1, ys[x - 1]!, x, ys[x]!, id);
    } else {
      for (let c = 0; c < w; c++)
        if (!Number.isNaN(ys[c * 2]!))
          for (let j = Math.max(0, Math.floor((ys[c * 2]! + 0.5) / 4)); j < h; j++)
            grid.set(x0 + c, area.y + j, " ");
      draw(f, { x: x0, y: area.y, w, h }, ys, { shade: 4, role: "mark", series: i, datum: id });
    }
    const row = area.y + Math.max(0, Math.min(h - 1, Math.round((floor - 1.5) / 4)));
    grid.zone(0, Math.round(row - lane / 4 + 1), area.w, Math.ceil(lane / 4), id);
    grid.text(0, row, f.fit(s.name, labelW), { ...LABEL, datum: id });
  });
  if (dots)
    r.ink(
      grid,
      area.x + x0,
      area.y,
      cs,
      (own) => ({ shade: 4, role: "mark", series: Math.max(0, own), datum: own }),
      { thin: true },
    );
  if (foot)
    for (const l of spread(
      labels,
      labels.map((_, i) => (m > 1 ? (i * (w - 1)) / (m - 1) : 0)),
      w,
      { measure: widthOf },
    ))
      grid.text(x0 + l.x, area.y + h, l.text, { ...LABEL, shade: 1 });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
