import { charset, type Charset, type CharsetName } from "./charset.ts";
import { plain, type Format } from "./format.ts";
import { Grid, type Style } from "./grid.ts";
import type { Scale } from "./scale.ts";
import { clean, fit, widthOf } from "./text.ts";

/** What every chart takes. All of it is optional. */
export type Options = {
  /** Columns. Every chart works from about 24 up. */
  width?: number;
  /** Rows, title included. */
  height?: number;
  charset?: CharsetName;
  title?: string;
  /** Small text opposite the title: a unit, a date. */
  note?: string;
  /** One quiet line at the bottom. */
  caption?: string;
  /** Written after values: "mm", "%". */
  unit?: string;
  format?: Format;
  /** The id of a datum to point out, as found by `grid.hit`. */
  highlight?: number;
  /** Draw into this grid when its size fits, instead of making a new one. */
  into?: Grid;
};

export type Area = { x: number; y: number; w: number; h: number };

export type Frame = {
  grid: Grid;
  cs: Charset;
  /** What is left for the chart once the title and caption have their rows. */
  area: Area;
  /** A value in words, unit included. */
  say: Format;
  fit(text: string, width: number): string;
  lit: number;
};

export const TITLE: Style = { shade: 4, role: "title" };
export const TEXT: Style = { shade: 3, role: "text" };
export const LABEL: Style = { shade: 2, role: "label" };
export const VALUE: Style = { shade: 3, role: "value" };
export const NOTE: Style = { shade: 1, role: "text" };
export const AXIS: Style = { shade: 1, role: "axis" };
export const GUIDE: Style = { shade: 0, role: "grid" };
export const MARK: Style = { shade: 4, role: "mark" };
export const FILL: Style = { shade: 2, role: "fill" };
export const LIT: Style = { shade: 4, role: "highlight" };

const size = (value: number | undefined, fallback: number, most: number) =>
  Math.max(
    1,
    Math.min(most, Math.floor(value !== undefined && Number.isFinite(value) ? value : fallback)),
  );

/** A grid with its title and caption set, ready to draw in. */
export function begin(options: Options, width = 64, height = 16): Frame {
  const w = size(options.width, width, 2000);
  const h = size(options.height, height, 1000);
  const cs = charset(options.charset);
  const grid =
    options.into?.width === w && options.into.height === h ? options.into.clear() : new Grid(w, h);
  const cut = (text: string, room: number) => fit(clean(text), room, cs.more);

  const area: Area = { x: 0, y: 0, w, h };
  if (options.title && h > 2) {
    const title = cut(options.title, w);
    grid.text(0, 0, title, TITLE);
    const note = options.note ? clean(options.note) : "";
    if (note && widthOf(title) + 2 + widthOf(note) <= w)
      grid.text(w - widthOf(note), 0, note, NOTE);
    const gap = h >= 7 ? 2 : 1;
    area.y += gap;
    area.h -= gap;
  }
  if (options.caption && h > 5) {
    grid.text(0, h - 1, cut(options.caption, w), NOTE);
    area.h -= h >= 12 ? 2 : 1;
  }
  area.h = Math.max(1, area.h);

  const unit = options.unit ?? "";
  const tail = unit && /^[\p{L}]/u.test(unit) ? ` ${unit}` : unit;
  const format = options.format ?? ((v: number) => plain(v) + tail);
  return { grid, cs, area, say: format, fit: cut, lit: options.highlight ?? -1 };
}

/** The value axis on the left. Returns the columns left for the plot. */
export function yAxis(
  f: Frame,
  plot: Area,
  scale: Scale,
  { guides = true, line = true, labels = true } = {},
): Area {
  const { grid, cs } = f;
  const texts = scale.ticks.map((t) => scale.format(t.value));
  const w = labels ? Math.max(0, ...texts.map(widthOf)) : 0;
  const x = plot.x + (w ? w + 1 : 0);
  // On a sliver of a chart the data matters more than the numbers beside it
  if (labels && plot.w - w - 2 < 8) return yAxis(f, plot, scale, { guides, line, labels: false });
  const inner: Area = {
    x: x + (line ? 1 : 0),
    y: plot.y,
    w: Math.max(1, plot.w - (x - plot.x) - (line ? 1 : 0)),
    h: plot.h,
  };
  if (line)
    for (let j = 0; j < plot.h; j++)
      grid.set(x, plot.y + j, cs.ascii ? "|" : "│", { ...AXIS, shade: 0 });
  scale.ticks.forEach((t, i) => {
    const row = plot.y + plot.h - 1 - t.at;
    if (row < plot.y) return;
    if (w) grid.text(plot.x + w - widthOf(texts[i]!), row, texts[i]!, LABEL);
    if (guides)
      for (let c = 0; c < inner.w; c++)
        if (!cs.ascii || c % 2) grid.set(inner.x + c, row, cs.guideH, GUIDE);
    if (line) grid.set(x, row, cs.ascii ? "+" : "┤", AXIS);
  });
  return inner;
}

/** The line along the bottom, with a tick under each label. */
export function xRule(
  f: Frame,
  x: number,
  y: number,
  w: number,
  ticks: readonly number[] = [],
  corner = true,
) {
  const { grid, cs } = f;
  for (let i = 0; i < w; i++) grid.set(x + i, y, cs.ascii ? "-" : "─", AXIS);
  for (const t of ticks)
    if (t >= 0 && t < w) grid.set(x + Math.round(t), y, cs.ascii ? "+" : "┬", AXIS);
  if (corner) grid.set(x - 1, y, cs.ascii ? "+" : "└", AXIS);
}

export const widest = (texts: readonly string[]) =>
  texts.reduce((w, t) => Math.max(w, widthOf(t)), 0);
