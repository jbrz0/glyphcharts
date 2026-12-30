import {
  AXIS,
  type Area,
  begin,
  type Frame,
  GUIDE,
  LABEL,
  type Options,
  widest,
} from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { fillBands } from "../core/bands.ts";
import { extent, fitScale, type Scale, spread } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";
import { Wire } from "../core/wire.ts";

/** Raw numbers under each name. */
export type SamplesInput =
  | Readonly<Record<string, readonly number[]>>
  | readonly { label: string; values: readonly number[] }[];

export const samples = (data: SamplesInput) =>
  (Array.isArray(data)
    ? (data as readonly { label: string; values: readonly number[] }[])
    : Object.entries(data).map(([label, values]) => ({
        label,
        values: values as readonly number[],
      }))
  ).map((d) => ({
    label: clean(d.label),
    values: d.values
      .filter(Number.isFinite)
      .slice()
      .sort((a, b) => a - b),
  }));

export function quantile(sorted: readonly number[], q: number) {
  if (!sorted.length) return NaN;
  const at = (sorted.length - 1) * q;
  const i = Math.floor(at);
  return sorted[i]! + ((sorted[i + 1] ?? sorted[i]!) - sorted[i]!) * (at - i);
}

/** Names on the left, a value axis along the bottom, and what each value's column is. */
export function lanes(
  f: Frame,
  labels: readonly string[],
  values: readonly number[],
  title = 0,
): { box: Area; scale: Scale; at(v: number): number; each: number } {
  const { grid, cs, area } = f;
  const labelW = Math.min(widest(labels), Math.max(3, Math.floor(area.w * 0.3)));
  const x = labelW ? labelW + 2 : 0;
  const box: Area = {
    x,
    y: area.y + title,
    w: Math.max(2, area.w - x),
    h: Math.max(1, area.h - 2 - title),
  };
  const [lo, hi] = extent(values);
  const probe = fitScale(lo, hi, box.w, { gap: 10, least: 5 });
  const wide = widest(probe.ticks.map((t) => probe.format(t.value)));
  const scale = fitScale(lo, hi, box.w, { gap: Math.max(8, wide + 5), least: wide + 2 });
  const foot = box.y + box.h;
  if (area.h > 3) {
    for (let i = 0; i < box.w; i++) grid.set(box.x + i, foot, cs.ascii ? "-" : "─", AXIS);
    for (const t of scale.ticks) {
      grid.set(box.x + t.at, foot, cs.ascii ? "+" : "┬", AXIS);
      for (let j = 0; j < box.h; j++)
        if (!cs.ascii || j % 2 === 0) grid.set(box.x + t.at, box.y + j, cs.guideV, GUIDE);
    }
    for (const l of spread(
      scale.ticks.map((t) => scale.format(t.value)),
      scale.ticks.map((t) => t.at),
      box.w,
      { measure: widthOf },
    ))
      grid.text(box.x + l.x, foot + 1, l.text, LABEL);
  }
  return {
    box,
    scale,
    at: (v) => box.x + Math.max(0, Math.min(box.w - 1, scale.at(v))),
    each: Math.max(1, Math.floor(box.h / Math.max(1, labels.length))),
  };
}

/** Quartiles, whiskers to 1.5 times the box, and the strays beyond them. */
export function box(data: SamplesInput, options: Options = {}): Grid {
  const sets = samples(data);
  const n = sets.length;
  const f = begin(options, 64, n * 3 + 2 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs } = f;
  if (!n) return grid;
  const {
    box: plot,
    at,
    each,
  } = lanes(
    f,
    sets.map((s) => s.label),
    sets.flatMap((s) => s.values),
  );
  const tall = each >= 3;
  sets.forEach((s, i) => {
    const y = plot.y + i * each + (tall ? 1 : 0);
    if (y >= plot.y + plot.h) return;
    const [q1, mid, q3] = [
      quantile(s.values, 0.25),
      quantile(s.values, 0.5),
      quantile(s.values, 0.75),
    ];
    const reach = (q3 - q1) * 1.5;
    const inside = s.values.filter((v) => v >= q1 - reach && v <= q3 + reach);
    const [lo, hi] = [inside[0]!, inside.at(-1)!];
    const id = grid.datum({
      label: s.label,
      value: mid,
      text: `${s.label}: half between ${f.say(q1)} and ${f.say(q3)}, middle ${f.say(mid)}`,
    });
    grid.zone(0, plot.y + i * each, grid.width, each, id);
    grid.text(0, y, f.fit(s.label, plot.x - 2), { ...LABEL, shade: 3, datum: id });
    if (!s.values.length) return;
    const [a, b, c, d, e] = [lo, q1, mid, q3, hi].map((v) => Math.round(at(v))) as [
      number,
      number,
      number,
      number,
      number,
    ];
    const line = { shade: 2, role: "mark", series: i, datum: id } as const;
    for (let x = a; x <= e; x++) if (x < b || x > d) grid.set(x, y, cs.ascii ? "-" : "─", line);
    if (a < b) grid.set(a, y, cs.ascii ? "|" : "├", line);
    if (e > d) grid.set(e, y, cs.ascii ? "|" : "┤", line);
    if (tall && d - b >= 2) {
      grid.fill(b + 1, y, d - b - 1, 1, cs.ascii ? ":" : "░", { ...line, shade: 1, role: "fill" });
      const wire = new Wire(d - b + 1, 3).rect(0, 0, d - b + 1, 3);
      if (c > b && c < d) wire.v(c - b, 0, 2, 2);
      if (a < b) wire.h(-1, 0, 1);
      if (e > d) wire.h(d - b, d - b + 1, 1);
      wire.ink(grid, b, y - 1, cs, { ...line, shade: 3 }, false);
      grid.set(c, y, cs.ascii ? "#" : "┃", { ...line, shade: 4 });
    } else {
      grid.fill(b, y, d - b + 1, 1, cs.ascii ? "=" : cs.tones[1]!, { ...line, role: "fill" });
      grid.set(c, y, cs.ascii ? "#" : "┃", { ...line, shade: 4 });
    }
    for (const v of s.values)
      if (v < lo || v > hi)
        grid.set(Math.round(at(v)), y, cs.ascii ? "o" : "◦", { ...line, shade: 3 });
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}

/** A smooth outline of where values gather, from 0 to 1, sampled `count` times across a range. */
export function density(
  values: readonly number[],
  lo: number,
  hi: number,
  count: number,
): number[] {
  const n = values.length;
  if (!n) return new Array<number>(count).fill(0);
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const spreadOf =
    Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n) || (hi - lo) / 20 || 1;
  const h = 1.06 * spreadOf * n ** -0.2;
  const out = Array.from({ length: count }, (_, i) => {
    const x = lo + ((hi - lo) * i) / Math.max(1, count - 1);
    let sum = 0;
    for (const v of values) sum += Math.exp(-0.5 * ((x - v) / h) ** 2);
    return sum;
  });
  const top = Math.max(...out) || 1;
  return out.map((v) => v / top);
}

/** The full shape of each set, mirrored, with its middle marked. */
export function violin(data: SamplesInput, options: Options = {}): Grid {
  const sets = samples(data);
  const n = sets.length;
  const f = begin(options, 64, n * 4 + 2 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs } = f;
  if (!n) return grid;
  const all = sets.flatMap((s) => s.values);
  const [lo, hi] = extent(all);
  const room = (hi - lo) * 0.06;
  const {
    box: plot,
    at,
    each,
    scale,
  } = lanes(
    f,
    sets.map((s) => s.label),
    [lo - room, hi + room],
  );
  sets.forEach((s, i) => {
    const y = plot.y + i * each;
    if (y >= plot.y + plot.h) return;
    const mid = quantile(s.values, 0.5);
    const id = grid.datum({
      label: s.label,
      value: mid,
      text: `${s.label}: middle ${f.say(mid)}, ${s.values.length} in all`,
    });
    grid.zone(0, y, grid.width, each, id);
    const shape = density(s.values, scale.value(-0.25), scale.value(plot.w - 0.75), plot.w * 2);
    // An odd number of rows has a middle one for the marker to sit on
    const tall = each > 1 && each % 2 === 0 ? each - 1 : each;
    const c = tall * 2;
    const reach = shape.map((v) => (v < 0.02 ? 0 : Math.max(0.6, v * (c - 0.3))));
    fillBands(f, { ...plot, y, h: tall }, [
      {
        upper: reach.map((v) => c - v),
        lower: reach.map((v) => c + v),
        texture: cs.line === "box" ? 0 : 1,
        style: { shade: 3, role: "fill", series: i, datum: id },
      },
    ]);
    const row = y + (tall >> 1);
    if (s.values.length)
      grid.set(Math.round(at(mid)), row, cs.point, { shade: 4, role: "value", datum: id });
    grid.text(0, row, f.fit(s.label, plot.x - 2), { ...LABEL, shade: 3, datum: id });
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
