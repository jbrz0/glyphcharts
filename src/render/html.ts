import { type Grid, ROLES } from "../core/grid.ts";

export type HtmlOptions = {
  /** Wrap in a `<pre class="glyphchart">`. */
  pre?: boolean;
  /** Read out for people who can't see the drawing. */
  label?: string;
};

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Markup with one `<span>` per run of the same style. Classes are `g0` to `g4`
 * for the shade, `r-label` and so on for the role, `s1` up for the series.
 */
export function toHtml(grid: Grid, { pre = true, label }: HtmlOptions = {}): string {
  const rows: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let row = "";
    let run = "";
    let last = "";
    const flush = () => {
      if (run) row += last ? `<span class="${last}">${escape(run)}</span>` : escape(run);
      run = "";
    };
    for (let x = 0; x < grid.width; x++) {
      const i = y * grid.width + x;
      const char = grid.chars[i]!;
      const s = grid.series[i]!;
      const name =
        char === " " ? "" : `g${grid.shades[i]} r-${ROLES[grid.roles[i]!]}${s ? ` s${s}` : ""}`;
      if (name !== last && char !== "") {
        flush();
        last = name;
      }
      run += char;
    }
    flush();
    rows.push(row);
  }
  const body = rows.join("\n");
  if (!pre) return body;
  return label
    ? `<pre class="glyphchart" role="img" aria-label="${escape(label)}">${body}</pre>`
    : `<pre class="glyphchart">${body}</pre>`;
}
