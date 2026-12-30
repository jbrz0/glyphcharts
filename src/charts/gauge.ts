import { figure, measureFigure } from "../core/figures.ts";
import { begin, LABEL, type Options, TITLE, VALUE } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { fillRegions } from "../core/regions.ts";
import { widthOf } from "../core/text.ts";

export type GaugeOptions = Options & {
  min?: number;
  max?: number;
  label?: string;
  /** Names along the arc, evenly spaced: ["Storm", "Rain", "Change", "Fair"]. */
  marks?: readonly string[];
};

/** Half a dial with the reading in the middle. */
export function gauge(value: number, options: GaugeOptions = {}): Grid {
  const f = begin(options, 40, 13);
  const { grid, cs, area } = f;
  const [min, max] = [options.min ?? 0, options.max ?? 100];
  const part = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const id = grid.datum({
    label: options.label ?? options.title ?? "Reading",
    value,
    text: `${options.label ?? options.title ?? "Reading"} ${f.say(value)}`,
  });
  const wanted = options.marks ?? [];
  // Names along the arc go before the arc itself gets too small to read
  const marks = area.w - 2 * (Math.max(0, ...wanted.map(widthOf)) + 1) >= 18 ? wanted : [];
  const foot = 1;
  const head = marks.length ? 1 : 0;
  const pad = marks.length ? Math.max(...marks.map(widthOf)) + 1 : 0;
  const h = Math.max(1, area.h - foot - head);
  const r = Math.max(2, Math.min(h * 4 - 1, area.w - pad * 2 - 1));
  const boxW = Math.min(area.w, Math.ceil(r) + 1);
  const x0 = (area.w - boxW) >> 1;
  const top = area.y + head + h - Math.ceil((r + 1) / 4);
  const rows = Math.ceil((r + 1) / 4);
  const [cx, cy] = [boxW - 0.5, rows * 4 - 0.5];
  const thick = Math.max(2.5, Math.min(9, r * 0.24));
  fillRegions(
    f,
    { x: x0, y: top, w: boxW, h: rows },
    (x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r || d < r - thick || y > cy) return -1;
      const turn = Math.atan2(cy - y, cx - x) / Math.PI;
      if (Math.abs(turn - part) * Math.PI * d < 0.7) return -1;
      return turn < part ? 0 : 1;
    },
    [
      { texture: 0, style: { shade: 4, role: "fill", series: 0, datum: id } },
      { texture: cs.line === "box" ? 5 : 1, style: { shade: 1, role: "axis", datum: id } },
    ],
  );
  grid.zone(x0, top, boxW, rows, id);
  const text = f.say(value);
  const mid = x0 + boxW / 2;
  const base = top + rows - 1;
  const inner = r - thick - 3;
  const big = text.replace(/ .*$/, "");
  const wide = measureFigure(big, 1, cs);
  if (rows >= 6 && wide <= inner) {
    figure(grid, Math.round(mid - wide / 2), base - 2, big, cs, {
      ...TITLE,
      role: "value",
      datum: id,
    });
    const small = text.slice(big.length + 1);
    if (small && rows >= 8) grid.text(Math.round(mid - widthOf(small) / 2), base - 4, small, LABEL);
  } else
    grid.text(Math.round(mid - widthOf(text) / 2), base, text, { ...VALUE, shade: 4, datum: id });
  const [a, b] = [f.say(min).replace(/ .*$/, ""), f.say(max).replace(/ .*$/, "")];
  grid.text(Math.max(0, x0), base + 1, a, LABEL);
  grid.text(Math.min(area.w, x0 + boxW) - widthOf(b), base + 1, b, LABEL);
  marks.forEach((m, i) => {
    const t = marks.length > 1 ? i / (marks.length - 1) : 0.5;
    const [px, py] = [
      mid - Math.cos(t * Math.PI) * (r / 2 + 1.5),
      cy / 4 - Math.sin(t * Math.PI) * (r / 4 + 0.9),
    ];
    const w = widthOf(m);
    const x = t < 0.42 ? px - w + 0.5 : t > 0.58 ? px : px - w / 2;
    grid.text(
      Math.max(0, Math.min(area.w - w, Math.round(x))),
      Math.max(area.y, top + Math.round(py - 0.5) - (t > 0.42 && t < 0.58 ? 0 : 0)),
      m,
      LABEL,
    );
  });
  const label = options.label;
  if (label && widthOf(label) < boxW - widthOf(a) - widthOf(b) - 2)
    grid.text(Math.round(mid - widthOf(label) / 2), base + 1, label, LABEL);
  if (f.lit === id) grid.light(id);
  return grid;
}
