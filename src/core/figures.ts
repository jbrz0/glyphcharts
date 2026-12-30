import type { Charset } from "./charset.ts";
import type { Grid, Style } from "./grid.ts";
import { Wire } from "./wire.ts";

/**
 * Big figures. Each is drawn on a grid of square-ish pixels, six high, and two
 * pixels share a cell, so the smallest size stands three rows tall.
 */
const FONT: Record<string, string> = {
  "0": ".##.|#..#|#..#|#..#|#..#|.##.",
  "1": ".#.|##.|.#.|.#.|.#.|###",
  "2": "###.|...#|...#|.##.|#...|####",
  "3": "###.|...#|.##.|...#|...#|###.",
  "4": "#..#|#..#|#..#|####|...#|...#",
  "5": "####|#...|###.|...#|...#|###.",
  "6": ".###|#...|###.|#..#|#..#|.##.",
  "7": "####|...#|..#.|..#.|.#..|.#..",
  "8": ".##.|#..#|.##.|#..#|#..#|.##.",
  "9": ".##.|#..#|#..#|.###|...#|###.",
  ".": ".|.|.|.|.|#",
  ",": "..|..|..|..|.#|#.",
  ":": ".|.|#|.|#|.",
  "-": "...|...|...|###|...|...",
  "+": "...|...|.#.|###|.#.|...",
  "%": "#..#|...#|..#.|.#..|#...|#..#",
  "/": "...#|...#|..#.|.#..|#...|#...",
  $: ".#.|###|#..|.##|###|.#.",
  "°": "##|##|..|..|..|..",
  " ": "..|..|..|..|..|..",
  A: ".##.|#..#|#..#|####|#..#|#..#",
  B: "###.|#..#|###.|#..#|#..#|###.",
  C: ".###|#...|#...|#...|#...|.###",
  D: "###.|#..#|#..#|#..#|#..#|###.",
  E: "####|#...|###.|#...|#...|####",
  F: "####|#...|###.|#...|#...|#...",
  G: ".###|#...|#...|#.##|#..#|.###",
  H: "#..#|#..#|####|#..#|#..#|#..#",
  I: "###|.#.|.#.|.#.|.#.|###",
  J: "..##|...#|...#|...#|#..#|.##.",
  K: "#..#|#.#.|##..|#.#.|#..#|#..#",
  L: "#...|#...|#...|#...|#...|####",
  M: "#...#|##.##|#.#.#|#...#|#...#|#...#",
  N: "#..#|##.#|#.##|#..#|#..#|#..#",
  O: ".##.|#..#|#..#|#..#|#..#|.##.",
  P: "###.|#..#|#..#|###.|#...|#...",
  Q: ".##.|#..#|#..#|#..#|#.#.|.#.#",
  R: "###.|#..#|#..#|###.|#.#.|#..#",
  S: ".###|#...|.##.|...#|...#|###.",
  T: "#####|..#..|..#..|..#..|..#..|..#..",
  U: "#..#|#..#|#..#|#..#|#..#|.##.",
  V: "#...#|#...#|.#.#.|.#.#.|..#..|..#..",
  W: "#...#|#...#|#...#|#.#.#|##.##|#...#",
  X: "#..#|#..#|.##.|.##.|#..#|#..#",
  Y: "#...#|#...#|.#.#.|..#..|..#..|..#..",
  Z: "####|...#|..#.|.#..|#...|####",
  "'": "#|#|.|.|.|.",
};
const glyph = (char: string) => (FONT[char] ?? FONT[char.toUpperCase()] ?? FONT[" "]!).split("|");

/** Which of the seven strokes each figure has: top, upper left, upper right, middle, lower left, lower right, bottom. */
const STROKES: Record<string, string> = {
  "0": "1110111",
  "1": "0010010",
  "2": "1011101",
  "3": "1011011",
  "4": "0111010",
  "5": "1101011",
  "6": "1101111",
  "7": "1010010",
  "8": "1111111",
  "9": "1111011",
  "-": "0001000",
};

const PAIRS: Record<string, readonly [string, string, string]> = {
  // Both pixels, the upper one, the lower one
  block: ["█", "▀", "▄"],
  braille: ["⣿", "⠛", "⣤"],
  ascii: ["#", '"', "_"],
};

export const figureHeight = (scale = 1) => 3 * scale;

/** How wide a figure will be. */
export function measureFigure(text: string, scale = 1, cs?: Charset) {
  if (cs?.ascii && scale === 1 && strokes(text))
    return [...text].reduce((w, c) => w + (STROKES[c] && c !== "1" ? 3 : 1) + 1, -1);
  if (cs?.name === "box" && strokes(text))
    return [...text].reduce((w, c) => w + (STROKES[c] && c !== "1" ? 3 * scale : 1) + 1, -1);
  return Math.max(
    0,
    [...text].reduce((w, c) => w + (glyph(c)[0]!.length + 1) * scale, -scale),
  );
}
const strokes = (text: string) => [...text].every((c) => STROKES[c] || c === "." || c === ",");

/** Writes big text with its top left corner at a cell. */
export function figure(
  grid: Grid,
  x: number,
  y: number,
  text: string,
  cs: Charset,
  style: Style,
  scale = 1,
): number {
  if (cs.name === "box" && strokes(text)) {
    let at = x;
    for (const c of text) {
      const on = STROKES[c];
      if (!on) {
        grid.set(at, y + 2 * scale, "▪", style);
        at += 2;
        continue;
      }
      // A one is only its stem, so it doesn't stand in a gap of its own
      const [w, m, h] = [c === "1" ? 0 : 3 * scale - 1, scale, scale * 2];
      const wire = new Wire(w + 1, h + 1);
      if (on[0] === "1") wire.h(0, w, 0, 2);
      if (on[1] === "1") wire.v(0, 0, m, 2);
      if (on[2] === "1") wire.v(w, 0, m, 2);
      if (on[3] === "1") wire.h(0, w, m, 2);
      if (on[4] === "1") wire.v(0, m, h, 2);
      if (on[5] === "1") wire.v(w, m, h, 2);
      if (on[6] === "1") wire.h(0, w, h, 2);
      wire.ink(grid, at, y, cs, style);
      at += w + 2;
    }
    return at - 1 - x;
  }
  if (cs.ascii && scale === 1 && strokes(text)) {
    let at = x;
    for (const c of text) {
      const on = STROKES[c];
      const put = (dx: number, dy: number, k: number, char: string) =>
        on![k] === "1" && grid.set(at + dx, y + dy, char, style);
      if (c === "1") for (const j of [1, 2]) grid.set(at, y + j, "|", style);
      else if (on) {
        put(1, 0, 0, "_");
        put(0, 1, 1, "|");
        put(2, 1, 2, "|");
        put(1, 1, 3, "_");
        put(0, 2, 4, "|");
        put(2, 2, 5, "|");
        put(1, 2, 6, "_");
      } else grid.set(at, y + 2, c, style);
      at += (on && c !== "1" ? 3 : 1) + 1;
    }
    return at - 1 - x;
  }
  const [both, upper, lower] =
    PAIRS[cs.ascii ? "ascii" : cs.name === "braille" ? "braille" : "block"]!;
  let at = x;
  for (const c of text) {
    const rows = glyph(c);
    const w = rows[0]!.length;
    const on = (px: number, py: number) =>
      rows[Math.floor(py / scale)]?.[Math.floor(px / scale)] === "#";
    for (let j = 0; j < 3 * scale; j++)
      for (let i = 0; i < w * scale; i++) {
        const [a, b] = [on(i, j * 2), on(i, j * 2 + 1)];
        if (a || b) grid.set(at + i, y + j, a && b ? both : a ? upper : lower, style);
      }
    at += (w + 1) * scale;
  }
  return at - scale - x;
}
