import { clean, widthOf } from "../core/text.ts";
import { AXIS, begin, type Options, LABEL, VALUE, widest, xRule } from "../core/frame.ts";
import type { Grid, Style } from "../core/grid.ts";
import { extent, fitScale, spread } from "../core/scale.ts";
import { bands } from "./column.ts";

export type Step = {
  label: string;
  value: number;
  /** Stands on the axis and shows the running total. */ total?: boolean;
};

/** Ups and downs from one total to the next, each starting where the last one stopped. */
export function waterfall(data: readonly Step[], options: Options = {}): Grid {
  const f = begin(options, 64, 16);
  const { grid, cs, area } = f;
  const n = data.length;
  if (!n) return grid;
  let sum = 0;
  const spans = data.map((d) => {
    const from = d.total ? 0 : sum;
    sum = d.total ? d.value : sum + d.value;
    return { from, to: sum };
  });
  const [lo, hi] = extent(spans.flatMap((s) => [s.from, s.to]));
  const h = Math.max(2, area.h - 1);
  const scale = fitScale(lo, hi, Math.max(1, h - 1), { zero: true, gap: 3 });
  const { x: xs, w, gap } = bands(n, area.w);
  const base = area.y + h - 1 - Math.round(scale.at(0));
  xRule(f, 0, base, area.w, [], false);
  // Whole rows, so that where one column ends the next one starts, exactly
  const row = (v: number) => Math.max(0, Math.round(scale.at(v) - scale.at(0) - 0.5));
  data.forEach((d, i) => {
    const { from, to } = spans[i]!;
    const text = d.total ? f.say(d.value) : (d.value > 0 ? "+" : "") + f.say(d.value);
    const id = grid.datum({ label: d.label, value: d.value, text: `${clean(d.label)} ${text}` });
    const x = xs[i]!;
    grid.zone(x, area.y, w + gap, area.h, id);
    const a = row(Math.min(from, to));
    const b = Math.max(a + 1, row(Math.max(from, to)));
    const down = d.value < 0 && !d.total;
    const style: Style = {
      shade: d.total ? 3 : down ? 2 : 4,
      role: "fill",
      series: d.total ? 2 : down ? 1 : 0,
      datum: id,
    };
    grid.fill(x, base - b, w, b - a, down ? cs.tones[1]! : cs.up[8]!, style);
    // A thin line carries the level across to the next column
    if (i < n - 1)
      for (let k = 0; k < gap; k++)
        grid.set(
          x + w + k,
          base - Math.max(1, row(to)),
          cs.ascii ? "-" : cs.name === "box" ? "─" : "▔",
          AXIS,
        );
    const top = base - 1 - b;
    if (widthOf(text) <= w + Math.max(0, gap - 1) + 1)
      grid.text(
        Math.max(0, Math.min(area.w - widthOf(text), Math.round(x + (w - widthOf(text)) / 2))),
        Math.max(area.y, top),
        text,
        { ...VALUE, datum: id },
      );
  });
  const labels = data.map((d) => clean(d.label));
  const centers = xs.map((x) => x + (w - 1) / 2);
  const room = w + Math.max(0, gap - 1);
  const style = (i: number): Style => ({ ...LABEL, datum: i });
  if (widest(labels) <= room || room < 4)
    spread(labels, centers, area.w, { gap: 1, measure: widthOf }).forEach((l) =>
      grid.text(l.x, area.y + h, l.text, style(l.index)),
    );
  else
    labels.forEach((label, i) => {
      const t = f.fit(label, room);
      grid.text(
        Math.max(0, Math.round(centers[i]! - (widthOf(t) - 1) / 2)),
        area.y + h,
        t,
        style(i),
      );
    });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
