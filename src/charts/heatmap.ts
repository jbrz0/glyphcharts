import { begin, LABEL, LIT, type Options, widest } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { extent, spread } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";

export type HeatInput = {
  rows: readonly string[];
  columns: readonly string[];
  /** One list per row. */
  values: readonly (readonly number[])[];
};
export type HeatOptions = Options & {
  min?: number;
  max?: number;
  /** Print the numbers in the cells when they fit. */
  values?: boolean;
  key?: boolean;
};

/** Six steps of weight. The first is a mark, not a blank, so a zero still shows as measured. */
export const heatSteps = (name: string) =>
  ({
    ascii: [..."..:+*#"],
    box: [..."·┈─┼╪╬"],
    braille: [..."⠄⠢⢕⢕⣶⣿"],
    block: [..."·░░▒▓█"],
    auto: [..."·░▒▒▓█"],
  })[name] ?? [..."·░▒▒▓█"];
export const heatShade = (step: number) => [0, 1, 1, 2, 3, 4][step] as Shade;

/** A table where darkness is the number. */
export function heatmap(data: HeatInput, options: HeatOptions = {}): Grid {
  const rows = data.rows.map(clean);
  const cols = data.columns.map(clean);
  const f = begin(
    options,
    64,
    rows.length +
      1 +
      (options.title ? 2 : 0) +
      (options.caption ? 2 : 0) +
      (options.key === false ? 0 : 2),
  );
  const { grid, cs, area } = f;
  const labelW = Math.min(widest(rows), Math.max(1, Math.floor(area.w * 0.28)));
  const x0 = labelW ? labelW + 1 : 0;
  const w = Math.max(1, Math.floor((area.w - x0) / Math.max(1, cols.length)));
  const [lo, hi] = extent(data.values.flat());
  const [min, max] = [options.min ?? lo, options.max ?? hi];
  const keyed = options.key !== false && area.h >= rows.length + 3;
  const room = area.h - 1 - (keyed ? 2 : 0);
  const tall = Math.max(1, Math.floor(room / Math.max(1, rows.length)));
  const steps = heatSteps(cs.name);
  const step = (v: number) =>
    max > min ? Math.max(0, Math.min(5, Math.floor(((v - min) / (max - min)) * 5.999))) : 0;
  rows.forEach((row, j) => {
    const y = area.y + 1 + j * tall;
    grid.text(0, y + ((tall - 1) >> 1), f.fit(row, labelW), LABEL);
    cols.forEach((col, i) => {
      const v = data.values[j]?.[i] ?? NaN;
      const id = grid.datum({
        label: `${row} ${col}`,
        value: v,
        text: `${row}, ${col}: ${Number.isFinite(v) ? f.say(v) : "no data"}`,
      });
      const x = x0 + i * w;
      grid.zone(x, y, w, tall, id);
      if (!Number.isFinite(v)) return;
      const s = step(v);
      const text = f.say(v);
      if (options.values && widthOf(text) < w) {
        grid.fill(x, y, w, tall, steps[Math.min(s, 2)]!, {
          shade: heatShade(Math.min(s, 2)),
          role: "fill",
          datum: id,
        });
        grid.text(x + ((w - widthOf(text)) >> 1), y + ((tall - 1) >> 1), text, {
          shade: s > 3 ? 4 : s > 1 ? 3 : 2,
          role: "value",
          datum: id,
        });
      } else grid.fill(x, y, w, tall, steps[s]!, { shade: heatShade(s), role: "fill", datum: id });
    });
  });
  for (const l of spread(
    cols,
    cols.map((_, i) => i * w + (w - 1) / 2),
    cols.length * w,
    { gap: 1, measure: widthOf },
  ))
    grid.text(x0 + l.x, area.y, l.text, LABEL);
  if (keyed) {
    const y = area.y + 1 + rows.length * tall + 1;
    const [a, b] = [f.say(min), f.say(max)];
    if (y < area.y + area.h && x0 + widthOf(a) + widthOf(b) + 14 <= area.w) {
      grid.text(x0, y, a, { ...LABEL, shade: 1 });
      steps.forEach((s, i) =>
        grid.fill(x0 + widthOf(a) + 1 + i * 2, y, 2, 1, s, { shade: heatShade(i), role: "fill" }),
      );
      grid.text(x0 + widthOf(a) + 14, y, b, { ...LABEL, shade: 1 });
    }
  }
  if (grid.data[f.lit]) {
    grid.light(f.lit);
    const d = grid.data[f.lit]!;
    if (keyed) {
      const y = area.y + 1 + rows.length * tall + 1;
      const text = f.fit(d.text, area.w);
      grid.fill(Math.max(0, area.w - widthOf(text) - 1), y, widthOf(text) + 1, 1, " ");
      grid.text(area.w - widthOf(text), y, text, LIT);
    }
  }
  return grid;
}
