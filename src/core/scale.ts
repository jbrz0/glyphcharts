import { axisFormat, type Format } from "./format.ts";

export type Tick = { value: number; at: number };

/**
 * A linear scale measured in cells. The value of one cell always divides the
 * tick step exactly, so every tick lands in the middle of a cell and a label
 * never sits half a row away from what it names.
 */
export type Scale = {
  /** The value at the middle of the first cell. */
  base: number;
  /** How much one cell is worth. */
  per: number;
  step: number;
  cells: number;
  ticks: Tick[];
  format: Format;
  /** Cells from the middle of the first one. Can be fractional. */
  at(value: number): number;
  value(at: number): number;
};

type ScaleOptions = {
  /** Keep zero on the scale. */
  zero?: boolean;
  /** Cells between ticks: what looks best, and the least that fits. */
  gap?: number;
  least?: number;
  format?: Format;
  /** Whole numbers only. */
  whole?: boolean;
};

const STEPS = [1, 2, 2.5, 5];

export function fitScale(lo: number, hi: number, cells: number, options: ScaleOptions = {}): Scale {
  const { zero = false, gap = 4, least = Math.min(2, gap), whole = false } = options;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1];
  if (lo > hi) [lo, hi] = [hi, lo];
  if (zero) [lo, hi] = [Math.min(0, lo), Math.max(0, hi)];
  if (hi === lo) {
    if (hi === 0) hi = 1;
    else if (zero && hi > 0) lo = 0;
    else if (zero) hi = 0;
    else [lo, hi] = [lo - Math.abs(lo) * 0.1, hi + Math.abs(hi) * 0.1];
  }
  const room = Math.max(1, cells - 1);
  const span = hi - lo;
  let best: { score: number; step: number; k: number; base: number } | undefined;
  const from = Math.floor(Math.log10(span / room)) - 1;
  const to = Math.ceil(Math.log10(span)) + 1;
  for (let e = from; e <= to; e++)
    for (const m of STEPS) {
      const step = Number((m * 10 ** e).toPrecision(12));
      if (whole && step % 1 !== 0) continue;
      for (let k = Math.max(1, least); k <= Math.max(least + 2, gap * 3); k++) {
        const per = step / k;
        const base = Math.floor(lo / per + 1e-6) * per;
        const used = (hi - base) / per;
        if (used > room + 0.5 + 1e-6) continue;
        const ticks =
          Math.floor((base + room * per) / step + 1e-6) - Math.ceil(base / step - 1e-6) + 1;
        if (ticks < 1) continue;
        const score =
          Math.min(1, used / room) -
          Math.abs(k - gap) * (0.12 / gap) -
          (m === 2.5 ? 0.05 : 0) -
          (ticks < 2 ? 0.6 : 0) -
          // Starting on a tick reads as an axis rather than an accident
          (Math.abs(base / step - Math.round(base / step)) > 1e-6 ? 0.05 : 0);
        if (!best || score > best.score) best = { score, step, k, base };
      }
    }
  const { step, k, base } = best ?? { step: span, k: room, base: lo };
  const per = step / k;
  const ticks: Tick[] = [];
  for (let n = Math.ceil(base / step - 1e-6); ticks.length < 200; n++) {
    const value = Number((n * step).toPrecision(12));
    const at = (value - base) / per;
    if (at > room + 1e-6) break;
    ticks.push({ value, at: Math.round(at) });
  }
  return {
    base,
    per,
    step,
    cells,
    ticks,
    format: options.format ?? axisFormat(step, base + per * room),
    at: (v) => (v - base) / per,
    value: (at) => base + at * per,
  };
}

/** The range of everything finite, or 0 to 1 when there is nothing. */
export function extent(values: Iterable<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : [0, 1];
}

const MONTHS =
  "january february march april may june july august september october november december".split(
    " ",
  );
const DAYS = "sunday monday tuesday wednesday thursday friday saturday".split(" ");
const isCalendar = (label: string) => {
  const s = label.toLowerCase();
  return s.length >= 3 && [...MONTHS, ...DAYS].some((n) => n === s || n.slice(0, 3) === s);
};

/**
 * Labels centered on their positions without touching. Months and weekdays
 * shorten to three letters, then to one; everything else keeps its name and
 * every second, third, fifth one stays.
 */
export function spread(
  labels: readonly string[],
  centers: readonly number[],
  width: number,
  { gap = 2, measure = (s: string) => s.length } = {},
): { index: number; x: number; text: string }[] {
  const n = labels.length;
  if (!n) return [];
  const versions = [labels.slice()];
  if (labels.every((l) => !l || isCalendar(l))) {
    if (labels.some((l) => l.length > 3)) versions.push(labels.map((l) => l.slice(0, 3)));
    versions.push(labels.map((l) => l.slice(0, 1)));
  }
  const lay = (texts: readonly string[], stride: number, space: number) => {
    const out: { index: number; x: number; text: string }[] = [];
    let end = -Infinity;
    for (let i = 0; i < n; i += stride) {
      const text = texts[i]!;
      if (!text) continue;
      const w = measure(text);
      const x = Math.max(0, Math.min(width - w, Math.round(centers[i]! - (w - 1) / 2)));
      if (x < end + space) return null;
      out.push({ index: i, x, text });
      end = x + w;
    }
    return out;
  };
  for (const texts of versions) {
    const all = lay(texts, 1, texts[0]!.length === 1 && n > 1 ? 1 : Math.min(gap, 1));
    if (all) return all;
  }
  for (const stride of [
    2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 24, 25, 30, 50, 60, 100, 120, 200, 365, 500, 1000,
  ]) {
    if (stride >= n) break;
    const some = lay(versions[0]!, stride, gap);
    if (some) return some;
  }
  const text = labels[0]!;
  return measure(text) <= width
    ? [
        {
          index: 0,
          x: Math.max(
            0,
            Math.min(width - measure(text), Math.round(centers[0]! - (measure(text) - 1) / 2)),
          ),
          text,
        },
      ]
    : [];
}

/** Moves values apart until each has `gap` between it and the next, keeping their order and staying in range. */
export function separate(at: readonly number[], gap: number, min: number, max: number): number[] {
  const order = at
    .map((v, i) => ({ v: Math.max(min, Math.min(max, Math.round(v))), i }))
    .sort((a, b) => a.v - b.v || a.i - b.i);
  for (let i = 1; i < order.length; i++) order[i]!.v = Math.max(order[i]!.v, order[i - 1]!.v + gap);
  let limit = max;
  for (let i = order.length - 1; i >= 0; i--) {
    order[i]!.v = Math.min(order[i]!.v, limit);
    limit = order[i]!.v - gap;
  }
  const out = new Array<number>(at.length);
  for (const o of order) out[o.i] = o.v;
  return out;
}
