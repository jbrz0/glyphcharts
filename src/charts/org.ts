import { begin, LABEL, LIT, type Options, widest } from "../core/frame.ts";
import type { Grid, Style } from "../core/grid.ts";
import { clean, widthOf, wrap } from "../core/text.ts";
import { Wire } from "../core/wire.ts";

export type Person = {
  label: string;
  /** A second line: a title, a number. */ note?: string;
  children?: readonly Person[];
};
export type OrgOptions = Options & {
  /** Leave the choice out and it takes whichever fits. */ layout?: "boxes" | "tree";
};

type Box = {
  p: Person;
  id: number;
  lines: string[];
  note: string;
  w: number;
  h: number;
  x: number;
  y: number;
  span: number;
  kids: Box[];
  stacked: boolean;
};

/** Who answers to whom. Boxes when there is room, an indented tree when there isn't. */
export function org(data: Person, options: OrgOptions = {}): Grid {
  const width = Math.max(1, Math.floor(options.width ?? 72));
  const extra = (options.title ? 2 : 0) + (options.caption ? 2 : 0);
  const room = options.height === undefined ? Infinity : options.height - extra;
  if (options.layout !== "tree")
    // Side by side first, then with the lowest rung stacked, then with narrower boxes
    for (const [most, stack] of [
      [18, false],
      [13, false],
      [18, true],
      [13, true],
      [9, true],
    ] as const) {
      const all: Box[] = [];
      const root = measure(data, most, stack, all);
      place(root, 0, 0);
      const h = Math.max(...all.map((b) => b.y + b.h));
      if (root.span <= width && h <= room) return boxes(root, all, h, options, extra);
    }
  return tree(data, options, extra);
}

function measure(p: Person, most: number, stack: boolean, all: Box[]): Box {
  const lines = wrap(clean(p.label), most, 3);
  const note = clean(p.note ?? "");
  const w = Math.max(widest(lines), Math.min(most + 4, widthOf(note))) + 4;
  const b: Box = {
    p,
    id: all.length,
    lines,
    note,
    w,
    h: lines.length + (note ? 1 : 0) + 2,
    x: 0,
    y: 0,
    span: w,
    kids: [],
    stacked: false,
  };
  all.push(b);
  b.kids = (p.children ?? []).map((c) => measure(c, most, stack, all));
  b.stacked = stack && b.kids.length > 1 && b.kids.every((k) => !k.kids.length);
  if (b.stacked) b.span = Math.max(w, Math.max(...b.kids.map((k) => k.w)) + 4);
  else if (b.kids.length)
    b.span = Math.max(w, b.kids.reduce((t, k) => t + k.span, 0) + 2 * (b.kids.length - 1));
  return b;
}

function place(b: Box, x: number, y: number) {
  b.y = y;
  if (!b.kids.length) {
    b.x = x + ((b.span - b.w) >> 1);
    return;
  }
  if (b.stacked) {
    b.x = x;
    let at = y + b.h;
    for (const k of b.kids) {
      k.x = x + 4;
      k.y = at;
      at += k.h;
    }
    return;
  }
  const used = b.kids.reduce((t, k) => t + k.span, 0) + 2 * (b.kids.length - 1);
  let at = x + ((b.span - used) >> 1);
  for (const k of b.kids) {
    place(k, at, y + b.h + 2);
    at += k.span + 2;
  }
  const mid = (k: Box) => k.x + (k.w >> 1);
  const middle = (mid(b.kids[0]!) + mid(b.kids.at(-1)!)) >> 1;
  b.x = Math.max(x, Math.min(x + b.span - b.w, middle - (b.w >> 1)));
}

function boxes(root: Box, all: Box[], h: number, options: OrgOptions, extra: number): Grid {
  const f = begin(options, 72, h + extra);
  const { grid, cs, area } = f;
  const ox = (area.w - root.span) >> 1;
  const oy = Math.max(0, (area.h - h) >> 1);
  const wire = new Wire(area.w, area.h);
  for (const b of all)
    grid.datum({ label: b.p.label, text: b.note ? `${b.p.label}, ${b.note}` : b.p.label });
  const line: Style = { shade: 2, role: "axis" };
  for (const b of all) {
    if (!b.kids.length) continue;
    const mid = ox + b.x + (b.w >> 1);
    const low = oy + b.y + b.h - 1;
    if (b.stacked) {
      const x = ox + b.x + 2;
      for (const k of b.kids) {
        const y = oy + k.y + (k.h >> 1);
        wire.v(x, low, y, 1, line).h(x, ox + k.x, y, 1, line);
      }
    } else
      for (const k of b.kids) {
        const x = ox + k.x + (k.w >> 1);
        wire
          .v(mid, low, low + 2, 1, line)
          .h(mid, x, low + 2, 1, line)
          .v(x, low + 2, oy + k.y, 1, line);
      }
  }
  for (const b of all)
    wire.rect(
      ox + b.x,
      oy + b.y,
      b.w,
      b.h,
      b === root && !cs.ascii ? 3 : 1,
      f.lit === b.id ? LIT : { shade: 3, role: "axis", datum: b.id },
    );
  wire.ink(grid, 0, area.y, cs, { role: "axis" });
  for (const b of all) {
    const lit = f.lit === b.id;
    grid.zone(ox + b.x, area.y + oy + b.y, b.w, b.h, b.id);
    const write = (t: string, row: number, style: Style) =>
      grid.text(
        ox + b.x + Math.floor((b.w - widthOf(t)) / 2),
        area.y + oy + b.y + 1 + row,
        t,
        lit ? { ...LIT, datum: b.id } : { ...style, datum: b.id },
      );
    b.lines.forEach((t, i) => write(t, i, { shade: 4, role: "text" }));
    if (b.note) write(f.fit(b.note, b.w - 4), b.lines.length, LABEL);
  }
  return grid;
}

function tree(data: Person, options: OrgOptions, extra: number): Grid {
  const rows: { p: Person; lead: string }[] = [];
  const ascii = options.charset === "ascii";
  const [tee, end, bar] = ascii ? ["|- ", "`- ", "|  "] : ["├─ ", "└─ ", "│  "];
  const walk = (p: Person, lead: string, next: string) => {
    rows.push({ p, lead });
    const kids = p.children ?? [];
    kids.forEach((k, i) =>
      walk(
        k,
        next + (i === kids.length - 1 ? end : tee),
        next + (i === kids.length - 1 ? "   " : bar),
      ),
    );
  };
  walk(data, "", "");
  const f = begin(options, 48, rows.length + extra);
  const { grid, area } = f;
  rows.forEach(({ p, lead }, i) => {
    const label = clean(p.label);
    const note = clean(p.note ?? "");
    const id = grid.datum({ label, text: note ? `${label}, ${note}` : label });
    if (i >= area.h) return;
    grid.zone(0, area.y + i, area.w, 1, id);
    grid.text(0, area.y + i, lead, { shade: 1, role: "axis" });
    const name = f.fit(label, area.w - lead.length);
    grid.text(lead.length, area.y + i, name, { shade: i ? 3 : 4, role: "label", datum: id });
    const x = lead.length + widthOf(name) + 2;
    if (note && x + widthOf(note) <= area.w)
      grid.text(x, area.y + i, note, { ...LABEL, shade: 1, datum: id });
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
