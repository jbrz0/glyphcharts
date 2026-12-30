import type { Grid } from "../core/grid.ts";

/** Plain text, one line per row. Trailing spaces go unless you ask to keep the block square. */
export function toString(grid: Grid, { trim = true } = {}): string {
  const rows = Array.from({ length: grid.height }, (_, y) => grid.row(y));
  return (trim ? rows.map((r) => r.replace(/ +$/, "")) : rows).join("\n");
}
