import { table, type TableInput } from "../core/data.ts";
import {
  type Area,
  begin,
  type Frame,
  LABEL,
  LIT,
  type Options,
  VALUE,
  widest,
  xRule,
  yAxis,
} from "../core/frame.ts";
import type { Grid, Shade, Style } from "../core/grid.ts";
import { extent, fitScale, spread } from "../core/scale.ts";
import { widthOf, wrap } from "../core/text.ts";
import { legend } from "./line.ts";

export type ColumnOptions = Options & {
  /** Pile the series up instead of standing them side by side. */
  stacked?: boolean;
  /** Print values above the columns. On by itself when they fit. */
  values?: boolean;
  /** The value axis. Off by itself when the values are printed. */
  axis?: boolean;
  max?: number;
};

export const FILL_SHADES: readonly Shade[] = [4, 2, 1, 3, 2, 1];
export const fillStyle = (i: number, datum: number): Style => ({
  shade: FILL_SHADES[i % FILL_SHADES.length]!,
  role: "fill",
  series: i,
  datum,
});

/** Equal columns and equal gaps. An even beat matters more than using up the last cell. */
export function bands(n: number, width: number, { inner = 1 } = {}) {
  // Wide enough to use the page, short of turning into walls
  const most = Math.max(9, Math.min(24, Math.floor((width / n / inner) * 0.8)));
  let best = { w: 1, gap: 0, score: -Infinity };
  for (let w = inner; w <= most * inner; w += inner)
    for (let gap = 0; gap <= Math.max(1, Math.ceil(w * 0.8)); gap++) {
      const used = n * w + (n - 1) * gap;
      if (used > width) break;
      const score = used / width - (gap === 0 && n > 1 ? 0.3 : 0) - Math.abs(gap / w - 0.34) * 0.22;
      if (score > best.score) best = { w, gap, score };
    }
  return {
    x: Array.from({ length: n }, (_, i) => i * (best.w + best.gap)),
    w: best.w,
    gap: best.gap,
  };
}

/** Upright bars: one series, several side by side, or stacked. */
export function column(data: TableInput, options: ColumnOptions = {}): Grid {
  const { labels, series } = table(data);
  const f = begin(options, 64, 16);
  const { grid, cs } = f;
  const n = labels.length;
  const many = series.length > 1;
  const stacked = Boolean(options.stacked && many);
  let plot: Area = { ...f.area };
  if (many && plot.h > 7) {
    legend(
      f,
      plot.x,
      plot.y,
      plot.w,
      series.map((s) => s.name),
      (i) => (stacked ? cs.tones[i % cs.tones.length]! : cs.tones[i % cs.tones.length]!),
    );
    plot = { ...plot, y: plot.y + 2, h: plot.h - 2 };
  }
  if (!n) return grid;

  const total = (i: number) => series.reduce((t, s) => t + Math.max(0, s.values[i] || 0), 0);
  const tops = stacked ? labels.map((_, i) => total(i)) : series.flatMap((s) => s.values);
  const [lo, hi] = extent(tops);
  const texts = labels
    .map((_, i) => (stacked ? tops[i]! : series[0]!.values[i]!))
    .map((v) => (Number.isFinite(v) ? f.say(v).replace(/ .*$/, "") : ""));
  const inner = stacked ? 1 : series.length;

  const bare = bands(n, plot.w, { inner });
  const fits = widest(texts) <= bare.w + Math.max(0, bare.gap - 1);
  const values = options.values ?? ((!many || stacked) && fits && plot.h >= 6 && lo >= 0);
  const axis = options.axis ?? !values;

  // Names under the columns: one line, two when that saves them
  const room = bare.w + Math.max(0, bare.gap - 1);
  const foot =
    plot.h > 4
      ? widest(labels) > room && room >= 5 && plot.h > 8 && labels.some((l) => l.includes(" "))
        ? 2
        : 1
      : 0;
  const box: Area = { ...plot, h: plot.h - foot };
  const scale = fitScale(Math.min(0, lo), options.max ?? hi, box.h - (values ? 1 : 0), {
    zero: true,
    gap: box.h > 14 ? 4 : 3,
  });
  const area = axis
    ? yAxis(f, { ...box, y: box.y + (values ? 1 : 0), h: box.h - (values ? 1 : 0) }, scale)
    : { ...box, y: box.y + (values ? 1 : 0), h: box.h - (values ? 1 : 0) };
  const { x: xs, w } = bands(n, area.w, { inner });
  const base = area.y + area.h - 1 - Math.round(scale.at(0));
  xRule(f, area.x, base, area.w, [], axis);

  const centers = xs.map((x) => x + (w - 1) / 2);
  labels.forEach((label, i) => {
    for (let s = 0; s < (stacked ? series.length : inner); s++) {
      const v = series[s]!.values[i]!;
      const name = series[s]!.name;
      const id = grid.datum({
        label,
        value: v,
        series: name || undefined,
        text: `${name ? `${name}, ` : ""}${label} ${Number.isFinite(v) ? f.say(v) : "no data"}`,
      });
      const step = w / inner;
      if (stacked) continue;
      const x = area.x + xs[i]! + s * step;
      const left = s ? x : i ? area.x + Math.floor((xs[i - 1]! + w + xs[i]!) / 2) : area.x;
      const right =
        s < inner - 1
          ? x + step
          : i < n - 1
            ? area.x + Math.floor((xs[i]! + w + xs[i + 1]!) / 2)
            : area.x + area.w;
      grid.zone(left, f.area.y, right - left, f.area.h, id);
      if (Number.isFinite(v))
        upright(
          f,
          x,
          base,
          step,
          scale.at(v) - scale.at(0),
          fillStyle(s, id),
          cs.tones[s % cs.tones.length]!,
          many,
        );
    }
    if (stacked) pile(f, area, xs[i]!, w, base, series, i, scale.per);
  });

  if (values)
    labels.forEach((_, i) => {
      const text = texts[i]!;
      const v = tops[i]!;
      if (!text) return;
      const top = base - rowsOf(scale.at(v) - scale.at(0), stands(f, stacked) ? 0 : 1) - 1;
      const x = Math.max(
        0,
        Math.min(
          grid.width - widthOf(text),
          Math.round(area.x + centers[i]! - (widthOf(text) - 1) / 2),
        ),
      );
      grid.text(x, Math.max(f.area.y, top), text, { ...VALUE, datum: stacked ? undefined : i });
    });

  const style = (i: number): Style => ({ ...LABEL, datum: i * inner });
  if (foot && widest(labels) <= room)
    spread(labels, centers, area.w, { gap: 1, measure: widthOf }).forEach((l) =>
      grid.text(area.x + l.x, area.y + area.h, l.text, style(l.index)),
    );
  else if (foot === 2)
    labels.forEach((label, i) =>
      wrap(label, room, 2, cs.more).forEach((t, k) =>
        grid.text(
          area.x + Math.max(0, Math.round(centers[i]! - (widthOf(t) - 1) / 2)),
          area.y + area.h + k,
          t,
          style(i),
        ),
      ),
    );
  else if (foot) {
    const placed = spread(labels, centers, area.w, { gap: 1, measure: widthOf });
    if (placed.length === n || room < 4)
      placed.forEach((l) => grid.text(area.x + l.x, area.y + area.h, l.text, style(l.index)));
    else
      labels.forEach((label, i) => {
        const t = f.fit(label, room);
        grid.text(
          area.x + Math.max(0, Math.round(centers[i]! - (widthOf(t) - 1) / 2)),
          area.y + area.h,
          t,
          style(i),
        );
      });
  }

  if (f.lit >= 0 && grid.data[f.lit]) {
    grid.light(f.lit);
    if (!values) {
      const d = grid.data[f.lit]!;
      const text = `${d.label} ${f.say(d.value!)}`;
      const i = Math.floor(f.lit / series.length);
      const x = Math.max(
        area.x,
        Math.min(
          area.x + area.w - widthOf(text),
          Math.round(area.x + centers[i]! - widthOf(text) / 2),
        ),
      );
      grid.text(x, area.y, text, LIT);
    }
  }
  return grid;
}

/** Anything above nothing shows at least a sliver. */
const eighthsOf = (tall: number, least: number) =>
  tall === 0 ? 0 : Math.max(least, Math.round((Math.abs(tall) - 0.5) * 8));
const rowsOf = (tall: number, least: number) =>
  tall > 0 ? Math.ceil(eighthsOf(tall, least) / 8) : 0;

/** Whether columns can fill the half cell between them and the axis. */
const stands = ({ cs }: Frame, textured: boolean) => !textured && !cs.ascii && cs.name !== "box";

/**
 * A column standing on (or hanging from) the axis. The axis runs through the
 * middle of its row, so the first half cell is behind it.
 */
function upright(
  f: Frame,
  x: number,
  base: number,
  w: number,
  tall: number,
  style: Style,
  tone: string,
  textured: boolean,
) {
  const { grid, cs } = f;
  const dir = tall < 0 ? 1 : -1;
  if (cs.name === "box")
    return outline(f, x, base, w, Math.max(1, Math.round(Math.abs(tall))), dir, style);
  const solid = !textured || tone === "█";
  // The axis runs through the middle of its row. The upper half of that row
  // belongs to the column, so it stands on the line instead of over it
  const footed = dir < 0 && tall > 0 && stands(f, textured);
  const n = eighthsOf(tall, footed ? 0 : 1);
  if (footed) for (let i = 0; i < w; i++) grid.set(x + i, base, tall > 0.35 ? "▀" : "━", style);
  for (let k = 0; k * 8 < n; k++) {
    const left = n - k * 8;
    const y = base + dir * (k + 1);
    let char = solid ? cs.up[Math.min(8, left)]! : tone;
    if (!solid && left < 4 && k > 0) char = " ";
    if (dir > 0 && solid && left < 8)
      char = left >= 3 ? (cs.ascii ? "'" : "▀") : cs.ascii ? " " : "▔";
    if (cs.name === "braille" && textured && left >= 8) char = tone;
    if (char !== " ") for (let i = 0; i < w; i++) grid.set(x + i, y, char, style);
  }
}

function outline(
  { grid }: Frame,
  x: number,
  base: number,
  w: number,
  tall: number,
  dir: number,
  style: Style,
) {
  for (let k = 1; k <= tall; k++) {
    const y = base + dir * k;
    const end = k === tall;
    for (let i = 0; i < w; i++) {
      const left = i === 0;
      const right = i === w - 1;
      const char =
        w === 1
          ? "┃"
          : end
            ? left
              ? dir < 0
                ? "┌"
                : "└"
              : right
                ? dir < 0
                  ? "┐"
                  : "┘"
                : "─"
            : left || right
              ? "│"
              : " ";
      grid.set(x + i, y, char, { ...style, role: "fill" });
    }
  }
}

/** Stacked parts share out whole rows, so each one is as tall as its share and they always meet. */
function pile(
  f: Frame,
  area: Area,
  left: number,
  w: number,
  base: number,
  series: readonly { values: readonly number[] }[],
  i: number,
  per: number,
) {
  const { grid, cs } = f;
  let sum = 0;
  let from = 0;
  const n = series.length;
  series.forEach((s, k) => {
    const id = i * n + k;
    sum += Math.max(0, s.values[i] || 0);
    const to = Math.max(from, Math.round(sum / per - 0.5));
    const tone = cs.tones[k % cs.tones.length]!;
    for (let r = from; r < to; r++)
      grid.fill(area.x + left, base - 1 - r, w, 1, tone, fillStyle(k, id));
    from = to;
  });
}
