import { BOX_TABLE } from "./box-table.ts";
import type { Charset } from "./charset.ts";
import type { Grid, Style } from "./grid.ts";

export type Weight = 1 | 2 | 3;
const UP = 0;
const RIGHT = 1;
const DOWN = 2;
const LEFT = 3;

let table: Map<number, string> | undefined;
const keyOf = (u: number, r: number, d: number, l: number) => u * 64 + r * 16 + d * 4 + l;
const lookup = (key: number) => {
  if (!table) {
    table = new Map();
    for (const row of BOX_TABLE.matchAll(/(\D)(\d)(\d)(\d)(\d)/g))
      table.set(keyOf(+row[2]!, +row[3]!, +row[4]!, +row[5]!), row[1]!);
  }
  return table.get(key);
};

const ROUND: Record<string, string> = { "┌": "╭", "┐": "╮", "└": "╰", "┘": "╯" };

/**
 * Lines that know about each other. Draw any number of them, then ink once:
 * wherever two meet, the right corner, tee or cross comes out.
 */
export class Wire {
  private readonly arms: Uint8Array;
  private readonly styles: (Style | undefined)[];
  readonly width: number;
  readonly height: number;

  constructor(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.arms = new Uint8Array(this.width * this.height * 4);
    this.styles = new Array(this.width * this.height);
  }

  private arm(x: number, y: number, side: number, weight: number, style?: Style) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x;
    this.arms[i * 4 + side] = Math.max(this.arms[i * 4 + side]!, weight);
    if (style) this.styles[i] = style;
  }

  h(x0: number, x1: number, y: number, weight: Weight = 1, style?: Style) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    for (let x = x0; x <= x1; x++) {
      if (x > x0) this.arm(x, y, LEFT, weight, style);
      if (x < x1) this.arm(x, y, RIGHT, weight, style);
    }
    return this;
  }

  v(x: number, y0: number, y1: number, weight: Weight = 1, style?: Style) {
    if (y1 < y0) [y0, y1] = [y1, y0];
    for (let y = y0; y <= y1; y++) {
      if (y > y0) this.arm(x, y, UP, weight, style);
      if (y < y1) this.arm(x, y, DOWN, weight, style);
    }
    return this;
  }

  rect(x: number, y: number, w: number, h: number, weight: Weight = 1, style?: Style) {
    if (w < 2 || h < 2) return this;
    this.h(x, x + w - 1, y, weight, style);
    this.h(x, x + w - 1, y + h - 1, weight, style);
    this.v(x, y, y + h - 1, weight, style);
    this.v(x + w - 1, y, y + h - 1, weight, style);
    return this;
  }

  /** Straight runs through a list of corners. */
  path(points: readonly (readonly [number, number])[], weight: Weight = 1, style?: Style) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      if (ay === by) this.h(ax, bx, ay, weight, style);
      else this.v(ax, ay, by, weight, style);
    }
    return this;
  }

  ink(grid: Grid, x: number, y: number, cs: Charset, style: Style, round = true) {
    for (let j = 0; j < this.height; j++)
      for (let i = 0; i < this.width; i++) {
        const at = (j * this.width + i) * 4;
        const [u, r, d, l] = [
          this.arms[at]!,
          this.arms[at + 1]!,
          this.arms[at + 2]!,
          this.arms[at + 3]!,
        ];
        if (!(u | r | d | l)) continue;
        grid.set(x + i, y + j, cs.ascii ? asciiJoin(u, r, d, l) : boxJoin(u, r, d, l, round), {
          ...style,
          ...this.styles[j * this.width + i],
        });
      }
  }
}

function boxJoin(u: number, r: number, d: number, l: number, round: boolean) {
  const char =
    lookup(keyOf(u, r, d, l)) ??
    // Doubles only exist beside singles, so a heavy next to one drops to it
    lookup(keyOf(...([u, r, d, l].map((w) => (w ? 1 : 0)) as [number, number, number, number]))) ??
    " ";
  return round ? (ROUND[char] ?? char) : char;
}

function asciiJoin(u: number, r: number, d: number, l: number) {
  const across = r || l;
  const along = u || d;
  if (across && !along) return Math.max(r, l) > 1 ? "=" : "-";
  if (along && !across) return "|";
  // Two sided corners read as rounded: a dot on top, a tick below
  if (u && !d && !(r && l)) return "'";
  if (d && !u && !(r && l)) return ".";
  return "+";
}
