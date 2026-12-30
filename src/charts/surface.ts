import { begin, type Frame, LIT, MARK, type Options } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster, shadeOf } from "../core/raster.ts";
import { extent } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";

export type View = {
  /** Which way it is turned, in degrees. */
  turn?: number;
  /** How far it leans toward you: 0 is side on, 90 is straight down. */
  tilt?: number;
  /** Where the light stands: the compass direction and the height, in degrees. It stays put while the thing turns. */
  light?: readonly [number, number];
  /** "light" when characters are brighter than the page, "dark" when they are printed on paper. Shadows come out right in both. */
  ink?: "light" | "dark";
};
export type Hit = {
  /** Place on the ground, 0 to 1 both ways. */
  u: number;
  v: number;
  height: number;
  /** How well lit it is, 0 to 1. */
  lit: number;
  /** The cut side of the block rather than its top. */
  side: boolean;
  /** The cell of the grid being drawn. */
  x: number;
  y: number;
};
export type SurfaceOptions = Options &
  View & {
    /** Heights between these fill the space. */
    min?: number;
    max?: number;
    /** Height next to width. */
    rise?: number;
    style?: "lit" | "mesh";
    /** Lines of the mesh each way. */
    lines?: number;
    /** Changes how bright a point is: water, snow, a road. */
    paint?: (hit: Hit) => number;
    /** Size next to the space there is. */
    zoom?: number;
    /** Names standing on the ground. Hidden while something is in front of them. */
    marks?: readonly { u: number; v: number; text: string; sign?: string }[];
  };
export type SurfaceInput = readonly (readonly number[])[] | ((u: number, v: number) => number);

const RAD = Math.PI / 180;

/**
 * A landscape of numbers: rows and columns of heights, or a function of two
 * values from 0 to 1. Each column of the picture is walked from front to back
 * and only what rises above everything before it is drawn, so hidden parts cost
 * nothing and a full page takes a few milliseconds.
 */
export function surface(data: SurfaceInput, options: SurfaceOptions = {}): Grid {
  const f = begin(options, 72, 24);
  const { grid, cs, area } = f;
  const fn = typeof data === "function";
  const rows = fn ? 0 : data.length;
  const cols = fn ? 0 : Math.max(0, ...data.map((r) => r.length));
  if (!fn && (rows < 2 || cols < 2)) return grid;
  const raw = fn
    ? data
    : (u: number, v: number) => {
        const x = Math.max(0, Math.min(cols - 1.001, u * (cols - 1)));
        const y = Math.max(0, Math.min(rows - 1.001, v * (rows - 1)));
        const [i, j] = [Math.floor(x), Math.floor(y)];
        const [a, b] = [x - i, y - j];
        const z = (q: number, p: number) => data[q]?.[p] || 0;
        return (
          (z(j, i) * (1 - a) + z(j, i + 1) * a) * (1 - b) +
          (z(j + 1, i) * (1 - a) + z(j + 1, i + 1) * a) * b
        );
      };
  // Read once onto a lattice: a function may be dear, and slopes need neighbours
  const N = 96;
  const z = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) z[j * (N + 1) + i] = raw(i / N, j / N);
  const [lo, hi] =
    options.min !== undefined && options.max !== undefined ? [options.min, options.max] : extent(z);
  const [min, max] = [options.min ?? lo, options.max ?? hi];
  const rise = options.rise ?? 0.42;
  for (let i = 0; i < z.length; i++)
    z[i] = Math.max(0, Math.min(1.4, (z[i]! - min) / (max - min || 1))) * rise;
  const read = (u: number, v: number) => {
    const [x, y] = [Math.max(0, Math.min(N - 1e-4, u * N)), Math.max(0, Math.min(N - 1e-4, v * N))];
    const [i, j] = [x | 0, y | 0];
    const [a, b] = [x - i, y - j];
    const at = j * (N + 1) + i;
    return (
      (z[at]! * (1 - a) + z[at + 1]! * a) * (1 - b) +
      (z[at + N + 1]! * (1 - a) + z[at + N + 2]! * a) * b
    );
  };

  const turn = (options.turn ?? 35) * RAD;
  const tilt = Math.max(5, Math.min(89, options.tilt ?? 32)) * RAD;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const [la, lh] = [(options.light?.[0] ?? -60) * RAD, (options.light?.[1] ?? 38) * RAD];
  // The light stands still on the page, so the slopes are turned to meet it
  const sun = [Math.sin(la) * Math.cos(lh), Math.cos(la) * Math.cos(lh), Math.sin(lh)] as const;
  const dark = options.ink === "dark";
  const mesh = options.style === "mesh";
  const r = new Raster(area.w, area.h);
  // A square turned any way fits in a circle 1.42 across. Sized for the whole
  // turn at once, so it doesn't breathe while it goes round
  const low = 0.7072 * st;
  let high = 0;
  for (let j = 0; j <= N; j += 2)
    for (let i = 0; i <= N; i += 2)
      high = Math.max(high, z[j * (N + 1) + i]! * ct + Math.hypot(i / N - 0.5, j / N - 0.5) * st);
  const scale = Math.min(r.w / 1.4144, r.h / (low + high)) * (options.zoom ?? 1);
  const cy = r.h / 2 + ((high - low) / 2) * scale;
  const step = Math.max(0.5 / (scale * Math.max(0.35, st)), 1 / 260);
  const ink = (lit: number) => (dark ? 1 - lit : lit);
  const depth = mesh || options.marks ? new Float32Array(r.w * r.h).fill(9) : undefined;
  const owner = fn ? undefined : new Int32Array(r.w * r.h).fill(-1);

  // One object, reused: this runs for every sample of every frame
  const at: Hit = { u: 0, v: 0, height: 0, lit: 0, side: false, x: 0, y: 0 };
  const painted = (u: number, v: number, h: number, lit: number, side: boolean, q: number) => {
    if (!options.paint) return lit;
    [at.u, at.v, at.height, at.lit, at.side] = [u, v, h / rise, lit, side];
    at.y = area.y + (q >> 2);
    return options.paint(at);
  };

  for (let px = 0; px < r.w; px++) {
    at.x = area.x + (px >> 1);
    const sx = (px + 0.5 - r.w / 2) / scale;
    let top = r.h;
    let entered = false;
    let lastD = 0;
    for (let d = -0.72; d <= 0.72; d += step) {
      // Turn the page's sideways and depth back into a place on the ground
      const u = 0.5 + sx * cos + d * sin;
      const v = 0.5 + sx * sin - d * cos;
      if (u < 0 || u > 1 || v < 0 || v > 1) {
        if (entered) break;
        continue;
      }
      const h = read(u, v);
      const y = cy - (h * ct + d * st) * scale;
      if (!entered) {
        // The cut side, from the ground up to where the top begins
        entered = true;
        const foot = Math.min(r.h, Math.round(cy - d * st * scale));
        const near = Math.min(u, 1 - u) < Math.min(v, 1 - v);
        const n = near ? (u < 0.5 ? -1 : 1) * cos : (v < 0.5 ? -1 : 1) * sin;
        const lit = Math.max(0.08, 0.3 + 0.34 * n * sun[0]);
        const from = Math.max(0, Math.round(y));
        for (let q = from; q < foot; q++) {
          if (depth) depth[q * r.w + px] = d;
          if (!mesh) r.dot(px, q, -1, Math.max(0.04, ink(painted(u, v, h, lit, true, q))));
        }
        top = Math.min(top, foot, from + 1);
      }
      const yi = Math.max(0, Math.round(y));
      if (yi < top) {
        const e = 1 / N;
        const [zx, zy] = [
          (read(u + e, v) - read(u - e, v)) / (2 * e),
          (read(u, v + e) - read(u, v - e)) / (2 * e),
        ];
        if (depth) for (let q = yi; q < top; q++) depth[q * r.w + px] = d;
        if (!mesh) {
          const long = Math.hypot(zx, zy, 1);
          // Slopes turned the same way as the ground, so the light keeps its side
          const [nx, ny] = [-(zx * cos + zy * sin) / long, -(zx * sin - zy * cos) / long];
          const face = nx * sun[0] - ny * sun[1] + (1 / long) * sun[2];
          const lit = Math.max(0, Math.min(1, 0.1 + 0.95 * face));
          // A ridge standing in front of something further away gets an edge
          const ridge = top < r.h && d - lastD > step * 3;
          for (let q = yi; q < top; q++) {
            const tone = painted(u, v, h, lit, false, q);
            r.dot(px, q, -1, Math.max(0.03, ink(ridge && q === top - 1 ? 0.04 : tone)));
          }
        }
        if (owner) {
          const id = Math.round(v * (rows - 1)) * cols + Math.round(u * (cols - 1));
          for (let q = yi; q < top; q++) owner[q * r.w + px] = id;
        }
        top = yi;
        lastD = d;
      }
      if (top <= 0) break;
    }
  }
  const project = (u: number, v: number): [number, number, number] => {
    const [a, b] = [u - 0.5, v - 0.5];
    const d = a * sin - b * cos;
    return [
      r.w / 2 + (a * cos + b * sin) * scale - 0.5,
      cy - (read(u, v) * ct + d * st) * scale,
      d,
    ];
  };
  if (mesh && depth) wires(r, depth, options.lines ?? (fn ? 12 : 0), rows, cols, project);
  r.ink(
    grid,
    area.x,
    area.y,
    cs,
    (_, tone) => ({ shade: mesh ? 3 : shadeOf(tone), role: mesh ? "mark" : "fill", series: 0 }),
    { thin: mesh, hand: mesh && cs.line === "box" ? "braille" : undefined },
  );
  if (owner && !fn) point(f, data, rows, cols, owner, r.w);
  if (depth && options.marks) {
    const seen = options.marks.flatMap((m) => {
      const at = project(m.u, m.v);
      const [x, y] = [area.x + Math.round(at[0] / 2), area.y + Math.floor(at[1] / 4)];
      return onTop(r, depth, at) && y >= area.y ? [{ ...m, x, y }] : [];
    });
    // Signs come first. A name goes beside its own on whichever side is free, or not at all
    const taken: [y: number, from: number, to: number][] = seen.map((m) => [m.y, m.x, m.x + 1]);
    for (const { x, y, text } of seen) {
      const words = ` ${clean(text)} `;
      const w = widthOf(words);
      const from = [x + 1, x - w].find(
        (a) =>
          a >= 0 &&
          a + w - 1 <= grid.width &&
          !taken.some(([ty, b, c]) => ty === y && a < c && a + w > b),
      );
      if (from === undefined || w < 3) continue;
      grid.text(from, y, words, { shade: 4, role: "label" });
      taken.push([y, from, from + w]);
    }
    for (const { x, y, sign } of seen) grid.set(x, y, sign ?? cs.point, MARK);
  }
  return grid;
}

/** Whether nothing nearer covers a point. A dot of slack, or the ground would hide what lies on it. */
function onTop(r: Raster, depth: Float32Array, [x, y, d]: [number, number, number]) {
  const [px, py] = [Math.round(x), Math.max(0, Math.round(y))];
  let far = -9;
  for (let q = py - 1; q <= py + 1; q++)
    if (q >= 0 && q < r.h && px >= 0 && px < r.w) far = Math.max(far, depth[q * r.w + px]!);
  return d <= far + 0.02;
}

/** Mesh lines, skipping whatever something nearer hides. */
function wires(
  r: Raster,
  depth: Float32Array,
  lines: number,
  rows: number,
  cols: number,
  project: (u: number, v: number) => [number, number, number],
) {
  const steps = 90;
  for (const way of [0, 1]) {
    const n = lines || (way ? rows : cols) - 1;
    for (let k = 0; k <= n; k++) {
      let last: [number, number, number] | undefined;
      for (let s = 0; s <= steps; s++) {
        const p = way ? project(s / steps, k / n) : project(k / n, s / steps);
        const ok = onTop(r, depth, p);
        if (ok && last) r.line(last[0], last[1], p[0], p[1]);
        last = ok ? p : undefined;
      }
    }
  }
}

function point(
  f: Frame,
  data: readonly (readonly number[])[],
  rows: number,
  cols: number,
  owner: Int32Array,
  w: number,
) {
  const { grid, area } = f;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = data[j]![i]!;
      grid.datum({
        label: `${j + 1}, ${i + 1}`,
        value: v,
        text: `row ${j + 1}, column ${i + 1}: ${f.say(v)}`,
      });
    }
  for (let y = 0; y < area.h; y++)
    for (let x = 0; x < area.w; x++) {
      const id = owner[(y * 4 + 2) * w + x * 2]!;
      if (id >= 0) grid.zone(x, area.y + y, 1, 1, id);
    }
  if (grid.data[f.lit]) {
    grid.light(f.lit);
    grid.text(0, area.y, f.fit(grid.data[f.lit]!.text, area.w), LIT);
  }
}
