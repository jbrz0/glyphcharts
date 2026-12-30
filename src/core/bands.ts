import type { Area, Frame } from "./frame.ts";
import type { Style } from "./grid.ts";
import { Raster } from "./raster.ts";
import { DOTS, FILLS } from "./regions.ts";
import { draw } from "../charts/line.ts";

export type Band = {
  /** Heights in dots, one per dot column, counted down from the top of the box. */
  upper: ArrayLike<number>;
  lower: ArrayLike<number>;
  style: Style;
  texture: number;
  /** The datum at a cell column. */
  datum?: (column: number) => number;
};

/**
 * Fills the space between two curves. Braille follows both edges to the dot and
 * leaves a thin gap between neighbours; the others fill whole cells, and ascii
 * draws the edges on top the way you would type them.
 */
export function fillBands(f: Frame, box: Area, bands: readonly Band[]) {
  const { grid, cs } = f;
  if (cs.line === "braille") {
    const r = new Raster(box.w, box.h);
    bands.forEach((b, k) => {
      const texture = DOTS[b.texture % DOTS.length]!;
      for (let x = 0; x < r.w; x++) {
        const from = Math.max(0, Math.ceil(b.upper[x]! - 0.01));
        const to = Math.min(r.h - 1, Math.ceil(b.lower[x]! - 1.01) - (k ? 1 : 0));
        for (let y = from; y <= to; y++) {
          // The rim is always inked, so light textures keep their outline
          const rim =
            y === from ||
            y === to ||
            (x > 0 && y < b.upper[x - 1]!) ||
            (x < r.w - 1 && y < b.upper[x + 1]!);
          if (rim || texture(x, y)) r.dot(x, y, k);
        }
      }
    });
    r.ink(grid, box.x, box.y, cs, (k) => bands[Math.max(0, k)]!.style, { thin: true });
    for (let c = 0; c < box.w; c++) for (let j = 0; j < box.h; j++) claim(f, box, bands, c, j);
    return;
  }
  const chars = FILLS[cs.line];
  for (let c = 0; c < box.w; c++)
    for (let j = 0; j < box.h; j++) {
      const b = claim(f, box, bands, c, j);
      if (b) grid.set(box.x + c, box.y + j, chars[b.texture % chars.length]!, b.style);
    }
  if (!cs.ascii) return;
  for (const b of bands) {
    draw(
      f,
      box,
      Float64Array.from(b.lower, (v, i) => (v - b.upper[i]! < 1 ? NaN : v - 1)),
      { ...b.style, role: "mark" },
    );
    draw(
      f,
      box,
      Float64Array.from(b.upper, (v, i) => (b.lower[i]! - v < 1 ? NaN : v)),
      { ...b.style, role: "mark" },
    );
  }
}

/** Finds the band in the middle of a cell and gives the cell to its datum. */
function claim(f: Frame, box: Area, bands: readonly Band[], c: number, j: number) {
  const y = j * 4 + 2;
  for (const b of bands) {
    if (y < b.upper[c * 2]! || y >= b.lower[c * 2]!) continue;
    if (b.datum) f.grid.zone(box.x + c, box.y + j, 1, 1, b.datum(c));
    return b;
  }
  return undefined;
}
