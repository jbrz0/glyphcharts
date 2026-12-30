import { SHAPE_TABLE } from "./shape-table.ts";

/**
 * Picks the character that looks most like a piece of a picture. Every
 * character has a shape: how much ink falls in each eighth of its cell. A
 * brightness ramp only knows how dark a character is, so its edges come out as
 * stairs. Comparing shapes keeps the edges.
 */

/** Left out: letters and signs that read as words or noise when they fill an area. */
const DRAWING = " .,'`:;-_~\"^!|/\\()<>+=*?xvcoLTJYVXZUO0Q8&%$#@";

const RAMP = " .:-=+*#%@";

type Shape = { char: string; ink: Float32Array };

export const shapeOf = (char: string): Float32Array => {
  const at = (char.charCodeAt(0) - 32) * 8;
  const ink = new Float32Array(8);
  for (let i = 0; i < 8; i++) ink[i] = Math.max(0, (SHAPE_TABLE.charCodeAt(at + i) - 48) / 42) || 0;
  return ink;
};

let shapes: Shape[] | undefined;
const seen = new Map<number, string>();
const levels = new Float32Array(8);

/**
 * The best character for eight samples from 0 (empty) to 1 (solid), two across
 * by four down. Answers are remembered at seven steps per sample, so a moving
 * picture costs one lookup a cell.
 */
export function matchShape(samples: ArrayLike<number>, from = 0): string {
  let key = 0;
  for (let i = 0; i < 8; i++) {
    const v = samples[from + i]!;
    const step = v <= 0 ? 0 : v >= 1 ? 7 : Math.round(v * 7);
    levels[i] = step / 7;
    key = key * 8 + step;
  }
  if (key === 0) return " ";
  const known = seen.get(key);
  if (known) return known;
  // Even ground gets the old ramp, which reads as a tone. Shapes are for where something changes
  let [low, high, sum] = [1, 0, 0];
  for (let i = 0; i < 8; i++) {
    low = Math.min(low, levels[i]!);
    high = Math.max(high, levels[i]!);
    sum += levels[i]!;
  }
  if (high - low <= 0.3) {
    const char =
      RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round((sum / 8) * (RAMP.length - 1))))]!;
    seen.set(key, char);
    return char;
  }
  shapes ??= [...DRAWING].map((char) => ({ char, ink: shapeOf(char) }));
  let best = " ";
  let least = Infinity;
  for (const { char, ink } of shapes) {
    let miss = 0;
    let have = 0;
    let want = 0;
    for (let i = 0; i < 8; i++) {
      // Rows 0 and 3 are the space between lines: hardly any character reaches
      // them, so they count for less
      const weight = i < 2 || i > 5 ? 0.45 : 1;
      const d = levels[i]! * 0.86 - ink[i]!;
      miss += weight * d * d;
      have += ink[i]!;
      want += levels[i]! * 0.72;
    }
    // Shape first, then overall darkness
    miss += 0.09 * (have - want) ** 2;
    if (miss < least) {
      least = miss;
      best = char;
    }
  }
  if (seen.size > 60000) seen.clear();
  seen.set(key, best);
  return best;
}

/**
 * The character for a thin line crossing a cell, from its 2 x 4 dots (bit = row
 * * 2 + column). Written by rule, not by matching: a line has a direction, and
 * getting that right matters more than getting the ink right.
 */
export function lineChar(mask: number): string {
  return (LINES ??= Array.from({ length: 256 }, (_, m) => ruleFor(m)))[mask]!;
}
let LINES: string[] | undefined;

function ruleFor(mask: number): string {
  let count = 0;
  const n = [0, 0];
  const sum = [0, 0];
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 2; col++)
      if ((mask >> (row * 2 + col)) & 1) {
        n[col]!++;
        sum[col]! += row;
        count++;
      }
  if (!count) return " ";
  if (count >= 7) return "#";
  if (!n[0] || !n[1]) {
    const mid = (sum[0]! + sum[1]!) / count;
    if (count >= 3) return "|";
    if (count === 2) return mid < 1 ? "'" : mid > 2 ? "," : "|";
    return mid <= 1 ? (n[0] ? "`" : "'") : ".";
  }
  const left = sum[0]! / n[0]!;
  const right = sum[1]! / n[1]!;
  const mid = (left + right) / 2;
  const slope = right - left;
  if (count >= 6) return "%";
  if (count === 5 && Math.abs(slope) < 1) return "*";
  if (slope <= -1.4) return "/";
  if (slope >= 1.4) return "\\";
  if (count === 4 && Math.abs(slope) < 0.6 && n[0] === 2)
    return mid < 1 ? '"' : mid > 2 ? "=" : "+";
  if (mid <= 0.25) return '"';
  if (mid <= 0.75) return "'";
  if (mid <= 2.25) return "-";
  if (mid < 2.75) return ".";
  return "_";
}
