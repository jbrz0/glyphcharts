import { type Grid, ROLES } from "../core/grid.ts";
import { type Theme, themes, type ThemeName } from "./themes.ts";

export type AnsiOptions = {
  /** "mono" uses only dim, normal and bold, so it follows the reader's own colors. */
  theme?: ThemeName | Theme;
  /** 16, 256 or full color. Themes are written in full color and stepped down. */
  depth?: 16 | 256 | 24;
  trim?: boolean;
};

const RESET = "\u001b[0m";

/** Text with color codes for a terminal. Every line ends clean, so it can be cut or piped by line. */
export function toAnsi(
  grid: Grid,
  { theme = "mono", depth = 24, trim = true }: AnsiOptions = {},
): string {
  const t = typeof theme === "string" ? (themes[theme] ?? themes.mono) : theme;
  const lines: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let line = "";
    let last = "";
    let end = grid.width;
    if (trim) while (end > 0 && grid.at(end - 1, y) === " ") end--;
    for (let x = 0; x < end; x++) {
      const i = y * grid.width + x;
      const char = grid.chars[i]!;
      if (char === " " || char === "") {
        line += char;
        continue;
      }
      const code = codeFor(t, ROLES[grid.roles[i]!]!, grid.shades[i]!, grid.series[i]!, depth);
      if (code !== last) {
        line += (last ? RESET : "") + code;
        last = code;
      }
      line += char;
    }
    lines.push(line + (last ? RESET : ""));
  }
  return lines.join("\n");
}

function codeFor(t: Theme, role: string, shade: number, series: number, depth: 16 | 256 | 24) {
  if (role === "highlight") return t.accent ? paint(t.accent, depth, true) : "\u001b[1;7m";
  if (t.series && series > 0 && (role === "mark" || role === "fill" || role === "value"))
    return paint(t.series[(series - 1) % t.series.length]!, depth, role === "mark" && shade === 4);
  if (role === "title") return t.title ? paint(t.title, depth, true) : "\u001b[1m";
  if (t.ink) return paint(t.ink[shade]!, depth, false);
  return shade <= 1 ? "\u001b[2m" : shade === 4 ? "\u001b[1m" : "";
}

function paint(hex: string, depth: 16 | 256 | 24, bold: boolean) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255] as const;
  const lead = bold ? "\u001b[1;" : "\u001b[";
  if (depth === 24) return `${lead}38;2;${r};${g};${b}m`;
  if (depth === 256) {
    const grey = Math.max(r, g, b) - Math.min(r, g, b) < 12;
    if (grey)
      return `${lead}38;5;${r < 8 ? 16 : r > 247 ? 231 : 232 + Math.round((r - 8) / 10.3)}m`;
    const q = (v: number) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.round((v - 55) / 40)));
    return `${lead}38;5;${16 + 36 * q(r) + 6 * q(g) + q(b)}m`;
  }
  const top = Math.max(r, g, b);
  const on = (v: number) => (v > top * 0.6 ? 1 : 0);
  return `${lead}${(top > 170 ? 90 : 30) + (on(r) | (on(g) << 1) | (on(b) << 2))}m`;
}
