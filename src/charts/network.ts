import { begin, LABEL, LIT, type Options } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { clean, widthOf } from "../core/text.ts";

export type Tie = { from: string; to: string; weight?: number };
export type NetworkInput = readonly (Tie | readonly [string, string, number?])[];

type Net = {
  names: string[];
  ties: { a: number; b: number; weight: number }[];
  at: [number, number][];
  degree: number[];
};
/** The layout doesn't know the size of the page, so a chart being resized keeps its shape and pays once. */
const known = new WeakMap<object, Net>();

function arrange(data: NetworkInput): Net {
  const old = known.get(data);
  if (old) return old;
  const names: string[] = [];
  const index = new Map<string, number>();
  const idOf = (name: string) => {
    const key = clean(name);
    if (!index.has(key)) index.set(key, names.push(key) - 1);
    return index.get(key)!;
  };
  const ties = data.map((d) =>
    Array.isArray(d)
      ? { a: idOf(d[0]), b: idOf(d[1]), weight: d[2] ?? 1 }
      : { a: idOf((d as Tie).from), b: idOf((d as Tie).to), weight: (d as Tie).weight ?? 1 },
  );
  const n = names.length;
  const degree = names.map((_, i) => ties.filter((t) => t.a === i || t.b === i).length);
  // A sunflower to start with: even, and the same every time
  const at = names.map((_, i) => {
    const r = Math.sqrt((i + 0.5) / n);
    return [Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r] as [number, number];
  });
  const k = Math.sqrt(3 / Math.max(1, n));
  const push = at.map(() => [0, 0] as [number, number]);
  const rounds = n > 120 ? 80 : 320;
  for (let round = 0; round < rounds; round++) {
    for (const p of push) p[0] = p[1] = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const [dx, dy] = [at[i]![0] - at[j]![0], at[i]![1] - at[j]![1]];
        const d2 = dx * dx + dy * dy + 1e-4;
        const s = (k * k) / d2;
        push[i]![0] += dx * s;
        push[i]![1] += dy * s;
        push[j]![0] -= dx * s;
        push[j]![1] -= dy * s;
      }
    for (const { a, b } of ties) {
      const [dx, dy] = [at[a]![0] - at[b]![0], at[a]![1] - at[b]![1]];
      const s = Math.hypot(dx, dy) / k;
      push[a]![0] -= dx * s;
      push[a]![1] -= dy * s;
      push[b]![0] += dx * s;
      push[b]![1] += dy * s;
    }
    const heat = 0.12 * (1 - round / rounds) + 0.002;
    at.forEach((p, i) => {
      const [x, y] = [push[i]![0] - p[0] * 0.6, push[i]![1] - p[1] * 0.6];
      const size = Math.hypot(x, y) || 1;
      p[0] += (x / size) * Math.min(size, heat);
      p[1] += (y / size) * Math.min(size, heat);
    });
  }
  const net = { names, ties, at, degree };
  known.set(data, net);
  return net;
}

/** Things and the ties between them. Well connected ones come out stronger. */
export function network(data: NetworkInput, options: Options = {}): Grid {
  const f = begin(options, 64, 20);
  const { grid, cs, area } = f;
  const { names, ties, at, degree } = arrange(data);
  const n = names.length;
  if (!n) return grid;
  const pad = Math.min(8, Math.floor(area.w / 6));
  const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
  const fit = (v: number, all: readonly number[], room: number) => {
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    return hi > lo ? ((v - lo) / (hi - lo)) * (room - 1) : (room - 1) / 2;
  };
  const cell = at.map(
    (p) =>
      [pad + Math.round(fit(p[0], xs, area.w - pad * 2)), Math.round(fit(p[1], ys, area.h))] as [
        number,
        number,
      ],
  );
  // Two in one cell can't both be seen
  const taken = new Set<string>();
  for (const c of cell) {
    for (let r = 0; taken.has(`${c}`) && r < 200; r++) {
      const a = r * 2.4;
      const [x, y] = [
        c[0] + Math.round(Math.cos(a) * (1 + r / 5)),
        c[1] + Math.round(Math.sin(a) * (1 + r / 9)),
      ];
      if (x >= 0 && y >= 0 && x < area.w && y < area.h && !taken.has(`${[x, y]}`))
        [c[0], c[1]] = [x, y];
    }
    taken.add(`${c}`);
  }
  const heaviest = Math.max(...ties.map((t) => t.weight));
  const near = new Set<number>(
    f.lit >= 0 ? ties.flatMap((t) => (t.a === f.lit ? [t.b] : t.b === f.lit ? [t.a] : [])) : [],
  );
  for (const pass of [false, true]) {
    const r = new Raster(area.w, area.h);
    ties.forEach((t, i) => {
      const lit = f.lit >= 0 && (t.a === f.lit || t.b === f.lit);
      if (lit !== pass) return;
      const [a, b] = [cell[t.a]!, cell[t.b]!];
      r.line(
        a[0] * 2 + 0.5,
        a[1] * 4 + 1.5,
        b[0] * 2 + 0.5,
        b[1] * 4 + 1.5,
        i,
        t.weight < heaviest * 0.5 && !cs.ascii ? [1, 1] : undefined,
      );
    });
    r.ink(
      grid,
      area.x,
      area.y,
      cs,
      (o) =>
        pass
          ? LIT
          : {
              shade: (ties[Math.max(0, o)]!.weight >= heaviest * 0.5 ? 2 : 1) as Shade,
              role: "axis",
            },
      { thin: true, hand: cs.line === "box" ? "braille" : cs.line },
    );
  }
  const most = Math.max(...degree);
  const order = names.map((_, i) => i).sort((a, b) => degree[b]! - degree[a]!);
  names.forEach((name, i) =>
    grid.datum({
      label: name,
      value: degree[i],
      text: `${name}: ${degree[i]} ${degree[i] === 1 ? "tie" : "ties"}`,
    }),
  );
  // A cell reads out the nearest one
  for (let y = 0; y < area.h; y++)
    for (let x = 0; x < area.w; x++) {
      let best = 6;
      let id = -1;
      cell.forEach((c, i) => {
        const d = Math.hypot((c[0] - x) / 2, c[1] - y);
        if (d < best) [best, id] = [d, i];
      });
      if (id >= 0) grid.zone(x, area.y + y, 1, 1, id);
    }
  const busy = new Uint8Array(area.w * area.h);
  for (const [x, y] of cell) busy[y * area.w + x] = 1;
  for (const i of order) {
    const [x, y] = cell[i]!;
    const lit = i === f.lit || near.has(i);
    const big = degree[i]! > most * 0.6;
    grid.set(
      x,
      area.y + y,
      big ? (cs.ascii ? "@" : cs.point) : cs.marks[cs.name === "box" ? 0 : 1]!,
      { shade: big ? 4 : 3, role: lit ? "highlight" : "mark", datum: i },
    );
  }
  for (const i of order) {
    const [x, y] = cell[i]!;
    const lit = i === f.lit || near.has(i);
    const text = names[i]!;
    const w = widthOf(text);
    const free = (tx: number, ty: number) => {
      if (tx < 0 || ty < 0 || tx + w > area.w || ty >= area.h) return -1;
      let ink = 0;
      for (let c = Math.max(0, tx - 1); c < Math.min(area.w, tx + w + 1); c++) {
        if (busy[ty * area.w + c] && !(c === x && ty === y)) return -1;
        if (c >= tx && c < tx + w && grid.at(c, area.y + ty) !== " ") ink++;
      }
      return ink;
    };
    // Whichever side covers the fewest lines
    const spots = [
      [x + 2, y],
      [x - 1 - w, y],
      [x - (w >> 1), y - 1],
      [x - (w >> 1), y + 1],
    ]
      .map(([tx, ty]) => ({ tx: tx!, ty: ty!, ink: free(tx!, ty!) }))
      .filter((s) => s.ink >= 0);
    const spot = spots.sort((a, b) => a.ink - b.ink)[0];
    if (!spot) continue;
    grid.text(
      spot.tx,
      area.y + spot.ty,
      text,
      lit ? { ...LIT, datum: i } : { ...LABEL, shade: degree[i]! > most * 0.6 ? 4 : 2, datum: i },
    );
    for (let c = spot.tx; c < spot.tx + w; c++) busy[spot.ty * area.w + c] = 1;
  }
  return grid;
}
