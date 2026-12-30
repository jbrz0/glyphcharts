import { items, type ItemsInput, table, type TableInput } from "../core/data.ts";
import { begin, LABEL, type Options, VALUE, widest } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { extent, separate } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";
import { lanes } from "./box.ts";

/** Before and after: two columns of values with a line from each one to the other. */
export function slope(data: TableInput, options: Options = {}): Grid {
  const t = table(data);
  // Two series over many names, or many series of two values: both read naturally
  const pairs =
    t.series.length === 2 && t.labels.length !== 2
      ? t.labels.map((label, i) => ({
          label,
          a: t.series[0]!.values[i]!,
          b: t.series[1]!.values[i]!,
        }))
      : t.series.map((s) => ({ label: s.name, a: s.values[0]!, b: s.values.at(-1)! }));
  const heads =
    t.series.length === 2 && t.labels.length !== 2
      ? [t.series[0]!.name, t.series[1]!.name]
      : [t.labels[0] ?? "", t.labels.at(-1) ?? ""];
  const f = begin(options, 56, Math.max(10, pairs.length * 2 + 4));
  const { grid, cs, area } = f;
  const n = pairs.length;
  if (!n) return grid;
  const left = pairs.map((p) => `${p.label} ${f.say(p.a)}`);
  const right = pairs.map((p) => `${f.say(p.b)} ${p.label}`);
  const side = Math.min(widest([...left, ...right]), Math.floor(area.w * 0.32));
  const box = {
    x: side + 1,
    y: area.y + 2,
    w: Math.max(2, area.w - side * 2 - 2),
    h: Math.max(1, area.h - 2),
  };
  const [lo, hi] = extent(pairs.flatMap((p) => [p.a, p.b]));
  const y = (v: number) => (hi > lo ? ((hi - v) / (hi - lo)) * (box.h - 1) : (box.h - 1) / 2);
  const rowsA = separate(
    pairs.map((p) => y(p.a)),
    1,
    0,
    box.h - 1,
  );
  const rowsB = separate(
    pairs.map((p) => y(p.b)),
    1,
    0,
    box.h - 1,
  );
  grid.text(Math.max(0, side - widthOf(heads[0]!)), area.y, f.fit(heads[0]!, side), LABEL);
  grid.text(box.x + box.w + 1, area.y, f.fit(heads[1]!, side), LABEL);
  const order = pairs
    .map((p, i) => ({ i, move: Math.abs(p.b - p.a) }))
    .sort((p, q) => p.move - q.move);
  pairs.forEach((p) =>
    grid.datum({ label: p.label, value: p.b, text: `${p.label}: ${f.say(p.a)} to ${f.say(p.b)}` }),
  );
  for (const { i } of order) {
    const p = pairs[i]!;
    const lit = f.lit === i;
    const shade: Shade = p.b > p.a ? 4 : 2;
    const r = new Raster(box.w, box.h);
    r.line(
      2,
      rowsA[i]! * 4 + 1.5,
      box.w * 2 - 3,
      rowsB[i]! * 4 + 1.5,
      -1,
      p.b < p.a && !cs.ascii ? [2, 2] : undefined,
    );
    r.ink(
      grid,
      box.x,
      box.y,
      cs,
      { shade, role: lit ? "highlight" : "mark", series: p.b > p.a ? 0 : 1, datum: i },
      { thin: true, hand: cs.line === "box" ? "braille" : cs.line },
    );
    const text: { shade: Shade; role: "highlight" | "label"; datum: number } = {
      shade: 3,
      role: lit ? "highlight" : "label",
      datum: i,
    };
    const a = f.fit(left[i]!, side);
    grid.text(side - widthOf(a), box.y + rowsA[i]!, a, text);
    grid.text(box.x + box.w + 1, box.y + rowsB[i]!, f.fit(right[i]!, side), text);
    grid.set(box.x, box.y + rowsA[i]!, cs.point, {
      shade,
      role: lit ? "highlight" : "mark",
      datum: i,
    });
    grid.set(box.x + box.w - 1, box.y + rowsB[i]!, cs.point, {
      shade,
      role: lit ? "highlight" : "mark",
      datum: i,
    });
  }
  return grid;
}

export type Gap = { label: string; from: number; to: number };

/** The distance between two numbers on every row. */
export function dumbbell(
  data: readonly Gap[],
  options: Options & { names?: readonly [string, string] } = {},
): Grid {
  const n = data.length;
  const names = options.names;
  const f = begin(
    options,
    64,
    n * 2 + 1 + (names ? 3 : 0) + (options.title ? 2 : 0) + (options.caption ? 2 : 0),
  );
  const { grid, cs } = f;
  if (!n) return grid;
  const labels = data.map((d) => clean(d.label));
  const { box, at, each } = lanes(
    f,
    labels,
    data.flatMap((d) => [d.from, d.to]),
    names ? 2 : 0,
  );
  if (names) {
    grid.set(box.x, f.area.y, cs.marks[1]!, { shade: 2, role: "mark" });
    grid.text(box.x + 2, f.area.y, names[0], LABEL);
    const x = box.x + 5 + widthOf(names[0]);
    grid.set(x, f.area.y, cs.point, { shade: 4, role: "mark" });
    grid.text(x + 2, f.area.y, names[1], LABEL);
  }
  data.forEach((d, i) => {
    const y = box.y + i * each;
    if (y >= box.y + box.h) return;
    const id = grid.datum({
      label: d.label,
      value: d.to - d.from,
      text: `${labels[i]}: ${f.say(d.from)} to ${f.say(d.to)}`,
    });
    grid.zone(0, y, grid.width, each, id);
    grid.text(0, y, f.fit(labels[i]!, box.x - 2), { ...LABEL, shade: 3, datum: id });
    const [a, b] = [Math.round(at(d.from)), Math.round(at(d.to))];
    for (let x = Math.min(a, b) + 1; x < Math.max(a, b); x++)
      grid.set(x, y, cs.ascii ? "=" : "━", { shade: 2, role: "mark", datum: id });
    grid.set(a, y, cs.marks[1]!, { shade: 3, role: "mark", series: 1, datum: id });
    grid.set(b, y, cs.point, { shade: 4, role: "mark", series: 0, datum: id });
    if (f.lit === id) {
      grid.light(id);
      const text = `${f.say(d.from)} to ${f.say(d.to)}`;
      const x = Math.max(a, b) + 2;
      grid.text(
        x + widthOf(text) <= grid.width ? x : Math.max(box.x, Math.min(a, b) - 1 - widthOf(text)),
        y,
        text,
        { shade: 4, role: "highlight" },
      );
    }
  });
  return grid;
}

/** A hundred squares, one for every percent. */
export function waffle(data: ItemsInput, options: Options = {}): Grid {
  const list = items(data).filter((d) => d.value > 0);
  const f = begin(options, 48, 12);
  const { grid, cs, area } = f;
  const total = list.reduce((t, d) => t + d.value, 0);
  if (!total) return grid;
  const names = list.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`);
  const side = widest(names) + 2;
  const beside = area.w >= 20 + 3 + side;
  const rows = Math.min(10, beside ? area.h : Math.max(1, area.h - list.length - 1));
  const cols = Math.ceil(100 / rows);
  const wide = cols * 2 - 1 <= (beside ? area.w - side - 3 : area.w) ? 2 : 1;
  const signs = {
    ascii: ["#", "o", "+", ":", ".", "-"],
    box: ["╬", "┼", "╱", "─", "·", "┊"],
    braille: ["⣿", "⢕", "⠶", "⠒", "⠂", "⠄"],
    block: ["█", "▓", "▒", "░", "▖", "·"],
    auto: ["■", "□", "◆", "◇", "▪", "·"],
  }[cs.name];
  const shades: readonly Shade[] = [4, 3, 2, 2, 1, 1];
  // Largest remainders, so the squares always come to exactly a hundred
  const exact = list.map((d) => (d.value / total) * 100);
  const count = exact.map(Math.floor);
  const order = exact
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .sort((a, b) => b.rest - a.rest);
  for (let k = 0, left = 100 - count.reduce((a, b) => a + b, 0); k < left; k++)
    count[order[k % order.length]!.i]!++;
  let cell = 0;
  list.forEach((d, i) => {
    const id = grid.datum({ label: d.label, value: d.value, text: names[i]! });
    for (let k = 0; k < count[i]!; k++, cell++) {
      const [c, r] = [Math.floor(cell / rows), cell % rows];
      grid.zone(c * wide, area.y + r, wide, 1, id);
      grid.set(c * wide, area.y + r, signs[i % 6]!, {
        shade: shades[i % 6]!,
        role: "fill",
        series: i,
        datum: id,
      });
    }
    const x = beside ? cols * wide + 2 : 0;
    const step = beside && list.length * 2 - 1 <= rows ? 2 : 1;
    const y = beside ? area.y + i * step : area.y + rows + 1 + i;
    if (y >= area.y + area.h) return;
    grid.zone(x, y, side, 1, id);
    grid.set(x, y, signs[i % 6]!, { shade: shades[i % 6]!, role: "fill", series: i, datum: id });
    grid.text(x + 2, y, f.fit(d.label, area.w - x - 7), { ...LABEL, shade: 3, datum: id });
    grid.text(
      x + 3 + widthOf(f.fit(d.label, area.w - x - 7)),
      y,
      names[i]!.slice(names[i]!.lastIndexOf(" ") + 1),
      { ...VALUE, shade: 2, datum: id },
    );
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
