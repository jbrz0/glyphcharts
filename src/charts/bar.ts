import { items, type ItemsInput, table, type TableInput } from "../core/data.ts";
import {
  AXIS,
  type Area,
  begin,
  type Frame,
  GUIDE,
  LABEL,
  NOTE,
  type Options,
  VALUE,
  widest,
} from "../core/frame.ts";
import type { Grid, Style } from "../core/grid.ts";
import { extent } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";
import { fillStyle } from "./column.ts";
import { legend } from "./line.ts";

export type BarOptions = Options & {
  stacked?: boolean;
  /** Print the value at the end of each bar. On unless you turn it off. */
  values?: boolean;
  /** Largest first. */
  sort?: boolean;
  max?: number;
  /** Most columns the names may take. */
  labelWidth?: number;
};

/**
 * A bar growing right, its end cut to an eighth of a cell. Bars with no room
 * between them are drawn a hair lower instead, so they don't melt into one
 * block. Returns the cells it used.
 */
export function across(
  f: Frame,
  x: number,
  y: number,
  long: number,
  style: Style,
  tone = "█",
  tight = false,
) {
  const { grid, cs } = f;
  if (tight && cs.low !== cs.right[8] && (tone === "█" || tone === cs.tones[0])) {
    const n = Math.max(long > 0 ? 1 : 0, Math.round(long));
    grid.fill(x, y, n, 1, cs.low, style);
    return n;
  }
  const eighths = Math.max(long > 0 ? 1 : 0, Math.round(long * 8));
  const solid = tone === "█" || cs.name === "box" || tone === cs.tones[0];
  let n = 0;
  for (let k = 0; k * 8 < eighths; k++) {
    const left = eighths - k * 8;
    if (!solid && left < 4 && k) break;
    grid.set(x + k, y, solid ? cs.right[Math.min(8, left)]! : tone, style);
    n++;
  }
  return n;
}

/** A bar growing left from a cell. Only halves exist on this side, so its end is cut to a half. */
export function backward(
  f: Frame,
  x: number,
  y: number,
  long: number,
  style: Style,
  tight = false,
) {
  const { grid, cs } = f;
  if (tight && cs.low !== cs.right[8]) {
    const n = Math.max(long > 0 ? 1 : 0, Math.round(long));
    grid.fill(x - n + 1, y, n, 1, cs.low, style);
    return n;
  }
  const halves = Math.max(long > 0 ? 1 : 0, Math.round(long * 2));
  const full = cs.right[8]!;
  const half = cs.ascii ? ":" : cs.name === "braille" ? "⢸" : cs.name === "box" ? "╺" : "▐";
  for (let k = 0; k * 2 < halves; k++) grid.set(x - k, y, halves - k * 2 >= 2 ? full : half, style);
  return Math.ceil(halves / 2);
}

/** The name of a row, with dots leading the eye across to its bar. */
export function leader(f: Frame, y: number, w: number, label: string, datum?: number) {
  const text = f.fit(label, w);
  f.grid.text(0, y, text, { ...LABEL, shade: 3, datum });
  for (let x = widthOf(text) + 1; x < w; x++)
    if ((w - x) % 2) f.grid.set(x, y, f.cs.ascii ? "." : "·", { ...GUIDE, datum });
}

/** How `n` rows of bars share a height: bar thickness and the gap between them. */
export function rowsFor(n: number, h: number) {
  let best = { thick: 1, gap: 0 };
  for (let thick = 1; thick <= 5; thick++)
    for (const gap of [0, 1, 2])
      if (n * thick + (n - 1) * gap <= h && (thick === 1 ? gap < 2 : gap && gap <= thick / 2))
        best = { thick, gap };
  return best;
}

/** Lying bars: one series, several per name, or stacked. */
export function bar(data: TableInput, options: BarOptions = {}): Grid {
  const t = table(data);
  const many = t.series.length > 1;
  const stacked = Boolean(options.stacked && many);
  if (!many && t.series[0]?.values.some((v) => v < 0))
    return diverging(data as ItemsInput, options);

  const total = (i: number) => t.series.reduce((sum, s) => sum + Math.max(0, s.values[i] || 0), 0);
  let order = t.labels.map((_, i) => i);
  if (options.sort) order = order.sort((a, b) => total(b) - total(a));
  const per = many && !stacked ? t.series.length : 1;
  const n = order.length;
  const head = (options.title ? 2 : 0) + (options.caption ? 2 : 0) + (many ? 2 : 0);
  const f = begin(options, 64, n * per + (per > 1 || n <= 8 ? n - 1 : 0) + head);
  const { grid, cs } = f;
  const box: Area = { ...f.area };
  if (many && box.h > 5) {
    legend(
      f,
      0,
      box.y,
      box.w,
      t.series.map((s) => s.name),
      (i) => cs.tones[i % cs.tones.length]!,
    );
    box.y += 2;
    box.h -= 2;
  }
  if (!n) return grid;

  const labelW = Math.min(
    options.labelWidth ?? 24,
    Math.max(3, Math.floor(box.w * 0.36)),
    widest(t.labels),
  );
  const texts = stacked
    ? order.map((i) => f.say(total(i)))
    : t.series.flatMap((s) => s.values.map((v) => (Number.isFinite(v) ? f.say(v) : "")));
  const valueW = options.values === false ? 0 : widest(texts) + 1;
  const x0 = labelW + 1;
  const room = Math.max(1, box.w - x0 - valueW);
  const [, top] = extent(stacked ? order.map(total) : t.series.flatMap((s) => s.values));
  const max = options.max ?? (top || 1);

  const shown = cut(f, box, n, per);
  const { thick, gap } = rowsFor(shown * per, box.h - (per > 1 ? shown - 1 : 0));
  let y = box.y;
  for (let k = 0; k < shown; k++) {
    const i = order[k]!;
    const label = t.labels[i]!;
    for (let s = 0; s < t.series.length; s++) {
      const v = t.series[s]!.values[i]!;
      const name = t.series[s]!.name;
      grid.datum({
        label,
        value: v,
        series: name || undefined,
        text: `${name ? `${name}, ` : ""}${label} ${Number.isFinite(v) ? f.say(v) : "no data"}`,
      });
    }
    const first = k * t.series.length;
    if (stacked) {
      let sum = 0;
      let x = x0;
      for (let s = 0; s < t.series.length; s++) {
        sum += Math.max(0, t.series[s]!.values[i] || 0);
        const end = x0 + Math.round((sum / max) * room);
        for (let j = 0; j < thick; j++)
          grid.fill(x, y + j, end - x, 1, cs.tones[s % cs.tones.length]!, fillStyle(s, first + s));
        x = end;
      }
      const mid = y + ((thick - 1) >> 1);
      leader(f, mid, labelW, label);
      if (valueW) grid.text(x + 1, mid, f.say(sum), VALUE);
      y += thick + gap;
      continue;
    }
    for (let s = 0; s < per; s++) {
      const v = t.series[s]!.values[i]!;
      const id = first + s;
      grid.zone(0, y, box.w, thick + gap, id);
      let end = 0;
      for (let j = 0; j < thick; j++)
        end = across(
          f,
          x0,
          y + j,
          (Math.max(0, v || 0) / max) * room,
          fillStyle(s, id),
          cs.tones[s % cs.tones.length]!,
          !gap && per === 1 && shown > 1,
        );
      if (s === 0) leader(f, y + ((per * (thick + gap) - gap - 1) >> 1), labelW, label, id);
      if (valueW)
        grid.text(
          x0 + end + (end ? 1 : 0),
          y + ((thick - 1) >> 1),
          Number.isFinite(v) ? f.say(v) : cs.ascii ? "-" : "·",
          { ...VALUE, datum: id },
        );
      y += thick + gap;
    }
    if (per > 1) y += 1;
  }
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}

/** How many rows fit. When some don't, the last line says how many are missing. */
function cut(f: Frame, box: Area, n: number, per: number) {
  const need = (k: number) => k * per + (per > 1 ? k - 1 : 0);
  if (need(n) <= box.h) return n;
  let k = n;
  while (k > 1 && need(k) > box.h - 1) k--;
  if (box.h > 1) f.grid.text(0, box.y + box.h - 1, `+ ${n - k} more`, NOTE);
  return k;
}

export type DivergingOptions = Options & { sort?: boolean };

/**
 * Bars either side of a line. One series goes left when it is negative; two
 * series stand back to back with the names between them.
 */
export function diverging(data: TableInput, options: DivergingOptions = {}): Grid {
  const t = table(data);
  if (t.series.length > 1) return backToBack(t, options);
  let list = items(data as ItemsInput);
  if (!Array.isArray(data) && data && "series" in data)
    list = t.labels.map((label, i) => ({ label, value: t.series[0]!.values[i]! }));
  if (options.sort) list = [...list].sort((a, b) => b.value - a.value);
  const f = begin(
    options,
    64,
    list.length * (list.length <= 8 ? 2 : 1) -
      (list.length <= 8 ? 1 : 0) +
      (options.title ? 2 : 0) +
      (options.caption ? 2 : 0),
  );
  const { grid, cs, area: box } = f;
  if (!list.length) return grid;
  const say = (v: number) => (v > 0 ? "+" : "") + f.say(v);
  const up = list.filter((d) => !(d.value < 0));
  const dn = list.filter((d) => d.value < 0);
  const cap = Math.max(3, Math.floor(box.w * 0.34));
  const nameUp = Math.min(cap, widest(up.map((d) => d.label)));
  const nameDn = Math.min(cap, widest(dn.map((d) => d.label)));
  const sayUp = widest(up.map((d) => say(d.value)));
  const sayDn = widest(dn.map((d) => say(d.value)));
  const [lo, hi] = [
    Math.min(0, ...list.map((d) => d.value || 0)),
    Math.max(0, ...list.map((d) => d.value || 0)),
  ];
  // The longest unit for which bars, values and the names opposite all fit
  const left = (u: number) =>
    Math.max(up.length ? nameUp + 1 : 0, dn.length ? -lo * u + sayDn + 1 : 0);
  const right = (u: number) =>
    Math.max(dn.length ? nameDn + 1 : 0, up.length ? hi * u + sayUp + 1 : 0);
  let [a, b] = [0, (box.w * 4) / (hi - lo || 1)];
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (Math.ceil(left(m)) + Math.ceil(right(m)) + 1 <= box.w) a = m;
    else b = m;
  }
  const zero = Math.min(box.w - 1, Math.ceil(left(a)));
  const shown = cut(f, box, list.length, 1);
  const { thick, gap } = rowsFor(shown, box.h);
  for (let k = 0; k < shown; k++) {
    const d = list[k]!;
    const id = grid.datum({ label: d.label, value: d.value, text: `${d.label} ${say(d.value)}` });
    const y = box.y + k * (thick + gap);
    grid.zone(0, y, box.w, thick + gap, id);
    for (let j = 0; j < thick + (k < shown - 1 ? gap : 0); j++)
      grid.set(zero, y + j, cs.ruleV, AXIS);
    const mid = y + ((thick - 1) >> 1);
    if (d.value < 0) {
      let n = 0;
      for (let j = 0; j < thick; j++)
        n = backward(
          f,
          zero - 1,
          y + j,
          -d.value * a,
          { shade: 2, role: "fill", series: 1, datum: id },
          !gap,
        );
      grid.text(zero - n - 1 - widthOf(say(d.value)), mid, say(d.value), { ...VALUE, datum: id });
      grid.text(zero + 2, mid, f.fit(d.label, box.w - zero - 2), { ...LABEL, datum: id });
    } else {
      let n = 0;
      for (let j = 0; j < thick; j++)
        n = across(f, zero + 1, y + j, d.value * a, fillStyle(0, id), "█", !gap);
      grid.text(zero + n + 2, mid, say(d.value), { ...VALUE, datum: id });
      const name = f.fit(d.label, zero - 1);
      grid.text(zero - 1 - widthOf(name), mid, name, { ...LABEL, datum: id });
    }
  }
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}

function backToBack({ labels, series }: ReturnType<typeof table>, options: DivergingOptions): Grid {
  const [l, r] = [series[0]!, series[1]!];
  const f = begin(
    options,
    64,
    labels.length + 1 + (options.title ? 2 : 0) + (options.caption ? 2 : 0),
  );
  const { grid, area: box } = f;
  const n = labels.length;
  const nameW = Math.min(widest(labels), Math.max(3, Math.floor(box.w * 0.3)));
  const sayW = widest([...l.values, ...r.values].map((v) => f.say(v || 0)));
  const side = Math.max(1, Math.floor((box.w - nameW - 2) / 2));
  const room = Math.max(1, side - sayW - 1);
  const max = Math.max(1e-9, ...l.values.map((v) => v || 0), ...r.values.map((v) => v || 0));
  const x1 = side;
  const x2 = side + 2 + nameW;
  grid.text(Math.max(0, x1 - widthOf(l.name)), box.y, f.fit(l.name, side), LABEL);
  grid.text(x2, box.y, f.fit(r.name, side), LABEL);
  const shown = cut(f, { ...box, y: box.y + 1, h: box.h - 1 }, n, 1);
  for (let i = 0; i < shown; i++) {
    const y = box.y + 1 + i;
    for (const [s, one] of [l, r].entries()) {
      const v = one.values[i] || 0;
      const id = grid.datum({
        label: labels[i]!,
        value: v,
        series: one.name,
        text: `${labels[i]}, ${one.name}: ${f.say(v)}`,
      });
      grid.zone(s ? x2 - 1 - (nameW >> 1) : 0, y, box.w, 1, id);
      const style = { ...fillStyle(s, id) };
      if (s) {
        const used = across(f, x2, y, (v / max) * room, style, "█", true);
        grid.text(x2 + used + 1, y, f.say(v), { ...VALUE, datum: id });
      } else {
        const used = backward(f, x1 - 1, y, (v / max) * room, style, true);
        grid.text(x1 - used - 1 - widthOf(f.say(v)), y, f.say(v), { ...VALUE, datum: id });
      }
    }
    const name = f.fit(labels[i]!, nameW);
    grid.text(x1 + 1 + ((nameW - widthOf(name)) >> 1), y, name, { ...LABEL, shade: 3 });
  }
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
