export const CHARSETS = ["auto", "braille", "block", "box", "ascii"] as const;
export type CharsetName = (typeof CHARSETS)[number];

/** The four ways to put a picture into cells. */
export type Hand = "braille" | "block" | "box" | "ascii";

export type Charset = {
  name: CharsetName;
  /** Only characters 32 to 126. */
  ascii: boolean;
  /** Draws thin lines. */
  line: Hand;
  /** Draws filled shapes and pictures. */
  solid: Hand;
  /** A column's top, from empty to full in eighths. */
  up: readonly string[];
  /** A bar's end, from empty to full in eighths. */
  right: readonly string[];
  /** A bar with bars right above and below it: a hair short of the full cell. */
  low: string;
  /** Fills that can be told apart without color, solid first. */
  tones: readonly string[];
  /** A brightness ramp, empty first. */
  ramp: readonly string[];
  marks: readonly string[];
  /** The marker for the point being read. */
  point: string;
  /** Guide lines, quiet enough to sit under data. */
  guideH: string;
  guideV: string;
  /** A line that marks a value across a chart. */
  ruleV: string;
  more: string;
  arrows: { up: string; right: string; down: string; left: string };
  sep: string;
};

const UNICODE = {
  ascii: false,
  marks: ["●", "○", "◆", "◇", "■", "□", "▲", "×"],
  point: "●",
  guideH: "┈",
  guideV: "┊",
  ruleV: "│",
  more: "…",
  arrows: { up: "▲", right: "▶", down: "▼", left: "◀" },
  sep: "·",
};
const EIGHTHS_UP = [..." ▁▂▃▄▅▆▇█"];
const EIGHTHS_RIGHT = [..." ▏▎▍▌▋▊▉█"];

const sets: Record<CharsetName, Charset> = {
  auto: {
    ...UNICODE,
    name: "auto",
    line: "braille",
    solid: "ascii",
    up: EIGHTHS_UP,
    right: EIGHTHS_RIGHT,
    low: "▇",
    tones: ["█", "▒", "░", "#", "+", ":", "/", "."],
    ramp: [..." .:-=+*#%@"],
  },
  braille: {
    ...UNICODE,
    name: "braille",
    line: "braille",
    solid: "braille",
    up: [..." ⣀⣀⣤⣤⣶⣶⣿⣿"],
    right: [..." ⡇⡇⡇⡇⣿⣿⣿⣿"],
    low: "⠿",
    tones: ["⣿", "⢕", "⠶", "⠒", "⡪", "⠢", "⡇", "⠄"],
    ramp: [..." ⠄⠢⢌⢕⡪⢷⣷⣿"],
    guideH: "⠂",
    guideV: "⠂",
  },
  block: {
    ...UNICODE,
    name: "block",
    line: "block",
    solid: "block",
    up: EIGHTHS_UP,
    right: EIGHTHS_RIGHT,
    low: "▇",
    tones: ["█", "▓", "▒", "░", "▚", "▌", "▄", "▖"],
    ramp: [..." ░▒▓█"],
    marks: ["■", "□", "▪", "◆", "◇", "●", "○", "▲"],
    point: "■",
  },
  box: {
    ...UNICODE,
    name: "box",
    line: "box",
    solid: "box",
    up: [..." ╷╷╷╷││││"],
    right: [..." ╸╸╸╸━━━━"],
    low: "━",
    tones: ["╬", "┼", "─", "│", "╱", "╲", "╌", "┈"],
    ramp: [..." ·┈╌─┼╪╬"],
    marks: ["○", "●", "◇", "◆", "□", "■", "△", "×"].map((m) => (m === "△" ? "▲" : m)),
    point: "●",
  },
  ascii: {
    name: "ascii",
    ascii: true,
    line: "ascii",
    solid: "ascii",
    up: [..." __..::##"],
    right: [..." ..::||##"],
    low: "#",
    tones: ["#", "+", ":", "/", "=", "%", "o", "."],
    ramp: [..." .:-=+*#%@"],
    marks: ["o", "x", "+", "*", "#", "@", "%", "&"],
    point: "@",
    guideH: ".",
    guideV: ":",
    ruleV: "|",
    more: ".",
    arrows: { up: "^", right: ">", down: "v", left: "<" },
    sep: "-",
  },
};

export const charset = (name: CharsetName = "auto"): Charset => sets[name] ?? sets.auto;
