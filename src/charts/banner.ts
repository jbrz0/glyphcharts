import { figure, figureHeight, measureFigure } from "../core/figures.ts";
import { begin, type Options, TITLE } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { charset } from "../core/charset.ts";
import { clean } from "../core/text.ts";

export type BannerOptions = Options & { align?: "left" | "center" };

/** Large letters, as big as the width allows, on more lines when one won't do. */
export function banner(text: string, options: BannerOptions = {}): Grid {
  const cs = charset(options.charset);
  const width = Math.max(1, Math.floor(options.width ?? 80));
  const words = clean(text).split(" ").filter(Boolean);
  const lay = (scale: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const next = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measureFigure(next, scale, cs) <= width) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    return lines;
  };
  const rows = (scale: number) => lay(scale).length * (figureHeight(scale) + 1) - 1;
  const fits = (scale: number) =>
    lay(scale).every((l) => measureFigure(l, scale, cs) <= width) &&
    rows(scale) <= (options.height ?? Infinity);
  let scale = 1;
  while (scale < 8 && fits(scale + 1) && lay(scale + 1).length <= lay(scale).length) scale++;
  const f = begin(options, 80, Math.max(1, rows(scale)));
  if (!fits(1)) {
    f.grid.text(0, f.area.y, f.fit(clean(text), width), TITLE);
    return f.grid;
  }
  lay(scale).forEach((l, i) => {
    const x = options.align === "center" ? (width - measureFigure(l, scale, cs)) >> 1 : 0;
    figure(f.grid, x, f.area.y + i * (figureHeight(scale) + 1), l, cs, TITLE, scale);
  });
  return f.grid;
}
