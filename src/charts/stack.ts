import { charset } from "../core/charset.ts";
import { table, type TableInput } from "../core/data.ts";
import { fillBands } from "../core/bands.ts";
import {
  type Area,
  begin,
  type Frame,
  LABEL,
  LIT,
  type Options,
  xRule,
  yAxis,
} from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { swatch } from "../core/regions.ts";
import { fitScale, spread } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";
import { legend, tracer } from "./line.ts";

export type StackOptions = Options & { curve?: "linear" | "smooth" };

/**
 * Layers next to each other need textures that can't be mistaken, and typed
 * characters are further apart than patterns of dots are.
 */
const typed = (f: Frame): Frame => (f.cs.name === "auto" ? { ...f, cs: charset("ascii") } : f);

/** Where the points sit across: in by half a label, so the first and last name stay under theirs. */
const places = (labels: readonly string[], w: number) => {
  const n = labels.length;
  const pad =
    n > 1 && w > n * 3 ? Math.min(3, widthOf(labels[0]!), widthOf(labels[n - 1]!)) - 1 : 0;
  return (i: number) => (n > 1 ? pad + (i * (w * 2 - 1 - pad * 2)) / (n - 1) : w);
};
/** A layer runs on flat to both edges. */
const edge = (e: readonly number[], at: (i: number) => number, w: number) =>
  [[0, e[0]!], ...e.map((y, i) => [at(i), y]), [w * 2 - 1, e.at(-1)!]] as [number, number][];

const TONES: readonly Shade[] = [3, 2, 2, 1, 2, 1];

/** Layers that add up, each with its own texture. */
export function stackedArea(data: TableInput, options: StackOptions = {}): Grid {
  const { labels, series } = table(data);
  const f = begin(options, 64, 16);
  let plot: Area = { ...f.area };
  if (series.length > 1 && plot.h > 8) {
    legend(
      f,
      0,
      plot.y,
      plot.w,
      series.map((s) => s.name),
      (i) => swatch(typed(f), i),
    );
    plot = { ...plot, y: plot.y + 2, h: plot.h - 2 };
  }
  const foot = plot.h > 4 ? 1 : 0;
  plot.h -= foot;
  const n = labels.length;
  const sums = labels.map((_, i) => series.reduce((t, s) => t + Math.max(0, s.values[i] || 0), 0));
  const scale = fitScale(0, Math.max(0, ...sums), plot.h, { zero: true, gap: 3 });
  const box = yAxis(f, plot, scale);
  if (!n) return f.grid;
  xRule(f, box.x, box.y + box.h - 1, box.w);
  const down = (v: number) => (box.h - 1 - scale.at(v)) * 4 + 1.5;
  const at = places(labels, box.w);
  const run = labels.map(() => 0);
  const edges = [run.map(() => down(0))];
  for (const s of series)
    edges.push(s.values.map((v, i) => down((run[i]! += Math.max(0, v || 0)))));
  layers(
    typed(f),
    { ...box, h: box.h - 1 },
    edges.map((e) => tracer(edge(e, at, box.w), options.curve ?? "linear", box.w * 2)),
    labels,
    series,
    false,
  );
  if (foot)
    for (const l of spread(
      labels,
      labels.map((_, i) => at(i) / 2 - 0.25),
      box.w,
      { measure: widthOf },
    ))
      f.grid.text(box.x + l.x, box.y + box.h, l.text, LABEL);
  return f.grid;
}

/** The same layers around a middle line, for shape rather than totals. */
export function stream(data: TableInput, options: StackOptions = {}): Grid {
  const { labels, series } = table(data);
  const f = begin(options, 64, 16);
  const foot = f.area.h > 4 ? 1 : 0;
  const box: Area = { ...f.area, h: f.area.h - foot };
  const n = labels.length;
  if (!n) return f.grid;
  const sums = labels.map((_, i) => series.reduce((t, s) => t + Math.max(0, s.values[i] || 0), 0));
  const per = (box.h * 4 - 1) / (Math.max(...sums) || 1);
  const at = places(labels, box.w);
  const run = sums.map((t) => -t / 2);
  const mid = (box.h * 4 - 1) / 2;
  const edges = [run.map((v) => mid - v * per)];
  for (const s of series)
    edges.push(s.values.map((v, i) => mid - (run[i]! += Math.max(0, v || 0)) * per));
  layers(
    typed(f),
    box,
    edges.map((e) => tracer(edge(e, at, box.w), options.curve ?? "smooth", box.w * 2)),
    labels,
    series,
    true,
  );
  if (foot)
    for (const l of spread(
      labels,
      labels.map((_, i) => at(i) / 2 - 0.25),
      box.w,
      { measure: widthOf },
    ))
      f.grid.text(box.x + l.x, box.y + box.h, l.text, LABEL);
  return f.grid;
}

/** Fills between one edge and the next, then draws the edges over the fills and names what is thick enough. */
function layers(
  f: Frame,
  box: Area,
  edges: Float64Array[],
  labels: readonly string[],
  series: readonly { name: string; values: readonly number[] }[],
  inside: boolean,
) {
  const { grid } = f;
  const n = labels.length;
  series.forEach((s) =>
    labels.forEach((label, i) =>
      grid.datum({
        label,
        value: s.values[i]!,
        series: s.name,
        text: `${s.name}, ${label}: ${f.say(s.values[i]!)}`,
      }),
    ),
  );
  const column = (c: number) => (n > 1 ? Math.round((c / Math.max(1, box.w - 1)) * (n - 1)) : 0);
  const lit = f.lit >= 0 ? Math.floor(f.lit / n) : -1;
  fillBands(
    f,
    box,
    series.map((_, k) => ({
      upper: edges[k + 1]!,
      lower: edges[k]!,
      texture: k,
      style: { shade: TONES[k % 6]!, role: k === lit ? "highlight" : "fill", series: k },
      datum: (c: number) => k * n + column(c),
    })),
  );
  if (inside)
    series.forEach((s, k) => {
      const name = ` ${s.name} `;
      const w = widthOf(name);
      let best = { room: 1.2, x: -1, y: 0 };
      for (let c = 1; c + w < box.w - 1; c++) {
        let top = -Infinity;
        let end = Infinity;
        for (let x = c * 2; x < (c + w) * 2; x += 2) {
          top = Math.max(top, edges[k + 1]![x]!);
          end = Math.min(end, edges[k]![x]!);
        }
        const room = (end - top) / 4;
        if (room > best.room + 0.05) best = { room, x: c, y: Math.floor((top + end) / 8) };
      }
      if (best.x >= 0)
        grid.text(box.x + best.x, box.y + best.y, name, { shade: 4, role: "label", series: k });
    });
  const d = grid.data[f.lit];
  if (d)
    grid.text(
      Math.max(
        box.x,
        Math.min(
          box.x + box.w - widthOf(d.text),
          box.x + Math.round(((f.lit % n) / Math.max(1, n - 1)) * box.w) - (widthOf(d.text) >> 1),
        ),
      ),
      box.y,
      d.text,
      LIT,
    );
}
