import type { Charset, Hand } from "./charset.ts";
import type { Grid, Shade, Style } from "./grid.ts";
import { lineChar, matchShape } from "./shapes.ts";

/** Dot order inside a braille character, as (row * 2 + column) to bit. */
const BRAILLE_BIT = [0, 3, 1, 4, 2, 5, 6, 7];
const BRAILLE = 0x2800;
const QUADS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export type Inked = Style | ((owner: number, tone: number) => Style);

/**
 * A small picture, two samples across and four down for every cell, which is
 * exactly a braille character. Lines and shapes are drawn here at that finer
 * scale and then turned into whichever characters the charset has.
 */
export class Raster {
  readonly cols: number;
  readonly rows: number;
  readonly w: number;
  readonly h: number;
  readonly tone: Float32Array;
  readonly owner: Int16Array;

  constructor(cols: number, rows: number) {
    this.cols = Math.max(1, Math.floor(cols));
    this.rows = Math.max(1, Math.floor(rows));
    this.w = this.cols * 2;
    this.h = this.rows * 4;
    this.tone = new Float32Array(this.w * this.h);
    this.owner = new Int16Array(this.w * this.h).fill(-1);
  }

  clear() {
    this.tone.fill(0);
    this.owner.fill(-1);
    return this;
  }

  dot(x: number, y: number, owner = -1, tone = 1) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (tone < this.tone[i]!) return;
    this.tone[i] = tone;
    this.owner[i] = owner;
  }

  /** One dot wide. `dash` is [on, off] in dots; returns where the pattern got to. */
  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    owner = -1,
    dash?: readonly [number, number],
    phase = 0,
  ) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) - 1e-6));
    if (!Number.isFinite(steps) || steps > 1e5) return phase;
    for (let i = 0; i <= steps; i++) {
      if (dash && phase % (dash[0] + dash[1]) >= dash[0]) {
        if (i < steps) phase++;
        continue;
      }
      this.dot(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, owner);
      if (i < steps) phase++;
    }
    return phase;
  }

  path(
    points: readonly (readonly [number, number])[],
    owner = -1,
    dash?: readonly [number, number],
    close = false,
  ) {
    let phase = 0;
    const n = points.length;
    for (let i = 1; i < n + (close ? 1 : 0); i++) {
      const a = points[i - 1]!;
      const b = points[i % n]!;
      phase = this.line(a[0], a[1], b[0], b[1], owner, dash, phase);
    }
  }

  circle(cx: number, cy: number, r: number, owner = -1, dash?: readonly [number, number]) {
    const n = Math.max(12, Math.ceil(r * 5));
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.path(pts, owner, dash, true);
  }

  /** Asks for every sample. Return 0 to leave one empty. */
  paint(
    sample: (x: number, y: number) => number,
    owner: number | ((x: number, y: number) => number) = -1,
  ) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const t = sample(x, y);
        if (t <= 0) continue;
        const i = y * this.w + x;
        this.tone[i] = t;
        this.owner[i] = typeof owner === "number" ? owner : owner(x, y);
      }
  }

  /**
   * Turns the picture into characters. `thin` says it holds lines rather than
   * areas, which each hand draws differently.
   */
  ink(
    grid: Grid,
    gx: number,
    gy: number,
    cs: Charset,
    style: Inked,
    { thin = false, hand = thin ? cs.line : cs.solid }: { thin?: boolean; hand?: Hand } = {},
  ) {
    const { tone, owner, w } = this;
    const eight = new Float32Array(8);
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        let sum = 0;
        let most = 0;
        let own = -1;
        const at = j * 4 * w + i * 2;
        for (let k = 0; k < 8; k++) {
          const p = at + (k >> 1) * w + (k & 1);
          const t = tone[p]!;
          eight[k] = t;
          sum += t;
          if (t > most) {
            most = t;
            own = owner[p]!;
          }
        }
        if (sum <= 0) continue;
        const x = gx + i;
        const y = gy + j;
        const char = thin
          ? thinChar(eight, hand, grid.at(x, y))
          : solidChar(eight, hand, cs, i, j, sum / 8);
        if (char === " ") continue;
        grid.set(x, y, char, typeof style === "function" ? style(own, sum / 8) : style);
      }
  }
}

function thinChar(eight: Float32Array, hand: Hand, under: string): string {
  let mask = 0;
  for (let k = 0; k < 8; k++) if (eight[k]! > 0) mask |= 1 << k;
  if (hand === "braille") {
    let bits = 0;
    for (let k = 0; k < 8; k++) if ((mask >> k) & 1) bits |= 1 << BRAILLE_BIT[k]!;
    const cp = under.codePointAt(0)!;
    // Two lines in one cell share it
    if (cp > BRAILLE && cp < BRAILLE + 256) bits |= cp - BRAILLE;
    return String.fromCharCode(BRAILLE + bits);
  }
  if (hand === "block") {
    let q = 0;
    for (let k = 0; k < 8; k++) if ((mask >> k) & 1) q |= 1 << ((k >> 2) * 2 + (k & 1));
    return QUADS[q]!;
  }
  const char = lineChar(mask);
  return hand === "ascii" ? char : (BOX_LINE[char] ?? char);
}

const BOX_LINE: Record<string, string> = {
  '"': "─",
  "'": "╵",
  "`": "╵",
  "-": "─",
  _: "─",
  ".": "╷",
  ",": "╷",
  "/": "╱",
  "\\": "╲",
  "|": "│",
  "+": "┼",
  "=": "═",
  "*": "┼",
  "%": "╬",
  "#": "╬",
};

function solidChar(
  eight: Float32Array,
  hand: Hand,
  cs: Charset,
  i: number,
  j: number,
  mean: number,
): string {
  if (hand === "ascii") return matchShape(eight);
  if (hand === "braille") {
    let bits = 0;
    for (let k = 0; k < 8; k++) {
      const x = i * 2 + (k & 1);
      const y = j * 4 + (k >> 1);
      if (eight[k]! > BAYER[(y & 3) * 4 + (x & 3)]!) bits |= 1 << BRAILLE_BIT[k]!;
    }
    return bits ? String.fromCharCode(BRAILLE + bits) : " ";
  }
  if (hand === "block") {
    const q = [0, 0, 0, 0];
    for (let k = 0; k < 8; k++) q[(k >> 2) * 2 + (k & 1)]! += eight[k]! / 2;
    const top = Math.max(...q);
    const low = Math.min(...q);
    if (low > top * 0.35) return cs.ramp[Math.min(4, Math.max(1, Math.round(mean * 4)))]!;
    let mask = 0;
    for (let k = 0; k < 4; k++) if (q[k]! > top * 0.5 && q[k]! > 0.16) mask |= 1 << k;
    if (!mask) return " ";
    // Half a cell of a light tone can't be drawn, so light edges round to a whole cell
    if (top < 0.8) return mean > top * 0.45 ? cs.ramp[Math.max(1, Math.round(top * 4))]! : " ";
    return QUADS[mask]!;
  }
  const last = cs.ramp.length - 1;
  return cs.ramp[Math.min(last, Math.round(mean * last))]!;
}

/** Ink strength from brightness, for pictures. */
export const shadeOf = (tone: number): Shade =>
  tone < 0.16 ? 0 : tone < 0.36 ? 1 : tone < 0.58 ? 2 : tone < 0.8 ? 3 : 4;
