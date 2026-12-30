import type { Grid } from "../core/grid.ts";

/** The chart in words, for a label or a screen reader: its title, then every value. */
export function describe(grid: Grid, { title = "", most = 60 } = {}): string {
  const texts = grid.data.map((d) => d.text).filter(Boolean);
  const list = texts.slice(0, most).join(". ");
  const rest = texts.length > most ? `. And ${texts.length - most} more` : "";
  return [title, list + rest].filter(Boolean).join(": ");
}
