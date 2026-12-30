import { spark } from "./spark.ts";
import { figure, figureHeight, measureFigure } from "../core/figures.ts";
import { begin, LABEL, type Options, TITLE, VALUE } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { widthOf } from "../core/text.ts";

export type KpiOptions = Options & {
  label?: string;
  /** The value before, to say how much it moved. */
  previous?: number;
  /** The run up to it. */
  trend?: readonly number[];
};

/** One number, large, with what it did lately. */
export function kpi(value: number | string, options: KpiOptions = {}): Grid {
  const f = begin(
    options,
    32,
    4 +
      (options.label ? 2 : 0) +
      (options.previous === undefined ? 0 : 1) +
      (options.trend ? 2 : 0) +
      (options.title ? 2 : 0),
  );
  const { grid, cs, area } = f;
  const text = typeof value === "number" ? f.say(value) : f.fit(value, 60);
  const [, big = text, unit = ""] = /^([^ ]+)(?: (.*))?$/.exec(text) ?? [];
  const id = grid.datum({
    label: options.label ?? options.title ?? "",
    value: typeof value === "number" ? value : undefined,
    text: `${options.label ?? options.title ?? ""} ${text}`.trim(),
  });
  grid.zone(0, area.y, area.w, area.h, id);
  let y = area.y;
  if (options.label && area.h > 4) {
    grid.text(0, y, f.fit(options.label, area.w), LABEL);
    y += area.h > 6 + (options.trend ? 2 : 0) ? 2 : 1;
  }
  const spare =
    area.h - (y - area.y) - (options.trend ? 2 : 0) - (options.previous === undefined ? 0 : 1);
  let scale = 1;
  while (
    figureHeight(scale + 1) <= spare &&
    measureFigure(big, scale + 1, cs) + (unit ? widthOf(unit) + 2 : 0) <= area.w
  )
    scale++;
  if (measureFigure(big, 1, cs) <= area.w && spare >= 3) {
    const w = figure(grid, 0, y, big, cs, { ...TITLE, role: "value", datum: id }, scale);
    if (unit && w + 2 + widthOf(unit) <= area.w)
      grid.text(w + 2, y + figureHeight(scale) - 1, unit, LABEL);
    y += figureHeight(scale) + (spare > figureHeight(scale) ? 1 : 0);
  } else grid.text(0, y++, f.fit(text, area.w), TITLE);
  if (options.previous !== undefined && typeof value === "number") {
    const by = value - options.previous;
    const share = options.previous ? ` ${Math.abs((by / options.previous) * 100).toFixed(0)}%` : "";
    const say = by === 0 ? "no change" : `${by > 0 ? cs.arrows.up : cs.arrows.down}${share}`;
    grid.text(0, y, say, { ...VALUE, datum: id });
    const from = `from ${f.say(options.previous)}`;
    if (widthOf(say) + 1 + widthOf(from) <= area.w)
      grid.text(widthOf(say) + 1, y, from, { ...LABEL, shade: 1 });
    y++;
  }
  if (options.trend && y < area.y + area.h)
    grid.text(
      0,
      area.y + area.h - 1,
      spark(options.trend, { width: Math.min(area.w, 24), charset: options.charset }),
      { shade: 3, role: "mark", datum: id },
    );
  if (f.lit === id) grid.light(id);
  return grid;
}
