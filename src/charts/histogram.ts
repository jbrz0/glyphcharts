import { begin, LIT, type Options, xRule, yAxis } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { extent, fitScale, spread } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";

export type HistogramOptions = Options & {
  /** How many bins to aim for. The edges still land on round numbers. */
  bins?: number;
};

/** How often each size turns up. Takes the raw numbers. */
export function histogram(values: readonly number[], options: HistogramOptions = {}): Grid {
  const f = begin(options, 64, 14);
  const { grid, cs } = f;
  const data = values.filter(Number.isFinite);
  const [lo, hi] = extent(data);
  // Freedman and Diaconis would do, but a round bin width reads better than an ideal one
  const aim = options.bins ?? Math.max(5, Math.min(30, Math.ceil(Math.sqrt(data.length) * 1.4)));
  const raw = (hi - lo || 1) / aim;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const width = Number(
    ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw - 1e-12)! * mag).toPrecision(12),
  );
  const start = Math.floor(lo / width + 1e-9) * width;
  const n = Math.max(1, Math.floor((hi - start) / width + 1e-9) + 1);
  const counts = new Array<number>(n).fill(0);
  for (const v of data) counts[Math.min(n - 1, Math.floor((v - start) / width + 1e-9))]!++;

  const area = { ...f.area, h: Math.max(2, f.area.h - 1) };
  const scale = fitScale(0, Math.max(...counts), area.h, { zero: true, gap: 3, whole: true });
  const box = yAxis(f, area, scale);
  const w = Math.max(1, Math.floor(box.w / n));
  const base = box.y + box.h - 1;
  const edges = Array.from({ length: n + 1 }, (_, i) =>
    Number((start + i * width).toPrecision(10)),
  );
  const names = spread(
    edges.map((e) => scaleText(e)),
    edges.map((_, i) => i * w - 0.5),
    Math.min(box.w, n * w + 2),
    { gap: 2, measure: widthOf },
  );
  xRule(f, box.x, base, box.w);
  counts.forEach((c, i) => {
    const label = `${scaleText(edges[i]!)} to ${scaleText(edges[i + 1]!)}`;
    const id = grid.datum({ label, value: c, text: `${label}: ${c}` });
    grid.zone(box.x + i * w, box.y, w, box.h + 1, id);
    const eighths = c ? Math.max(1, Math.round((scale.at(c) - 0.5) * 8)) : 0;
    // Down to the axis itself, which runs through the middle of its row
    if (c && !cs.ascii && cs.name !== "box")
      for (let j = 0; j < w; j++)
        grid.set(box.x + i * w + j, base, "▀", {
          shade: i % 2 ? 3 : 4,
          role: "fill",
          series: 0,
          datum: id,
        });
    for (let k = 0; k * 8 < eighths; k++)
      for (let j = 0; j < w; j++)
        grid.set(box.x + i * w + j, base - 1 - k, cs.up[Math.min(8, eighths - k * 8)]!, {
          shade: i % 2 ? 3 : 4,
          role: "fill",
          series: 0,
          datum: id,
        });
  });
  for (const l of names) grid.text(box.x + l.x, base + 1, l.text, { shade: 2, role: "label" });
  const lit = grid.data[f.lit];
  if (lit) {
    grid.light(f.lit);
    const text = lit.text;
    const x = Math.max(
      box.x,
      Math.min(box.x + box.w - widthOf(text), box.x + f.lit * w - (widthOf(text) >> 1)),
    );
    grid.text(x, box.y, text, LIT);
  }
  return grid;
}

const scaleText = (v: number) => String(Number(v.toPrecision(6)));
