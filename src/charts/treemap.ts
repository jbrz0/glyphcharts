import { items, type ItemsInput } from "../core/data.ts";
import { begin, LABEL, type Options, VALUE } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { widthOf, wrap } from "../core/text.ts";
import { Wire } from "../core/wire.ts";

type Rect = { x: number; y: number; w: number; h: number };

/** Parts of a whole as areas. Neighbours share their border, like fields on a map. */
export function treemap(data: ItemsInput, options: Options = {}): Grid {
  const list = items(data)
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);
  const f = begin(options, 64, 18);
  const { grid, cs, area } = f;
  const total = list.reduce((t, d) => t + d.value, 0);
  if (!total) return grid;
  const [w, h] = [area.w - 1, area.h - 1];
  // Laid out in even units (a cell is twice as tall as wide), then snapped to cells
  const rects = squarify(
    list.map((d) => d.value / total),
    { x: 0, y: 0, w: w / 2, h },
  );
  const wire = new Wire(area.w, area.h);
  const tones = {
    ascii: ["%", "+", ":", "."],
    braille: ["⢕", "⠪", "⠢", "⠂"],
    block: ["▓", "▒", "░", "░"],
    box: ["╱", "┈", "·", " "],
    auto: ["▒", "░", "·", "·"],
  }[cs.name];
  const shades: readonly Shade[] = [2, 1, 1, 0];
  const cells = rects.map((r) => {
    const x0 = Math.round(r.x * 2);
    const y0 = Math.round(r.y);
    return { x: x0, y: y0, w: Math.round((r.x + r.w) * 2) - x0, h: Math.round(r.y + r.h) - y0 };
  });
  list.forEach((d, i) => {
    const r = cells[i]!;
    const id = grid.datum({ label: d.label, value: d.value, text: `${d.label} ${f.say(d.value)}` });
    const depth = Math.min(3, Math.floor((1 - d.value / list[0]!.value) * 4));
    for (let y = r.y + 1; y < r.y + r.h; y++)
      for (let x = r.x + 1; x < r.x + r.w; x++)
        grid.set(
          x,
          area.y + y,
          cs.name === "auto" && depth > 1 && (x + y * 2) % 4 ? " " : tones[depth]!,
          { shade: shades[depth]!, role: "fill", datum: id },
        );
    grid.zone(r.x, area.y + r.y, r.w, r.h, id);
    if (r.w > 0 && r.h > 0) wire.rect(r.x, r.y, r.w + 1, r.h + 1);
  });
  wire.ink(grid, 0, area.y, cs, { shade: 3, role: "axis" }, false);
  list.forEach((d, i) => {
    const r = cells[i]!;
    const room = r.w - 3;
    const rows = r.h - 1;
    // Two letters of a longer name say nothing
    if (rows < 1 || room < Math.min(4, widthOf(d.label))) return;
    const value = f.say(d.value);
    const oneLine = widthOf(d.label) + 1 + widthOf(value) <= room;
    const lines =
      oneLine && rows < 4 ? [d.label] : wrap(d.label, room, Math.max(1, rows - 1), cs.more);
    lines.forEach((t, k) => {
      grid.fill(r.x + 1, area.y + r.y + 1 + k, widthOf(t) + 2, 1, " ", { datum: i });
      grid.text(r.x + 2, area.y + r.y + 1 + k, t, { ...LABEL, shade: 4, datum: i });
    });
    const inline = oneLine && rows < 4;
    const y = area.y + r.y + 1 + (inline ? 0 : lines.length);
    if ((inline || rows > lines.length) && widthOf(value) <= room) {
      const x = r.x + 2 + (inline ? widthOf(d.label) + 1 : 0);
      grid.fill(x - 1, y, widthOf(value) + 2, 1, " ", { datum: i });
      grid.text(x, y, value, { ...VALUE, shade: 2, datum: i });
    }
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}

/** Bruls, Huizing and van Wijk: rows of rectangles kept as close to square as they go. */
function squarify(shares: readonly number[], into: Rect): Rect[] {
  const out: Rect[] = [];
  let { x, y, w, h } = into;
  let left = shares.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < shares.length) {
    const side = Math.min(w, h);
    const area = w * h;
    const size = (k: number) => (shares[k]! / left) * area;
    const worst = (from: number, to: number) => {
      let sum = 0;
      let big = 0;
      let small = Infinity;
      for (let k = from; k < to; k++) {
        const s = size(k);
        sum += s;
        big = Math.max(big, s);
        small = Math.min(small, s);
      }
      return Math.max((side * side * big) / (sum * sum), (sum * sum) / (side * side * small));
    };
    let to = i + 1;
    while (to < shares.length && worst(i, to + 1) <= worst(i, to)) to++;
    let sum = 0;
    for (let k = i; k < to; k++) sum += size(k);
    const thick = side > 0 ? sum / side : 0;
    let at = 0;
    const taken = shares.slice(i, to).reduce((a, b) => a + b, 0);
    for (let k = i; k < to; k++) {
      const long = thick > 0 ? size(k) / thick : 0;
      out.push(w >= h ? { x, y: y + at, w: thick, h: long } : { x: x + at, y, w: long, h: thick });
      at += long;
    }
    if (w >= h) [x, w] = [x + thick, w - thick];
    else [y, h] = [y + thick, h - thick];
    left -= taken;
    i = to;
  }
  return out;
}
