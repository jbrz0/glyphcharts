import { charset, type CharsetName } from "../core/charset.ts";
import { extent } from "../core/scale.ts";

export type SparkOptions = { width?: number; charset?: CharsetName; min?: number; max?: number };

/** A chart one line tall, as a plain string, to put in a sentence or a log line. */
export function spark(
  values: readonly number[],
  { width, charset: name, min, max }: SparkOptions = {},
): string {
  const cs = charset(name);
  const [lo, hi] = extent(values);
  const [from, to] = [min ?? lo, max ?? hi];
  const n = values.length;
  const w = Math.max(0, Math.min(n, Math.floor(width ?? n)));
  // Eight steps drawn, the empty one kept for missing values
  const steps = cs.ascii
    ? [..."_.-:=+*#"]
    : cs.name === "box"
      ? [..."⎽⎽⎼⎼─⎻⎻⎺"]
      : cs.name === "braille"
        ? [..."⣀⣀⣠⣤⣴⣶⣾⣿"]
        : [..."▁▂▃▄▅▆▇█"];
  let out = "";
  for (let i = 0; i < w; i++) {
    const part = values
      .slice(
        Math.floor((i * n) / w),
        Math.max(Math.floor((i * n) / w) + 1, Math.floor(((i + 1) * n) / w)),
      )
      .filter(Number.isFinite);
    if (!part.length) {
      out += " ";
      continue;
    }
    const v = part.reduce((a, b) => a + b, 0) / part.length;
    out +=
      steps[to > from ? Math.max(0, Math.min(7, Math.round(((v - from) / (to - from)) * 7))) : 3];
  }
  return out;
}
