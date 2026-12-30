import { clean, toCells } from "./text.ts";

/** How strong the ink is. 0 is barely there, 2 is ordinary text, 4 is the loudest thing around. */
export type Shade = 0 | 1 | 2 | 3 | 4;

/** What a cell is for. Renderers and themes color by this, never by the character. */
export const ROLES = [
  "blank",
  "title",
  "text",
  "label",
  "value",
  "axis",
  "grid",
  "mark",
  "fill",
  "highlight",
] as const;
export type Role = (typeof ROLES)[number];

export type Style = {
  shade?: Shade;
  role?: Role;
  /** 0 for the first series, 1 for the next. */
  series?: number;
  /** Which entry of `grid.data` the cell belongs to. */
  datum?: number;
};

/** Something a reader can point at. */
export type Datum = {
  id: number;
  label: string;
  value?: number;
  series?: string;
  /** The whole thing in words: "October 212 mm". */
  text: string;
};

const ROLE_INDEX = Object.fromEntries(ROLES.map((r, i) => [r, i])) as Record<Role, number>;
const NONE = -1;

/**
 * A page of cells. Each holds a character, how strong it is, what it is for,
 * which series it draws and which datum it belongs to. Charts write to one,
 * renderers read it, and nothing else passes between them.
 */
export class Grid {
  readonly width: number;
  readonly height: number;
  readonly chars: string[];
  readonly shades: Uint8Array;
  readonly roles: Uint8Array;
  /** 0 for none, otherwise the series index plus one. */
  readonly series: Uint8Array;
  readonly datums: Int32Array;
  data: Datum[] = [];

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width) || 1);
    this.height = Math.max(1, Math.floor(height) || 1);
    const n = this.width * this.height;
    this.chars = new Array<string>(n).fill(" ");
    this.shades = new Uint8Array(n);
    this.roles = new Uint8Array(n);
    this.series = new Uint8Array(n);
    this.datums = new Int32Array(n).fill(NONE);
  }

  clear() {
    this.chars.fill(" ");
    this.shades.fill(0);
    this.roles.fill(0);
    this.series.fill(0);
    this.datums.fill(NONE);
    this.data = [];
    return this;
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** The character at a cell, or a space outside the grid. */
  at(x: number, y: number) {
    return this.inside(x, y) ? this.chars[y * this.width + x]! : " ";
  }

  /** Puts one single width character in a cell. Outside the grid does nothing. */
  set(x: number, y: number, char: string, style: Style = {}) {
    if (!this.inside(x, y)) return;
    const i = y * this.width + x;
    this.chars[i] = char;
    this.style(x, y, char === " " ? { role: "blank", ...style } : style);
  }

  style(x: number, y: number, { shade, role, series, datum }: Style) {
    if (!this.inside(x, y)) return;
    const i = y * this.width + x;
    if (shade !== undefined) this.shades[i] = shade;
    if (role !== undefined) this.roles[i] = ROLE_INDEX[role];
    if (series !== undefined) this.series[i] = series + 1;
    if (datum !== undefined) this.datums[i] = datum;
  }

  /** Writes text from a cell, cut at the edges. */
  text(x: number, y: number, text: string, style: Style = {}) {
    if (y < 0 || y >= this.height) return;
    const cells = toCells(clean(text));
    for (let i = 0; i < cells.length; i++) {
      const at = x + i;
      if (at < 0 || at >= this.width) continue;
      let char = cells[i]!;
      // A double width character that starts or ends outside becomes a space
      if (char === "" && at === 0) char = " ";
      if (cells[i + 1] === "" && at === this.width - 1) char = " ";
      this.set(at, y, char, { shade: 3, role: "text", ...style });
    }
  }

  fill(x: number, y: number, w: number, h: number, char: string, style: Style = {}) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, char, style);
  }

  /** Adds something to point at and returns its id. */
  datum(d: Omit<Datum, "id">) {
    const id = this.data.length;
    this.data.push({ ...d, label: clean(d.label), text: clean(d.text), id });
    return id;
  }

  /** Says which datum an area reads out, without drawing anything. */
  zone(x: number, y: number, w: number, h: number, datum: number) {
    for (let j = Math.max(0, y); j < Math.min(this.height, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.width, x + w); i++)
        this.datums[j * this.width + i] = datum;
  }

  /** The datum under a cell, if there is one. */
  hit(x: number, y: number): Datum | undefined {
    x = Math.floor(x);
    y = Math.floor(y);
    return this.inside(x, y) ? this.data[this.datums[y * this.width + x]!] : undefined;
  }

  role(x: number, y: number): Role {
    return this.inside(x, y) ? ROLES[this.roles[y * this.width + x]!]! : "blank";
  }

  /** Marks everything a datum drew, so a renderer can light it up. */
  light(datum: number) {
    for (let i = 0; i < this.chars.length; i++)
      if (this.datums[i] === datum && this.chars[i] !== " " && this.roles[i]! >= ROLE_INDEX.label) {
        const role = this.roles[i]!;
        if (role === ROLE_INDEX.axis || role === ROLE_INDEX.grid) continue;
        this.roles[i] = ROLE_INDEX.highlight;
        this.shades[i] = 4;
      }
    return this;
  }

  /** Copies another grid onto this one, its data included. Returns the id its first datum got. */
  place(other: Grid, x: number, y: number) {
    const first = this.data.length;
    for (const d of other.data) this.data.push({ ...d, id: d.id + first });
    for (let j = 0; j < other.height; j++) {
      const ty = y + j;
      if (ty < 0 || ty >= this.height) continue;
      for (let i = 0; i < other.width; i++) {
        const tx = x + i;
        if (tx < 0 || tx >= this.width) continue;
        const from = j * other.width + i;
        const to = ty * this.width + tx;
        this.chars[to] = other.chars[from]!;
        this.shades[to] = other.shades[from]!;
        this.roles[to] = other.roles[from]!;
        this.series[to] = other.series[from]!;
        const d = other.datums[from]!;
        this.datums[to] = d < 0 ? NONE : d + first;
      }
    }
    return first;
  }

  row(y: number) {
    return this.chars.slice(y * this.width, (y + 1) * this.width).join("");
  }

  toString() {
    return Array.from({ length: this.height }, (_, y) => this.row(y)).join("\n");
  }
}
