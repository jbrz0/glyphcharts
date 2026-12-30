import { table, type TableInput } from "../core/data.ts";
import {
  AXIS,
  type Area,
  begin,
  type Frame,
  LABEL,
  LIT,
  type Options,
  widest,
  xRule,
  yAxis,
} from "../core/frame.ts";
import type { Grid, Shade, Style } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { extent, fitScale, type Scale, separate, spread } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";

export type LineOptions = Options & {
  /** "smooth" rounds the corners without ever overshooting a point. */
  curve?: "linear" | "smooth" | "step";
  /** Fill down to the axis. */
  area?: boolean;
  /** One character to fill an area with, instead of the charset's own. */
  texture?: string;
  /** Keep zero on the axis. Areas always do. */
  zero?: boolean;
  min?: number;
  max?: number;
  /** Mark every point. On by itself when there are few and there is room. */
  points?: boolean;
  /** Horizontal lines worth knowing: an average, a limit. */
  rules?: readonly { value: number; label?: string }[];
  guides?: boolean;
  axis?: boolean;
};

const DASHES: readonly (readonly [number, number] | undefined)[] = [
  undefined,
  [3, 2],
  undefined,
  [1, 2],
  [6, 2],
  undefined,
];
const SHADES: readonly Shade[] = [4, 3, 2, 3, 2, 1];

export const seriesStyle = (i: number): Style => ({
  shade: SHADES[i % SHADES.length]!,
  role: "mark",
  series: i,
});

/** One line, or several with their names at the end of each. */
export function line(data: TableInput, options: LineOptions = {}): Grid {
  const { labels, series } = table(data);
  const f = begin(options, 64, 16);
  const { grid, cs, area } = f;
  const n = labels.length;
  const values = series.flatMap((s) => s.values);
  const rules = options.rules ?? [];
  const [lo, hi] = extent([...values, ...rules.map((r) => r.value)]);
  const named = series.length > 1 || Boolean(series[0]?.name);

  // Names go at the end of each line when there is room, above the plot when not
  let side = named ? Math.min(16, widest(series.map((s) => s.name))) + 2 : 0;
  let plot: Area = { ...area };
  if (side && (area.w - side < 28 || series.length > area.h - 3)) {
    if (area.h > 7) {
      legend(
        f,
        plot.x,
        plot.y,
        plot.w,
        series.map((s) => s.name),
        cs.ascii ? (i) => (i ? cs.marks[i % cs.marks.length]! : "-") : undefined,
      );
      plot = { ...plot, y: plot.y + 2, h: plot.h - 2 };
    }
    side = 0;
  }
  plot.w -= side;
  const foot = plot.h > 4 ? 1 : 0;
  plot.h -= foot;

  const scale = fitScale(options.min ?? lo, options.max ?? hi, plot.h, {
    zero: options.zero ?? options.area ?? false,
    gap: plot.h > 14 ? 4 : 3,
  });
  const inner =
    options.axis === false ? plot : yAxis(f, plot, scale, { guides: options.guides ?? true });
  const base = inner.y + inner.h - 1;
  // Short names sit exactly under their points, so the first and last points step in to make room
  const step =
    labels.length && n <= inner.w && widest(labels) <= 5
      ? Math.max(0, (Math.min(3, widest(labels)) - 1) >> 1) * 2
      : 0;
  const at = (i: number) =>
    n > 1 ? step + (i * (inner.w * 2 - 1 - step * 2)) / (n - 1) : inner.w - 0.5;
  const down = (v: number) => (inner.h - 1 - scale.at(v)) * 4 + 1.5;

  const names = foot
    ? spread(
        labels,
        labels.map((_, i) => at(i) / 2 - 0.25),
        inner.w,
        { measure: widthOf },
      )
    : [];
  if (options.axis !== false)
    xRule(
      f,
      inner.x,
      base,
      inner.w,
      names.map((l) => at(l.index) / 2 - 0.25),
    );

  for (const r of rules) {
    const row = base - Math.round(scale.at(r.value));
    if (row < inner.y || row > base) continue;
    for (let x = 0; x < inner.w; x++)
      if (x % 3 < 2) grid.set(inner.x + x, row, cs.ascii ? "-" : "─", { ...AXIS, shade: 2 });
    if (r.label)
      grid.text(inner.x + 1, Math.max(inner.y, row - 1), f.fit(r.label, inner.w - 2), LABEL);
  }

  // Every series on its own raster, last first, so the first one ends up on top
  const ends: number[] = [];
  for (let s = series.length - 1; s >= 0; s--) {
    const pts = series[s]!.values.map((v, i) => [at(i), down(v)] as [number, number]);
    const trace = tracer(pts, options.curve ?? "linear", inner.w * 2);
    const style = seriesStyle(s);
    const filled = options.area && series.length === 1;
    if (filled) under(f, inner, trace, base, style, options.texture);
    // Blocks fill right up to the value, so the edge of the fill is the curve
    if (!filled || cs.line !== "block" || options.texture)
      draw(
        f,
        inner,
        trace,
        style,
        cs.line === "braille" || cs.ascii ? DASHES[s % DASHES.length] : undefined,
      );
    const few = n > 1 && n <= inner.w / 6 && series.length === 1;
    if (options.points ?? (few && !options.area))
      for (const [x, y] of pts)
        if (Number.isFinite(y))
          grid.set(
            inner.x + (Math.round(x) >> 1),
            inner.y + (Math.round(y) >> 2),
            cs.marks[s % cs.marks.length]!,
            style,
          );
    ends[s] = pts.findLast((p) => Number.isFinite(p[1]))?.[1] ?? 0;
  }

  for (const l of names) grid.text(inner.x + l.x, base + 1, l.text, LABEL);
  if (side) {
    const rows = separate(
      ends.map((y) => Math.round((y - 1.5) / 4)),
      1,
      0,
      inner.h - 1,
    );
    series.forEach((s, i) =>
      grid.text(inner.x + inner.w + 1, inner.y + rows[i]!, f.fit(s.name, side - 1), {
        ...seriesStyle(i),
        role: "label",
      }),
    );
  }
  read(f, inner, { labels, series, at, down, scale, foot });
  return grid;
}

export const area = (data: TableInput, options: LineOptions = {}) =>
  line(data, { ...options, area: true });

/** A curve as the height at every dot column. NaN where there is no data. */
export function tracer(
  pts: readonly (readonly [number, number])[],
  curve: "linear" | "smooth" | "step",
  width: number,
): Float64Array {
  const ys = new Float64Array(Math.max(1, width)).fill(NaN);
  const ok = pts.filter((p) => Number.isFinite(p[1]));
  if (ok.length === 1) {
    ys[Math.max(0, Math.min(width - 1, Math.round(ok[0]![0])))] = ok[0]![1];
    return ys;
  }
  // Slopes that never overshoot (Fritsch and Carlson)
  const m: number[] = [];
  if (curve === "smooth") {
    const d = ok.slice(1).map((p, i) => (p[1] - ok[i]![1]) / (p[0] - ok[i]![0] || 1));
    ok.forEach((_, i) => {
      const a = d[i - 1] ?? d[i]!;
      const b = d[i] ?? d[i - 1]!;
      m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    });
  }
  let k = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) {
      if (Number.isFinite(y0)) k++;
      continue;
    }
    for (let x = Math.ceil(x0 - 1e-6); x <= x1 + 1e-6 && x < width; x++) {
      const t = (x - x0) / (x1 - x0 || 1);
      if (curve === "step") ys[x] = t < 0.5 ? y0 : y1;
      else if (curve === "linear") ys[x] = y0 + (y1 - y0) * t;
      else {
        const h = x1 - x0;
        const t2 = t * t;
        const t3 = t2 * t;
        ys[x] =
          (2 * t3 - 3 * t2 + 1) * y0 +
          (t3 - 2 * t2 + t) * h * m[k]! +
          (3 * t2 - 2 * t3) * y1 +
          (t3 - t2) * h * m[k + 1]!;
      }
    }
    k++;
  }
  return ys;
}

/** Puts a traced curve on the page in the charset's own hand. */
export function draw(
  f: Frame,
  box: Area,
  ys: Float64Array,
  style: Style,
  dash?: readonly [number, number],
) {
  const { grid, cs } = f;
  if (cs.line === "box") return stairs(f, box, ys, style);
  if (cs.line === "ascii") return typed(f, box, ys, style, dash);
  const r = new Raster(box.w, box.h);
  let phase = 0;
  for (let x = 0; x < ys.length; x++) {
    const y = ys[x]!;
    if (Number.isNaN(y)) continue;
    const before = x ? ys[x - 1]! : NaN;
    if (Number.isNaN(before)) r.dot(x, y);
    else {
      // Meet halfway, so a steep line stays one dot wide
      const mid = (before + y) / 2;
      phase = r.line(x - 1, before, x - 1, mid, -1, dash, phase);
      phase = r.line(x, mid, x, y, -1, dash, phase + 1);
    }
  }
  r.ink(grid, box.x, box.y, cs, style, { thin: true });
}

/** One row per column with rounded turns, the way box drawing wants it. */
function stairs({ grid }: Frame, box: Area, ys: Float64Array, style: Style) {
  let before = NaN;
  for (let c = 0; c < box.w; c++) {
    const y = Number.isNaN(ys[c * 2]!) ? ys[c * 2 + 1]! : ys[c * 2]!;
    if (Number.isNaN(y)) {
      before = NaN;
      continue;
    }
    const row = Math.max(0, Math.min(box.h - 1, Math.round((y - 1.5) / 4)));
    const x = box.x + c;
    if (Number.isNaN(before) || before === row) grid.set(x, box.y + row, "─", style);
    else {
      const falls = row > before;
      grid.set(x, box.y + before, falls ? "╮" : "╯", style);
      grid.set(x, box.y + row, falls ? "╰" : "╭", style);
      for (let j = Math.min(before, row) + 1; j < Math.max(before, row); j++)
        grid.set(x, box.y + j, "│", style);
    }
    before = row;
  }
}

/**
 * A curve in keyboard characters, the way people type them: ticks, dashes and
 * dots for how high it sits in the row, slashes and bars where it climbs.
 */
function typed(
  { grid, cs }: Frame,
  box: Area,
  ys: Float64Array,
  style: Style,
  dash?: readonly [number, number],
) {
  const put = (x: number, row: number, char: string) => {
    if (row >= 0 && row < box.h) grid.set(box.x + x, box.y + row, char, style);
  };
  const row = (y: number) => (y + 0.5) / 4;
  for (let c = 0; c < box.w; c++) {
    const [a, b] = [ys[c * 2]!, ys[c * 2 + 1]!];
    if (Number.isNaN(a) && Number.isNaN(b)) continue;
    const from = row(Number.isNaN(a) ? b : a);
    const next = ys[c * 2 + 2];
    const to = row(next === undefined || Number.isNaN(next) ? (Number.isNaN(b) ? a : b) : next);
    const climb = to - from;
    const mid = (from + to) / 2;
    const r = Math.floor(mid);
    const at = mid - r;
    const steep = Math.abs(climb);
    if (dash) {
      // A second curve is plotted in its own mark. Broken up, typed lines fall apart
      const mark = cs.marks[style.series ?? 1] ?? "*";
      const [top, end] = [Math.floor(Math.min(from, to)), Math.floor(Math.max(from, to) - 1e-6)];
      if (steep < 0.8 && c % 2) continue;
      for (let j = top; j <= Math.max(top, end); j++) if (steep >= 0.8 || j === r) put(c, j, mark);
      continue;
    }
    if (steep < 0.3) put(c, r, at < 0.28 ? '"' : at < 0.72 ? "-" : "_");
    else if (steep < 0.8) put(c, r, at < 0.34 ? "'" : at < 0.68 ? "-" : ".");
    else if (steep < 1.5) put(c, r, climb < 0 ? "/" : "\\");
    else {
      const top = Math.floor(Math.min(from, to) + 0.25);
      const end = Math.floor(Math.max(from, to) - 0.25);
      for (let j = top; j <= end; j++) put(c, j, j === top ? "." : j === end ? "'" : "|");
    }
  }
}

/** The fill below a curve. It starts inside the cell the curve crosses, so no gap shows between them. */
function under(
  f: Frame,
  box: Area,
  ys: Float64Array,
  base: number,
  style: Style,
  texture?: string,
) {
  const { grid, cs } = f;
  const soft: Style = { ...style, shade: 1, role: "fill" };
  const rows = base - box.y;
  if (cs.line === "braille" && !texture) {
    const r = new Raster(box.w, Math.max(1, rows));
    r.paint((x, y) => (y > ys[x]! + 1 && y % 2 === 1 && x % 2 === ((y - 1) >> 1) % 2 ? 1 : 0));
    r.ink(grid, box.x, box.y, cs, soft, { thin: true });
    return;
  }
  for (let c = 0; c < box.w; c++) {
    const pair = [ys[c * 2]!, ys[c * 2 + 1]!].filter((v) => !Number.isNaN(v));
    if (!pair.length) continue;
    if (cs.line === "block" && !texture) {
      const eighths = Math.round((rows * 4 - pair.reduce((a, b) => a + b, 0) / pair.length) * 2);
      for (let k = 0; k * 8 < eighths; k++)
        grid.set(box.x + c, base - 1 - k, cs.up[Math.min(8, eighths - k * 8)]!, {
          ...soft,
          shade: 2,
        });
      continue;
    }
    const top = Math.floor((Math.max(...pair) + 0.5) / 4);
    for (let j = top + 1; j < rows; j++)
      grid.set(box.x + c, box.y + j, texture ?? (cs.ascii ? ":" : "│"), soft);
  }
}

export function legend(
  f: Frame,
  x: number,
  y: number,
  w: number,
  names: readonly string[],
  mark?: (i: number) => string,
) {
  let at = x;
  names.forEach((name, i) => {
    const text = f.fit(name, Math.max(4, w - 4));
    if (at + 2 + widthOf(text) > x + w) return;
    f.grid.set(at, y, mark?.(i) ?? f.cs.marks[i % f.cs.marks.length]!, seriesStyle(i));
    f.grid.text(at + 2, y, text, { ...LABEL, series: i });
    at += widthOf(text) + 5;
  });
}

type Reading = {
  labels: readonly string[];
  series: readonly { name: string; values: readonly number[] }[];
  at(i: number): number;
  down(v: number): number;
  scale: Scale;
  foot: number;
};

/** Gives every column its nearest point, and draws the crosshair for the lit one. */
function read(f: Frame, box: Area, { labels, series, at, down, foot }: Reading) {
  const { grid, cs } = f;
  const n = labels.length;
  if (!n) return;
  for (const s of series)
    labels.forEach((label, i) => {
      const value = s.values[i]!;
      const what = Number.isFinite(value) ? f.say(value) : "no data";
      grid.datum({
        label,
        value,
        series: s.name || undefined,
        text: s.name ? `${s.name}, ${label}: ${what}` : `${label} ${what}`,
      });
    });
  for (let c = 0; c < box.w; c++) {
    const i =
      n > 1
        ? Math.max(
            0,
            Math.min(n - 1, Math.round(((c * 2 + 0.5 - at(0)) / (at(n - 1) - at(0))) * (n - 1))),
          )
        : 0;
    const rows = series.map((s) => (down(s.values[i]!) - 1.5) / 4);
    for (let j = 0; j < box.h + foot; j++) {
      let best = 0;
      rows.forEach((r, s) => {
        if (Math.abs(r - j) < Math.abs(rows[best]! - j)) best = s;
      });
      grid.zone(box.x + c, box.y + j, 1, 1, best * n + i);
    }
  }
  if (f.lit < 0 || f.lit >= n * series.length) return;
  const i = f.lit % n;
  const s = series[Math.floor(f.lit / n)]!;
  const x = box.x + (Math.round(at(i)) >> 1);
  for (let j = 0; j < box.h - 1; j++) grid.set(x, box.y + j, cs.guideV, { ...LIT, shade: 2 });
  const y = down(s.values[i]!);
  if (Number.isFinite(y))
    grid.set(x, box.y + Math.max(0, Math.min(box.h - 1, Math.round(y) >> 2)), cs.point, LIT);
  readout(
    f,
    box,
    x,
    box.y,
    `${labels[i]} ${Number.isFinite(s.values[i]!) ? f.say(s.values[i]!) : "no data"}`,
  );
}

/** The value beside the crosshair, on whichever side has room. */
export function readout(f: Frame, box: Area, x: number, y: number, text: string) {
  const w = widthOf(text);
  let at = x + 2;
  if (at + w > box.x + box.w) at = x - 1 - w;
  at = Math.max(0, Math.min(f.grid.width - w, at));
  if (at > box.x) f.grid.set(at - 1, y, " ");
  if (at + w < box.x + box.w && at + w !== x) f.grid.set(at + w, y, " ");
  f.grid.text(at, y, text, LIT);
}
