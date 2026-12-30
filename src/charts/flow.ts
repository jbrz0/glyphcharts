import { begin, type Frame, LABEL, LIT, type Options, widest } from "../core/frame.ts";
import type { Grid, Style } from "../core/grid.ts";
import { settle } from "../core/settle.ts";
import { clean, widthOf, wrap } from "../core/text.ts";
import { Wire } from "../core/wire.ts";

export type FlowEdge = { from: string; to: string; label?: string };
export type FlowInput =
  /** One arrow a line: "Wind? -> Stay: yes". */
  | string
  | readonly (FlowEdge | readonly [string, string, string?])[]
  | {
      nodes?: readonly { id: string; label?: string; kind?: NodeKind }[];
      edges: readonly (FlowEdge | readonly [string, string, string?])[];
    };
/** A step is a box, a question has pointed sides, an end has a double border. */
export type NodeKind = "step" | "ask" | "end";
export type FlowOptions = Options & { direction?: "down" | "right" };

type Node = {
  id: string;
  label: string;
  kind: NodeKind;
  layer: number;
  lines: string[];
  w: number;
  h: number;
  c: number;
  datum: number;
  real: boolean;
};
type Hop = { a: Node; b: Node; edge: Edge; first: boolean; last: boolean };
type Edge = { a: string; b: string; label: string; back: boolean };

function read(data: FlowInput) {
  const nodes = new Map<string, { label: string; kind?: NodeKind }>();
  const edges: Edge[] = [];
  const add = (from: string, to: string, label = "") => {
    [from, to] = [clean(from).trim(), clean(to).trim()];
    for (const id of [from, to]) if (id && !nodes.has(id)) nodes.set(id, { label: id });
    if (from && to && from !== to)
      edges.push({ a: from, b: to, label: clean(label).trim(), back: false });
  };
  if (typeof data === "string") {
    for (const line of data.split(/\r?\n/)) {
      const parts = line.split(/\s*-+>\s*/);
      for (let i = 1; i < parts.length; i++) {
        const [to = "", label] = i === parts.length - 1 ? parts[i]!.split(/:\s+/) : [parts[i]!];
        add(parts[i - 1]!, to, label);
      }
    }
  } else {
    const list = "edges" in data ? data.edges : data;
    if ("edges" in data)
      for (const n of data.nodes ?? [])
        nodes.set(clean(n.id).trim(), { label: clean(n.label ?? n.id), kind: n.kind });
    for (const e of list)
      if (Array.isArray(e)) add(e[0], e[1], e[2]);
      else add((e as FlowEdge).from, (e as FlowEdge).to, (e as FlowEdge).label);
  }
  return { nodes, edges };
}

/** Steps and the arrows between them, laid out in layers. */
export function flow(data: FlowInput, options: FlowOptions = {}): Grid {
  const { nodes: found, edges } = read(data);
  const ids = [...found.keys()];
  // Arrows that would close a loop are drawn backwards, so layers always go one way
  const state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const e of edges) {
      if (e.a !== id) continue;
      if (state.get(e.b) === 1) e.back = true;
      else if (!state.has(e.b)) visit(e.b);
    }
    state.set(id, 2);
  };
  for (const id of ids) if (!edges.some((e) => e.b === id)) visit(id);
  for (const id of ids) if (!state.has(id)) visit(id);
  const layer = new Map(ids.map((id) => [id, 0]));
  for (let k = 0; k < ids.length; k++)
    for (const e of edges) {
      const [a, b] = e.back ? [e.b, e.a] : [e.a, e.b];
      if (layer.get(b)! <= layer.get(a)!) layer.set(b, layer.get(a)! + 1);
    }

  const width = Math.max(1, Math.floor(options.width ?? 64));
  const extra = (options.title ? 2 : 0) + (options.caption ? 2 : 0);
  const room = options.height === undefined ? Infinity : options.height - extra;
  const tries: Plan[] = [];
  for (const direction of options.direction ? [options.direction] : (["down", "right"] as const))
    for (const most of [26, 20, 16, 12, 9]) {
      const p = plan(found, edges, layer, direction, most);
      if (p.w <= width && p.h <= room) tries.push(p);
    }
  // The first that fits keeps words on the fewest lines. A short wide space turns it on its side
  const best = tries[0];
  if (!best) return outline(found, edges, options);
  const f = begin(options, 64, best.h + extra);
  draw(f, best, edges);
  return f.grid;
}

type Plan = {
  down: boolean;
  layers: Node[][];
  hops: Hop[];
  starts: number[];
  sizes: number[];
  tracks: { of: Map<Hop, number>; count: number }[];
  ports: Map<Hop, number>;
  tops: Map<Hop, number>;
  before: (n: Node) => number;
  w: number;
  h: number;
};

function plan(
  found: ReturnType<typeof read>["nodes"],
  edges: readonly Edge[],
  layer: Map<string, number>,
  direction: "down" | "right",
  most: number,
): Plan {
  const down = direction === "down";
  const count = Math.max(0, ...layer.values()) + 1;
  const layers: Node[][] = Array.from({ length: count }, () => []);
  const nodes = new Map<string, Node>();
  let id = 0;
  for (const [key, n] of found) {
    const outs = edges.filter((e) => e.a === key);
    const kind = n.kind ?? (/\?$/.test(n.label) ? "ask" : outs.length ? "step" : "end");
    const lines = wrap(n.label, most, 4);
    // Room under the box for every way out and its word
    const ways = down ? outs.reduce((t, e) => t + widthOf(e.label) + 3, 0) - 1 : 0;
    const w = Math.max(widest(lines) + (kind === "ask" ? 6 : 4), outs.length > 1 ? ways : 0);
    // On its side, a box in a loop needs a second row for the way back
    const loop = !down && edges.some((e) => e.back && (e.a === key || e.b === key));
    const node: Node = {
      id: key,
      label: n.label,
      kind,
      layer: layer.get(key)!,
      lines,
      w,
      h: Math.max(loop ? 5 : 3, lines.length + 2 + (down || lines.length % 2 ? 0 : 1)),
      c: 0,
      datum: id++,
      real: true,
    };
    nodes.set(key, node);
    layers[node.layer]!.push(node);
  }
  const hops: Hop[] = [];
  for (const edge of edges) {
    const [a, b] = (edge.back ? [edge.b, edge.a] : [edge.a, edge.b]).map((k) => nodes.get(k)!) as [
      Node,
      Node,
    ];
    let last = a;
    for (let l = a.layer + 1; l <= b.layer; l++) {
      const next =
        l === b.layer
          ? b
          : {
              id: "",
              label: "",
              kind: "step" as const,
              layer: l,
              lines: [],
              w: 1,
              h: 1,
              c: 0,
              datum: -1,
              real: false,
            };
      if (!next.real) layers[l]!.push(next);
      hops.push({ a: last, b: next, edge, first: last === a, last: next === b });
      last = next;
    }
  }
  const into = new Map<Node, Node[]>();
  const from = new Map<Node, Node[]>();
  for (const h of hops) {
    into.set(h.b, [...(into.get(h.b) ?? []), h.a]);
    from.set(h.a, [...(from.get(h.a) ?? []), h.b]);
  }
  const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  // Untangle: each node goes to the average place of what it connects to
  for (let pass = 0; pass < 10; pass++) {
    const near = pass % 2 ? from : into;
    for (const l of pass % 2 ? [...layers].reverse() : layers) {
      const place = new Map(l.map((n, i) => [n, i]));
      const want = new Map(
        l.map((n) => [
          n,
          near.get(n)?.length
            ? mean(
                near
                  .get(n)!
                  .map(
                    (m) => layers[m.layer]!.indexOf(m) / Math.max(1, layers[m.layer]!.length - 1),
                  ),
              )
            : place.get(n)! / Math.max(1, l.length - 1),
        ]),
      );
      l.sort((a, b) => want.get(a)! - want.get(b)! || place.get(a)! - place.get(b)!);
    }
  }
  const across = (n: Node) => (down ? n.w : n.h);
  // Lines hang on the middle cell, or the one left of the middle when the size is even
  const before = (n: Node) => (across(n) - 1) >> 1;
  const after = (n: Node) => across(n) - 1 - before(n);
  const gap = down ? 3 : 1;
  for (const l of layers) {
    let at = 0;
    for (const n of l) {
      n.c = at + across(n) / 2;
      at += across(n) + gap;
    }
  }
  for (let pass = 0; pass < 12; pass++) {
    const near = pass % 2 ? from : into;
    for (const l of pass % 2 ? [...layers].reverse() : layers) {
      const at = settle(
        l.map((n) => (near.get(n)?.length ? mean(near.get(n)!.map((m) => m.c)) : n.c)),
        l.map(across),
        gap,
      );
      l.forEach((n, i) => (n.c = at[i]!));
    }
  }
  // To whole cells
  for (const l of layers) {
    let least = -Infinity;
    for (const n of l) {
      n.c = Math.max(Math.round(n.c - 0.5), least + before(n));
      least = n.c + after(n) + 1 + gap;
    }
  }
  const low = Math.min(...layers.flat().map((n) => n.c - before(n)));
  for (const n of layers.flat()) n.c -= low;
  const span = Math.max(...layers.flat().map((n) => n.c + after(n))) + 1;

  const ports = new Map<Hop, number>();
  // A way back leaves beside the way in, not on top of it
  const tops = new Map<Hop, number>(
    hops.map((h) => [
      h,
      h.b.c + (h.last && h.edge.back ? (down ? Math.min(4, after(h.b) - 1) : 1) : 0),
    ]),
  );
  const top = (h: Hop) => tops.get(h)!;
  const tracks = layers.slice(1).map((_, l) => {
    const mine = hops.filter((h) => h.a.layer === l);
    for (const n of layers[l]!) {
      const outs = mine.filter((h) => h.a === n).sort((p, q) => p.b.c - q.b.c);
      if (!down) for (const h of outs) ports.set(h, n.c + (h.first && h.edge.back ? 1 : 0));
      else if (outs.length < 2) for (const h of outs) ports.set(h, n.c);
      else {
        const widths = outs.map((h) => (h.first ? widthOf(h.edge.label) : 0) + 3);
        const total = widths.reduce((a, b) => a + b, 0) - 3 - (widths.at(-1)! - 3);
        // Two plain ways out hang evenly around the middle
        const even = widths.every((w) => w === 3);
        let x = n.c - Math.floor((even ? (outs.length - 1) * 4 : total) / 2);
        outs.forEach((h, i) => {
          ports.set(h, Math.max(n.c - before(n) + 1, Math.min(n.c + after(n) - 1, x)));
          x += even ? 4 : widths[i]!;
        });
      }
    }
    // One lane for everything that ends in the same place, lanes apart where they would touch
    const groups = new Map<string, Hop[]>();
    for (const h of mine) {
      const key = `${layers[l + 1]!.indexOf(h.b)} ${top(h)}`;
      if (ports.get(h) !== top(h)) groups.set(key, [...(groups.get(key) ?? []), h]);
    }
    const list = [...groups.values()].map((hs) => {
      const xs = [top(hs[0]!), ...hs.map((h) => ports.get(h)!)];
      return { hs, lo: Math.min(...xs), hi: Math.max(...xs), lane: 0 };
    });
    // Those reaching furthest turn off last on the way out
    list.sort((p, q) => p.hi - p.lo - (q.hi - q.lo));
    const of = new Map<Hop, number>();
    let used = 0;
    const done: typeof list = [];
    for (const g of list) {
      const clash = (lane: number) =>
        done.some((o) => o.lane === lane && g.lo <= o.hi + 1 && g.hi >= o.lo - 1);
      let lane = 0;
      while (clash(lane)) lane++;
      g.lane = lane;
      done.push(g);
      used = Math.max(used, lane + 1);
    }
    for (const g of list) for (const h of g.hs) of.set(h, g.lane);
    return { of, count: used };
  });
  const sizes = layers.map((l) => Math.max(...l.map((n) => (n.real ? (down ? n.h : n.w) : 1))));
  const starts = [0];
  for (let l = 1; l < layers.length; l++) {
    const t = tracks[l - 1]!.count;
    const word = Math.max(
      0,
      ...hops.filter((h) => h.a.layer === l - 1).map((h) => widthOf(h.edge.label)),
    );
    starts.push(
      starts[l - 1]! + sizes[l - 1]! + (down ? 2 + t : 2 + t * 2 + (word ? word + 3 : 0) + 1),
    );
  }
  const long = starts.at(-1)! + sizes.at(-1)!;
  return {
    down,
    layers,
    hops,
    starts,
    sizes,
    tracks,
    ports,
    tops,
    before,
    w: down ? span : long,
    h: down ? long : span,
  };
}

function draw(f: Frame, p: Plan, edges: readonly Edge[]) {
  const { grid, cs, area } = f;
  const { down } = p;
  const wire = new Wire(area.w, area.h);
  const [ox, oy] = [Math.floor((area.w - p.w) / 2), Math.max(0, Math.floor((area.h - p.h) / 2))];
  const at = (main: number, cross: number): [number, number] =>
    down ? [ox + cross, oy + main] : [ox + main, oy + cross];
  const nodes = p.layers
    .flat()
    .filter((n) => n.real)
    .sort((a, b) => a.datum - b.datum);
  for (const n of nodes) grid.datum({ label: n.label, text: n.label });
  const ids = edges.map((e) =>
    grid.datum({
      label: `${e.a} to ${e.b}`,
      text: `${e.a} to ${e.b}${e.label ? `: ${e.label}` : ""}`,
    }),
  );
  const words: { x: number; y: number; text: string; id: number }[] = [];
  const heads: { x: number; y: number; char: string; style: Style }[] = [];
  const near = (e: Edge, id: number) =>
    f.lit === id || nodes[f.lit]?.id === e.a || nodes[f.lit]?.id === e.b;
  // Lit lines go last, so they win where they share cells
  const order = [...p.hops].sort(
    (a, b) =>
      Number(near(a.edge, ids[edges.indexOf(a.edge)]!)) -
      Number(near(b.edge, ids[edges.indexOf(b.edge)]!)),
  );
  for (const h of order) {
    const l = h.a.layer;
    const id = ids[edges.indexOf(h.edge)]!;
    const style: Style = near(h.edge, id)
      ? { ...LIT, datum: id }
      : { shade: 2, role: "axis", datum: id };
    const { of } = p.tracks[l]!;
    const size = (n: Node) => (down ? n.h : n.w);
    const exit = p.starts[l]! + (h.a.real ? size(h.a) : 0);
    const enter = p.starts[l + 1]! - 1;
    const port = p.ports.get(h)!;
    const top = p.tops.get(h)!;
    const base = p.starts[l]! + p.sizes[l]!;
    const lane = of.has(h) ? base + 1 + of.get(h)! * (down ? 1 : 2) : -1;
    const run = (m0: number, m1: number, c: number) => {
      const [x0, y0] = at(m0, c);
      const [x1, y1] = at(m1, c);
      if (down) wire.v(x0, y0, y1, 1, style);
      else wire.h(x0, x1, y0, 1, style);
    };
    // Lines start on the border so they join it
    const from = h.a.real ? exit - 1 : exit;
    // An arrow stops at its head. The tail of a way back goes on to the border
    const to = enter + (h.b.real && !h.edge.back ? 0 : 1);
    if (lane < 0) run(from, to, port);
    else {
      run(from, lane, port);
      const [x0, y0] = at(lane, port);
      const [x1, y1] = at(lane, top);
      if (down) wire.h(x0, x1, y0, 1, style);
      else wire.v(x0, y0, y1, 1, style);
      run(lane, to, top);
    }
    if (!h.b.real) run(p.starts[l + 1]!, p.starts[l + 1]! + p.sizes[l + 1]!, h.b.c);
    if (h.last && !h.edge.back) {
      const [x, y] = at(enter, top);
      heads.push({
        x,
        y,
        char: down ? cs.arrows.down : cs.arrows.right,
        style: { ...style, shade: style.role === "highlight" ? 4 : 3 },
      });
    }
    if (h.first && h.edge.back) {
      const [x, y] = at(exit, port);
      heads.push({
        x,
        y,
        char: down ? cs.arrows.up : cs.arrows.left,
        style: { ...style, shade: style.role === "highlight" ? 4 : 3 },
      });
    }
    if (h.first && h.edge.label) {
      const [x, y] = down ? at(exit, port) : at(enter, top);
      words.push({ x: down ? x + 2 : x - 2 - widthOf(h.edge.label), y, text: h.edge.label, id });
    }
  }
  const boxes: { n: Node; x: number; y: number }[] = nodes.map((n) => {
    const [x, y] = at(p.starts[n.layer]!, n.c - p.before(n));
    return { n, x, y };
  });
  for (const { n, x, y } of boxes) {
    const lit = f.lit === n.datum;
    if (n.kind !== "ask")
      wire.rect(
        x,
        y,
        n.w,
        n.h,
        n.kind === "end" && !cs.ascii ? 3 : 1,
        lit ? LIT : { shade: 3, role: "axis", datum: n.datum },
      );
  }
  wire.ink(grid, area.x, area.y, cs, { role: "axis" });
  for (const { n, x, y } of boxes) {
    const lit = f.lit === n.datum;
    const style: Style = lit
      ? { ...LIT, datum: n.datum }
      : { shade: 3, role: "axis", datum: n.datum };
    const oy2 = area.y + y;
    if (n.kind === "ask") {
      const [flat, up, dn] = cs.ascii ? ["-", "/", "\\"] : ["─", "╱", "╲"];
      for (let i = 1; i < n.w - 1; i++) {
        grid.set(x + i, oy2, i === 1 ? up! : i === n.w - 2 ? dn! : flat!, style);
        const port = [...p.ports].some(([h, c]) => down && h.a === n && ox + c === x + i);
        const back = [...p.tops].some(
          ([h, c]) => down && h.b === n && h.edge.back && ox + c === x + i,
        );
        if (back) grid.set(x + i, oy2, cs.ascii ? "+" : "┴", style);
        grid.set(
          x + i,
          oy2 + n.h - 1,
          i === 1 ? dn! : i === n.w - 2 ? up! : port ? (cs.ascii ? "+" : "┬") : flat!,
          style,
        );
      }
      for (let j = 1; j < n.h - 1; j++) {
        const middle = j === (n.h - 1) / 2 || n.h === 3;
        grid.set(x, oy2 + j, middle ? "<" : cs.ascii ? "|" : "│", style);
        grid.set(x + n.w - 1, oy2 + j, middle ? ">" : cs.ascii ? "|" : "│", style);
      }
    }
    grid.fill(x + 1, oy2 + 1, n.w - 2, n.h - 2, " ", { datum: n.datum });
    const top = oy2 + 1 + ((n.h - 2 - n.lines.length) >> 1);
    n.lines.forEach((t, k) =>
      grid.text(
        x + Math.floor((n.w - widthOf(t)) / 2),
        top + k,
        t,
        lit
          ? { ...LIT, datum: n.datum }
          : { shade: n.kind === "step" ? 3 : 4, role: "text", datum: n.datum },
      ),
    );
  }
  for (const h of heads) grid.set(h.x, area.y + h.y, h.char, h.style);
  for (const w of words) {
    // Beside a line going down, on a line going across
    if (!down) grid.fill(w.x - 1, area.y + w.y, widthOf(w.text) + 2, 1, " ", { datum: w.id });
    grid.text(w.x, area.y + w.y, w.text, f.lit === w.id ? LIT : { ...LABEL, datum: w.id });
  }
}

/** When nothing else fits: every step on a line, its ways out under it. */
function outline(
  found: ReturnType<typeof read>["nodes"],
  edges: readonly Edge[],
  options: FlowOptions,
): Grid {
  const rows: { indent: number; text: string; id: number }[] = [];
  let id = 0;
  for (const [key, n] of found) {
    rows.push({ indent: 0, text: n.label, id: id++ });
    for (const e of edges)
      if (e.a === key)
        rows.push({
          indent: 2,
          text: `${e.label ? `${e.label}: ` : ""}${found.get(e.b)!.label}`,
          id: -1,
        });
  }
  const f = begin(options, 40, rows.length + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  for (const [, n] of found) f.grid.datum({ label: n.label, text: n.label });
  rows.slice(0, f.area.h).forEach((r, i) => {
    if (r.indent) f.grid.set(0, f.area.y + i, f.cs.ascii ? ">" : "→", { shade: 1, role: "axis" });
    f.grid.text(
      r.indent,
      f.area.y + i,
      f.fit(r.text, f.area.w - r.indent),
      r.indent ? LABEL : { shade: 4, role: "label", datum: r.id },
    );
  });
  if (f.lit >= 0) f.grid.light(f.lit);
  return f.grid;
}
