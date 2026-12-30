/** Text measured in cells: what a terminal gives each character, not string length. */

// Colour codes, cursor moves and other control characters never reach a chart
const ESCAPES = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;
const CONTROLS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

export const clean = (value: unknown) =>
  String(value ?? "")
    .replace(ESCAPES, "")
    .replace(/[\t\r\n]+/g, " ")
    .replace(CONTROLS, "")
    .normalize("NFC");

const JOINS = /[\p{M}\ufe00-\ufe0f]/u;

const WIDE: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f],
  [0x2e80, 0x303e],
  [0x3041, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1f64f],
  [0x1f680, 0x1f6ff],
  [0x1f900, 0x1faff],
  [0x20000, 0x3fffd],
];
const isWide = (cp: number) => cp >= 0x1100 && WIDE.some(([a, b]) => cp >= a && cp <= b);

/** One entry per cell. A double width character is followed by an empty string. */
export function toCells(text: string): string[] {
  const cells: string[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp > 0x2ff && JOINS.test(ch)) {
      const at = cells.length - (cells.at(-1) === "" ? 2 : 1);
      if (at >= 0) cells[at] += ch;
      continue;
    }
    cells.push(ch);
    if (isWide(cp)) cells.push("");
  }
  return cells;
}

export const widthOf = (text: string) => {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x2ff) return toCells(text).length;
  return text.length;
};

/** Cut to a width, ending in a mark that says so. */
export function fit(text: string, width: number, mark = "…"): string {
  if (width <= 0) return "";
  if (widthOf(text) <= width) return text;
  if (width <= 2) return sliceCells(text, width);
  return sliceCells(text, width - 1).trimEnd() + mark;
}

function sliceCells(text: string, width: number) {
  const cells = toCells(text).slice(0, width);
  // Never half of a double width character
  if (cells.length === width && isWide(cells[width - 1]?.codePointAt(0) ?? 0))
    cells[width - 1] = " ";
  return cells.join("");
}

/** Words onto lines, the last one cut if they don't all fit. */
export function wrap(text: string, width: number, max = Infinity, mark = "…"): string[] {
  if (width <= 0 || max <= 0) return [];
  const lines: string[] = [];
  let line = "";
  const words = text.split(" ").filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (widthOf(next) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    if (lines.length === max) {
      lines[max - 1] = fit(`${lines[max - 1]} ${words.slice(i).join(" ")}`, width, mark);
      return lines;
    }
    line = fit(words[i]!, width, mark);
  }
  if (line) lines.push(line);
  return lines;
}

export const pad = (text: string, width: number, align: "left" | "right" | "center" = "left") => {
  const room = Math.max(0, width - widthOf(text));
  const before = align === "left" ? 0 : align === "right" ? room : room >> 1;
  return " ".repeat(before) + text + " ".repeat(room - before);
};
