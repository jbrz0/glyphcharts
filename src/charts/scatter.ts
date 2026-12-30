import {
  type Area,
  AXIS,
  begin,
  type Frame,
  LABEL,
  LIT,
  type Options,
  xRule,
  yAxis,
} from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { extent, fitScale, type Scale, spread } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";
import { legend, readout, seriesStyle } from "./line.ts";

export type Point = { x: number; y: number; label?: string; group?: string; size?: number };
export type ScatterOptions = Options & {
  /** A straight line of best fit. */
  trend?: boolean;
  xLabel?: string;
  /** Keep zero on both axes. */
  zero?: boolean;
};

const points = (data: readonly (Point | readonly [number, number])[]): Point[] =>
  data
    .map((d) => (Array.isArray(d) ? { x: Number(d[0]), y: Number(d[1]) } : (d as Point)))
    .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y));

/** Two number axes. Shared by scatter and bubble. */
function plane(
  f: Frame,
  plot: Area,
  xs: readonly number[],
  ys: readonly number[],
  zero = false,
  xLabel?: string,
) {
  const { grid } = f;
  const box0 = { ...plot, h: Math.max(2, plot.h - 1) };
  const sy = fitScale(...extent(ys), box0.h, { gap: 3, zero });
  const box = yAxis(f, box0, sy);
  const wide = Math.max(widthOf(f.say(extent(xs)[1])), 3);
  const sx = fitScale(...extent(xs), box.w, { gap: Math.max(9, wide + 5), least: wide + 2, zero });
  const base = box.y + box.h - 1;
  xRule(
    f,
    box.x,
    base,
    box.w,
    sx.ticks.map((t) => t.at),
  );
  const tail = xLabel ? widthOf(xLabel) + 2 : 0;
  for (const l of spread(
    sx.ticks.map((t) => sx.format(t.value)),
    sx.ticks.map((t) => t.at),
    box.w - tail,
    { measure: widthOf },
  ))
    grid.text(box.x + l.x, base + 1, l.text, LABEL);
  if (xLabel) grid.text(box.x + box.w - widthOf(xLabel), base + 1, xLabel, { ...LABEL, shade: 1 });
  return { box, sx, sy, base };
}

/** One mark for each pair of numbers. A mark grows heavier where several land together. */
export function scatter(
  data: readonly (Point | readonly [number, number])[],
  options: ScatterOptions = {},
): Grid {
  const list = points(data);
  const f = begin(options, 64, 18);
  const { grid, cs } = f;
  const groups = [...new Set(list.map((d) => d.group ?? ""))];
  let plot = { ...f.area };
  if (groups.length > 1 && plot.h > 8) {
    legend(f, 0, plot.y, plot.w, groups);
    plot = { ...plot, y: plot.y + 2, h: plot.h - 2 };
  }
  const { box, sx, sy, base } = plane(
    f,
    plot,
    list.map((d) => d.x),
    list.map((d) => d.y),
    options.zero,
    options.xLabel,
  );
  if (options.trend && list.length > 1) trend(f, box, list, sx, sy);
  const few = cs.ascii
    ? [".", "o", "O", "@"]
    : cs.name === "braille"
      ? ["⠂", "⠒", "⠶", "⣿"]
      : cs.name === "block"
        ? ["▪", "■", "▓", "█"]
        : ["•", "●", "◉", "◉"];
  const pile = new Map<number, number>();
  list.forEach((d) => {
    const g = groups.indexOf(d.group ?? "");
    const x = box.x + Math.max(0, Math.min(box.w - 1, Math.round(sx.at(d.x))));
    const y = base - Math.max(0, Math.min(box.h - 1, Math.round(sy.at(d.y))));
    const label = clean(d.label ?? "");
    const id = grid.datum({
      label,
      value: d.y,
      series: d.group,
      text: `${label ? `${label}: ` : ""}${f.say(d.x)}, ${f.say(d.y)}`,
    });
    const n = (pile.get(y * 4096 + x) ?? 0) + 1;
    pile.set(y * 4096 + x, n);
    grid.set(x, y, groups.length > 1 ? cs.marks[g % cs.marks.length]! : few[Math.min(3, n - 1)]!, {
      ...seriesStyle(g),
      datum: id,
    });
  });
  nearest(grid, box);
  const lit = list[f.lit];
  if (lit) {
    const x = box.x + Math.round(sx.at(lit.x));
    const y = base - Math.round(sy.at(lit.y));
    for (let c = box.x; c < x; c++)
      if (grid.role(c, y) !== "mark") grid.set(c, y, cs.guideH, { ...LIT, shade: 1 });
    for (let j = y + 1; j < base; j++)
      if (grid.role(x, j) !== "mark") grid.set(x, j, cs.guideV, { ...LIT, shade: 1 });
    grid.set(x, y, cs.point, LIT);
    readout(f, box, x, Math.max(box.y, y - 1), grid.data[f.lit]!.text);
  }
  return grid;
}

/** Lets every empty cell read out the closest mark, a few cells away at most. */
function nearest(grid: Grid, box: Area) {
  const marks: [number, number, number][] = [];
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++)
      if (grid.datums[y * grid.width + x]! >= 0)
        marks.push([x, y, grid.datums[y * grid.width + x]!]);
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++) {
      if (grid.datums[y * grid.width + x]! >= 0) continue;
      let best = 5;
      let id = -1;
      for (const [mx, my, m] of marks) {
        const d = Math.hypot((mx - x) / 2, my - y);
        if (d < best) [best, id] = [d, m];
      }
      if (id >= 0) grid.zone(x, y, 1, 1, id);
    }
}

function trend(f: Frame, box: Area, list: readonly Point[], sx: Scale, sy: Scale) {
  const n = list.length;
  const mx = list.reduce((t, d) => t + d.x, 0) / n;
  const my = list.reduce((t, d) => t + d.y, 0) / n;
  const slope =
    list.reduce((t, d) => t + (d.x - mx) * (d.y - my), 0) /
    (list.reduce((t, d) => t + (d.x - mx) ** 2, 0) || 1);
  const r = new Raster(box.w, box.h - 1);
  const y = (cell: number) => (box.h - 1 - sy.at(my + slope * (sx.value(cell) - mx))) * 4 + 1.5;
  r.line(0, y(-0.25), box.w * 2 - 1, y(box.w - 0.75), -1, [2, 2]);
  r.ink(
    f.grid,
    box.x,
    box.y,
    f.cs,
    { ...AXIS, shade: 1 },
    { thin: true, hand: f.cs.ascii ? "ascii" : "braille" },
  );
}

/** A scatter where the size of each circle is a third number. */
export function bubble(data: readonly Point[], options: ScatterOptions = {}): Grid {
  const list = points(data).sort((a, b) => (b.size ?? 1) - (a.size ?? 1));
  const f = begin(options, 64, 20);
  const { grid, cs } = f;
  const most = Math.max(1e-9, ...list.map((d) => d.size ?? 1));
  const [x0, x1] = extent(list.map((d) => d.x));
  const [y0, y1] = extent(list.map((d) => d.y));
  const [px, py] = [(x1 - x0) * 0.14 || 1, (y1 - y0) * 0.16 || 1];
  const { box, sx, sy, base } = plane(
    f,
    f.area,
    [x0 - px, x1 + px],
    [y0 - py, y1 + py],
    options.zero,
    options.xLabel,
  );
  const biggest = Math.min(box.w * 0.2, box.h * 0.55);
  list.forEach((d, i) => {
    const r = Math.max(1.6, Math.sqrt((d.size ?? 1) / most) * biggest);
    const cx = sx.at(d.x) * 2 + 0.5;
    const cy = (box.h - 1 - sy.at(d.y)) * 4 + 1.5;
    const label = clean(d.label ?? "");
    const id = grid.datum({
      label,
      value: d.size,
      series: d.group,
      text: `${label ? `${label}: ` : ""}${f.say(d.size ?? 1)}`,
    });
    const lit = f.lit === id;
    const style = lit ? LIT : { ...seriesStyle(i % 3), series: 0 };
    const inside = new Raster(box.w, box.h - 1);
    inside.paint((x, y) => {
      const q = Math.hypot(x - cx, y - cy);
      return q <= r - 1 && y % 2 === 1 && x % 2 === ((y - 1) >> 1) % 2 ? 1 : 0;
    });
    // Big circles go first, so a small one in front clears its own ground
    for (let y = 0; y < box.h - 1; y++)
      for (let x = 0; x < box.w; x++)
        if (Math.hypot(x * 2 + 0.5 - cx, y * 4 + 1.5 - cy) < r)
          grid.set(box.x + x, box.y + y, " ", { datum: id });
    if (!cs.ascii)
      inside.ink(
        grid,
        box.x,
        box.y,
        cs,
        { ...style, shade: 1, role: lit ? "highlight" : "fill", datum: id },
        { thin: true, hand: "braille" },
      );
    const rim = new Raster(box.w, box.h - 1);
    rim.circle(cx, cy, r);
    rim.ink(
      grid,
      box.x,
      box.y,
      cs,
      { ...style, datum: id },
      { thin: true, hand: cs.line === "box" ? "braille" : cs.line },
    );
  });
  // Names last. Inside when they fit, beside when they don't
  list.forEach((d, i) => {
    const label = clean(d.label ?? "");
    if (!label) return;
    const r = Math.max(1.6, Math.sqrt((d.size ?? 1) / most) * biggest);
    const cx = box.x + sx.at(d.x);
    const cy = Math.max(box.y, Math.min(base - 1, base - Math.round(sy.at(d.y))));
    const w = widthOf(label);
    const style = f.lit === i ? LIT : { ...LABEL, shade: 3 as const, datum: i };
    if (w <= r - 1) {
      const x = Math.round(cx - (w - 1) / 2);
      grid.set(x - 1, cy, " ", { datum: i });
      grid.text(x, cy, label, style);
      grid.set(x + w, cy, " ", { datum: i });
    } else {
      const x = Math.ceil(cx + r / 2) + 1;
      if (x + w <= box.x + box.w) grid.text(x, cy, label, style);
      else grid.text(Math.max(box.x, Math.floor(cx - r / 2) - 1 - w), cy, label, style);
    }
  });
  return grid;
}
