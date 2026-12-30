import { fillBands } from "../core/bands.ts";
import { begin, LABEL, type Options, VALUE, widest } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { clean, widthOf } from "../core/text.ts";

export type Link = { from: string; to: string; value: number };

type Node = {
  name: string;
  layer: number;
  value: number;
  y: number;
  h: number;
  in: Flow[];
  out: Flow[];
  id: number;
};
type Flow = { a: Node; b: Node; value: number; ya: number; yb: number; h: number; id: number };

/** Where things go: each ribbon is as thick as its amount. */
export function sankey(
  data: readonly (Link | readonly [string, string, number])[],
  options: Options = {},
): Grid {
  const links = data
    .map((d) =>
      Array.isArray(d)
        ? { from: clean(d[0]), to: clean(d[1]), value: Number(d[2]) }
        : { from: clean((d as Link).from), to: clean((d as Link).to), value: (d as Link).value },
    )
    .filter((d) => d.value > 0 && d.from !== d.to);
  const f = begin(options, 72, 18);
  const { grid, cs, area } = f;
  const nodes = new Map<string, Node>();
  const node = (name: string) => {
    let n = nodes.get(name);
    if (!n)
      nodes.set(name, (n = { name, layer: 0, value: 0, y: 0, h: 0, in: [], out: [], id: -1 }));
    return n;
  };
  const flows = links.map((d) => {
    const flow: Flow = {
      a: node(d.from),
      b: node(d.to),
      value: d.value,
      ya: 0,
      yb: 0,
      h: 0,
      id: -1,
    };
    flow.a.out.push(flow);
    flow.b.in.push(flow);
    return flow;
  });
  if (!flows.length) return grid;
  const all = [...nodes.values()];
  // Longest way in decides the column. The count stops a loop from running forever
  for (let k = 0; k < all.length; k++)
    for (const l of flows)
      if (l.b.layer <= l.a.layer && l.a.layer < all.length) l.b.layer = l.a.layer + 1;
  const last = Math.max(...all.map((n) => n.layer));
  for (const n of all) if (!n.out.length) n.layer = last;
  for (const n of all)
    n.value = Math.max(
      n.in.reduce((t, l) => t + l.value, 0),
      n.out.reduce((t, l) => t + l.value, 0),
    );
  const layers = Array.from({ length: last + 1 }, (_, k) =>
    all.filter((n) => n.layer === k),
  ).filter((l) => l.length);

  const H = area.h * 4;
  const most = Math.max(...layers.map((l) => l.length));
  const gap = most > 1 ? Math.max(4, Math.min(10, Math.floor((H * 0.4) / (most - 1)))) : 0;
  const unit = Math.min(
    ...layers.map(
      (l) => Math.max(1, H - gap * (l.length - 1)) / l.reduce((t, n) => t + n.value, 0),
    ),
  );
  const settle = (l: Node[]) => {
    const used = l.reduce((t, n) => t + n.h, 0) + gap * (l.length - 1);
    let y = (H - used) / 2;
    for (const n of l) {
      n.y = y;
      y += n.h + gap;
    }
  };
  for (const n of all) n.h = Math.max(1.5, n.value * unit);
  layers.forEach(settle);
  // A few passes left and right put every node near what it connects to
  for (let pass = 0; pass < 8; pass++) {
    const down = pass % 2 === 0;
    for (const l of down ? layers : [...layers].reverse()) {
      const pull = (n: Node) => {
        const near = down ? n.in : n.out;
        const sum = near.reduce((t, f) => t + f.value, 0);
        return sum
          ? near.reduce((t, f) => t + (down ? f.a.y + f.a.h / 2 : f.b.y + f.b.h / 2) * f.value, 0) /
              sum
          : n.y + n.h / 2;
      };
      const want = new Map(l.map((n) => [n, pull(n)]));
      l.sort((a, b) => want.get(a)! - want.get(b)!);
      settle(l);
    }
  }
  for (const n of all) {
    let y = n.y;
    for (const l of [...n.out].sort((p, q) => p.b.y - q.b.y)) {
      l.ya = y;
      l.h = l.value * unit;
      y += l.h;
    }
    y = n.y;
    for (const l of [...n.in].sort((p, q) => p.a.y - q.a.y)) {
      l.yb = y;
      y += l.value * unit;
    }
  }

  const ends = widest(layers.at(-1)!.map((n) => n.name));
  const tail = Math.min(ends + 1, Math.floor(area.w * 0.28));
  const span = area.w - tail - 1;
  const xOf = (k: number) =>
    layers.length > 1 ? Math.round((k * (span - 1)) / (layers.length - 1)) : 0;
  all.forEach(
    (n) =>
      (n.id = grid.datum({ label: n.name, value: n.value, text: `${n.name} ${f.say(n.value)}` })),
  );
  flows.forEach(
    (l) =>
      (l.id = grid.datum({
        label: `${l.a.name} to ${l.b.name}`,
        value: l.value,
        text: `${l.a.name} to ${l.b.name}: ${f.say(l.value)}`,
      })),
  );
  const order = [...nodes.values()];
  const tones: readonly Shade[] = [2, 1, 2, 1];
  // Thick ribbons first, so thin ones cross in front of them
  for (const l of [...flows].sort((p, q) => q.h - p.h)) {
    const [k0, k1] = [
      layers.findIndex((s) => s.includes(l.a)),
      layers.findIndex((s) => s.includes(l.b)),
    ];
    const [x0, x1] = [xOf(k0) + 1, xOf(k1)];
    const w = x1 - x0;
    if (w < 1) continue;
    const top = Array.from({ length: w * 2 }, (_, x) => {
      const t = Math.max(0, Math.min(1, (x + 0.5) / (w * 2)));
      const s = t * t * (3 - 2 * t);
      return l.ya + (l.yb - l.ya) * s;
    });
    const k = order.indexOf(l.a);
    const lit = f.lit === l.id || f.lit === l.a.id || f.lit === l.b.id;
    fillBands(f, { x: x0, y: area.y, w, h: area.h }, [
      {
        upper: top,
        lower: top.map((y) => y + Math.max(1, l.h - (l.h > 3 ? 1 : 0))),
        texture: 1 + (k % 5),
        datum: () => l.id,
        style: { shade: tones[k % 4]!, role: lit ? "highlight" : "fill", series: k, datum: l.id },
      },
    ]);
  }
  for (const n of all) {
    const x = xOf(layers.findIndex((s) => s.includes(n)));
    const [y0, y1] = [
      Math.round(n.y / 2),
      Math.max(Math.round(n.y / 2) + 1, Math.round((n.y + n.h) / 2)),
    ];
    for (let r = y0 >> 1; r * 2 < y1; r++) {
      const [up, low] = [r * 2 >= y0 && r * 2 < y1, r * 2 + 1 >= y0 && r * 2 + 1 < y1];
      grid.set(
        x,
        area.y + r,
        up && low
          ? cs.up[8]!
          : cs.ascii
            ? "#"
            : cs.name === "box"
              ? "│"
              : cs.name === "braille"
                ? up
                  ? "⠛"
                  : "⣤"
                : up
                  ? "▀"
                  : "▄",
        { shade: 4, role: f.lit === n.id ? "highlight" : "mark", datum: n.id },
      );
    }
    const end = n.layer === last;
    const row = area.y + Math.max(0, Math.min(area.h - 1, Math.floor((n.y + n.h / 2) / 4)));
    const next = end ? area.w : xOf(layers.findIndex((s) => s.includes(n)) + 1);
    const room = next - x - 3;
    const name = f.fit(n.name, end ? area.w - x - 2 : room);
    const value = f.say(n.value);
    const style = f.lit === n.id ? ({ shade: 4, role: "highlight" } as const) : LABEL;
    if (end) grid.text(x + 2, row, name, { ...style, shade: 3, datum: n.id });
    else {
      grid.fill(x + 1, row, widthOf(name) + 2, 1, " ", { datum: n.id });
      grid.text(x + 2, row, name, { ...style, shade: 4, datum: n.id });
    }
    if (n.h >= 9 && widthOf(value) <= (end ? area.w - x - 2 : room)) {
      if (!end) grid.fill(x + 1, row + 1, widthOf(value) + 2, 1, " ", { datum: n.id });
      grid.text(x + 2, row + 1, value, { ...VALUE, shade: 2, datum: n.id });
    }
  }
  return grid;
}
