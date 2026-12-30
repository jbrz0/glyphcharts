import { begin, LABEL, LIT, type Options, xRule, yAxis } from "../core/frame.ts";
import type { Grid, Style } from "../core/grid.ts";
import { extent, fitScale, spread } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";

export type Candle = { label?: string; open: number; high: number; low: number; close: number };

/** Open, high, low and close. Rising candles are hollow or bright, falling ones filled and dim. */
export function candlestick(data: readonly Candle[], options: Options = {}): Grid {
  const f = begin(options, 64, 18);
  const { grid, cs } = f;
  const plot = { ...f.area, h: Math.max(2, f.area.h - 1) };
  const [lo, hi] = extent(data.flatMap((d) => [d.low, d.high]));
  const scale = fitScale(lo, hi, plot.h, { gap: 3 });
  const box = yAxis(f, plot, scale);
  const base = box.y + box.h - 1;
  if (!data.length) return grid;
  // Too many to fit: the newest ones stay
  const most = Math.max(1, Math.floor(box.w / 2));
  const skip = Math.max(0, data.length - most);
  const list = data.slice(skip);
  const n = list.length;
  const step = Math.max(1, Math.floor(box.w / n));
  const w = step >= 4 ? 3 : 1;
  const mid = (i: number) => box.x + i * step + ((step - 1) >> 1);
  const labels = list.map((d, i) => clean(d.label ?? String(skip + i + 1)));
  const names = spread(
    labels,
    list.map((_, i) => mid(i) - box.x),
    box.w,
    { measure: widthOf },
  );
  xRule(
    f,
    box.x,
    base,
    box.w,
    names.map((l) => mid(l.index) - box.x),
  );
  // Two steps to a cell, counted up from the bottom
  const half = (v: number) => Math.round(scale.at(v) * 2 + 1);
  for (let i = 0; i < skip; i++)
    grid.datum({ label: clean(data[i]!.label ?? String(i + 1)), value: data[i]!.close, text: "" });
  list.forEach((d, i) => {
    const up = d.close >= d.open;
    const id = grid.datum({
      label: labels[i]!,
      value: d.close,
      text: `${labels[i]}: ${f.say(d.open)} to ${f.say(d.close)}, low ${f.say(d.low)}, high ${f.say(d.high)}`,
    });
    grid.zone(box.x + i * step, box.y, step, box.h + 1, id);
    const style: Style = { shade: up ? 4 : 2, role: "mark", series: up ? 0 : 1, datum: id };
    // Thin candles have characters for half a body and half a wick. Wide ones don't, so those keep to whole cells
    const snap = w > 1 ? (v: number) => Math.round(v / 2) * 2 : (v: number) => v;
    const a = snap(half(Math.min(d.open, d.close)));
    const b = Math.max(snap(half(Math.max(d.open, d.close))), a + (w > 1 ? 2 : 1));
    const [l, h] = [Math.min(a, half(d.low)), Math.max(b, half(d.high))];
    const x = mid(i);
    for (let r = Math.floor(l / 2); r * 2 < h; r++) {
      const y = base - r;
      if (y < box.y) break;
      const kind = (k: number) => (k >= a && k < b ? 2 : k >= l && k < h ? 1 : 0);
      const [low, top] = [kind(r * 2), kind(r * 2 + 1)];
      if (!low && !top) continue;
      const wick = cs.ascii ? "|" : (WICK[top * 3 + low] ?? "│");
      if (cs.ascii) {
        const char = low === 2 || top === 2 ? (up ? "O" : "#") : "|";
        for (let k = -(w >> 1); k <= w >> 1; k++)
          if (k === 0 || char !== "|") grid.set(x + k, y, char, style);
      } else if (w === 1) grid.set(x, y, wick, style);
      else {
        const full = top === 2 && low === 2;
        for (let k = -1; k <= 1; k++) {
          if (full) grid.set(x + k, y, up ? "█" : "▒", style);
          else if (k === 0) grid.set(x, y, wick, style);
        }
      }
    }
  });
  for (const l of names)
    grid.text(box.x + l.x, base + 1, l.text, { ...LABEL, datum: skip + l.index });
  const d = data[f.lit];
  if (d && f.lit >= skip) {
    const x = mid(f.lit - skip);
    for (let y = box.y; y < base; y++)
      if (grid.at(x, y) === " " || grid.role(x, y) === "grid")
        grid.set(x, y, cs.guideV, { ...LIT, shade: 2 });
    grid.light(f.lit);
    const text = f.fit(grid.data[f.lit]!.text, box.w);
    grid.text(
      Math.max(box.x, Math.min(box.x + box.w - widthOf(text), x - (widthOf(text) >> 1))),
      box.y,
      text,
      LIT,
    );
  }
  return grid;
}
/** Upper half times three plus lower half: 0 nothing, 1 wick, 2 body. */
const WICK: Record<number, string> = {
  1: "╷",
  2: "╻",
  3: "╵",
  4: "│",
  5: "╽",
  6: "╹",
  7: "╿",
  8: "┃",
};
