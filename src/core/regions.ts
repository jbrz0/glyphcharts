import { type Area, type Frame } from "./frame.ts";
import type { Style } from "./grid.ts";
import { Raster } from "./raster.ts";
import { matchShape } from "./shapes.ts";

/** Textures at dot scale. Neighbours never look alike, and the first is solid. */
export const DOTS: readonly ((x: number, y: number) => boolean)[] = [
  () => true,
  (x, y) => y % 2 === 1 && x % 2 === ((y - 1) >> 1) % 2,
  (x) => x % 2 === 0,
  (x, y) => (x + y) % 4 === 0,
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 4 === 1,
];
/** The same six for the hands that fill whole cells. */
export const FILLS = {
  block: ["█", "▒", "▓", "░", "▚", "▌"],
  box: ["│", "─", "╱", "┼", "╲", "┊"],
  ascii: ["#", ":", "+", "/", "=", "."],
};

export type Region = { texture: number; style: Style };

/** What stands for a texture in a legend. */
export const swatch = (f: Frame, texture: number) =>
  f.cs.line === "braille"
    ? ["⣿", "⠪", "⡇", "⢌", "⢕", "⠒"][texture % 6]!
    : FILLS[f.cs.line][texture % 6]!;

const LOW: Record<string, string> = { "▀": "▔" };

/**
 * Fills shapes of any outline. `at` says which region a dot belongs to, or -1
 * for none. Braille keeps the outline to the dot; the others fill whole cells
 * and choose a character that follows the edge where a cell is only partly in.
 */
export function fillRegions(
  f: Frame,
  box: Area,
  at: (x: number, y: number) => number,
  regions: readonly Region[],
) {
  const { grid, cs } = f;
  const [w, h] = [box.w * 2, box.h * 4];
  const map = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) map[y * w + x] = at(x, y);
  const look = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? -1 : map[y * w + x]!;
  const count = new Uint8Array(regions.length);
  const own = (c: number, j: number) => {
    count.fill(0);
    let best = -1;
    for (let k = 0; k < 8; k++) {
      const o = map[(j * 4 + (k >> 1)) * w + c * 2 + (k & 1)]!;
      if (o >= 0 && (++count[o]! > (best < 0 ? 0 : count[best]!) || best < 0)) best = o;
    }
    return best;
  };

  if (cs.line === "braille") {
    const r = new Raster(box.w, box.h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = map[y * w + x]!;
        if (o < 0) continue;
        const rim =
          look(x - 1, y) !== o ||
          look(x + 1, y) !== o ||
          look(x, y - 1) !== o ||
          look(x, y + 1) !== o;
        if (rim || DOTS[regions[o]!.texture % 6]!(x, y)) r.dot(x, y, o);
      }
    r.ink(grid, box.x, box.y, cs, (o) => regions[Math.max(0, o)]!.style, { thin: true });
  }
  const chars = FILLS[cs.line === "braille" ? "block" : cs.line];
  const mask = new Float32Array(8);
  for (let j = 0; j < box.h; j++)
    for (let c = 0; c < box.w; c++) {
      const o = own(c, j);
      if (o < 0) continue;
      const { style, texture } = regions[o]!;
      if (style.datum !== undefined) grid.zone(box.x + c, box.y + j, 1, 1, style.datum);
      if (cs.line === "braille") continue;
      let char = chars[texture % 6]!;
      if (count[o]! < 7) {
        for (let k = 0; k < 8; k++)
          mask[k] = map[(j * 4 + (k >> 1)) * w + c * 2 + (k & 1)] === o ? 1 : 0;
        const pair = (k: number) => mask[k]! + mask[k + 2]! >= 1;
        if (cs.ascii) char = count[o]! < 2 ? " " : EDGE(mask, char);
        else if (cs.line === "block") {
          const quad =
            (pair(0) ? 1 : 0) | (pair(1) ? 2 : 0) | (pair(4) ? 4 : 0) | (pair(5) ? 8 : 0);
          char = texture % 6 === 0 ? " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█"[quad]! : count[o]! >= 4 ? char : " ";
        } else if (count[o]! < 4) char = " ";
      }
      if (char !== " ") grid.set(box.x + c, box.y + j, LOW[char] && cs.ascii ? "'" : char, style);
    }
}

/** A partly filled cell in keyboard characters: its shape if it is an edge, the fill if it nearly isn't. */
function EDGE(mask: Float32Array, fill: string) {
  const top = mask[0]! + mask[1]! + mask[2]! + mask[3]!;
  const low = mask[4]! + mask[5]! + mask[6]! + mask[7]!;
  const left = mask[0]! + mask[2]! + mask[4]! + mask[6]!;
  const all = top + low;
  if (all >= 6 && fill !== "#") return fill;
  if (left === 0 || left === 4)
    return all === 4 ? "|" : low > top ? (left ? "." : ",") : left ? "'" : "`";
  if (top === 0) return low >= 4 ? "_" : ".";
  if (low === 0) return '"';
  const corner = [
    mask[0]! + mask[2]!,
    mask[1]! + mask[3]!,
    mask[4]! + mask[6]!,
    mask[5]! + mask[7]!,
  ];
  const least = corner.indexOf(Math.min(...corner));
  // The empty corner says which way the edge leans
  if (all <= 6) return least === 0 || least === 3 ? "/" : "\\";
  return matchShape(mask);
}
