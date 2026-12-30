#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { CHARSETS, type CharsetName } from "../core/charset.ts";
import type { Options } from "../core/frame.ts";
import { Grid } from "../core/grid.ts";
import { widthOf } from "../core/text.ts";
import { toAnsi } from "../render/ansi.ts";
import { toHtml } from "../render/html.ts";
import { toString } from "../render/string.ts";
import { type ThemeName, themeNames } from "../render/themes.ts";
import { banner } from "../charts/banner.ts";
import { findKind, type Kind, KINDS } from "./kinds.ts";
import { fromArgs, fromText, guess } from "./parse.ts";

const { env, stdout, stdin, stderr } = process;

/** Bad input is the reader's to fix, so it gets one plain line and no stack. */
class Mistake extends Error {}

const FLAGS = {
  width: { type: "string", short: "w" },
  height: { type: "string", short: "h" },
  charset: { type: "string", short: "c" },
  ascii: { type: "boolean", short: "a" },
  theme: { type: "string", short: "t" },
  title: { type: "string" },
  note: { type: "string" },
  caption: { type: "string" },
  label: { type: "string" },
  unit: { type: "string", short: "u" },
  min: { type: "string" },
  max: { type: "string" },
  stacked: { type: "boolean" },
  sort: { type: "boolean" },
  right: { type: "boolean" },
  json: { type: "string" },
  file: { type: "string", short: "f" },
  watch: { type: "boolean" },
  spin: { type: "boolean" },
  html: { type: "boolean" },
  color: { type: "boolean" },
  "no-color": { type: "boolean" },
  all: { type: "boolean" },
  list: { type: "boolean" },
  version: { type: "boolean", short: "v" },
  help: { type: "boolean" },
} as const;

/** `-4` is a number here, not a flag. */
function read(argv: string[]) {
  const held: string[] = [];
  const safe = argv.map((a) => (/^-\.?\d/.test(a) ? `\u0000${held.push(a) - 1}` : a));
  const back = (s: string) => (s[0] === "\u0000" ? held[Number(s.slice(1))]! : s);
  try {
    const { values, positionals } = parseArgs({
      args: safe,
      options: FLAGS,
      allowPositionals: true,
    });
    for (const [k, v] of Object.entries(values))
      if (typeof v === "string") (values as Record<string, unknown>)[k] = back(v);
    return { flags: values, words: positionals.map(back) };
  } catch (e) {
    throw new Mistake(`${(e as Error).message.split(". To specify")[0]!}. See glyphcharts --help.`);
  }
}
type Flags = ReturnType<typeof read>["flags"];

const pick = <T extends string>(
  name: string,
  value: string | undefined,
  all: readonly T[],
  fallback: T,
): T => {
  if (value === undefined) return fallback;
  if (!all.includes(value as T))
    throw new Mistake(`--${name} can be ${all.join(", ")}. Not "${value}".`);
  return value as T;
};
const count = (name: string, value: string | undefined, whole = true) => {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || (whole && n < 1))
    throw new Mistake(`--${name} needs a number. Not "${value}".`);
  return whole ? Math.floor(n) : n;
};

/** A locale that says it isn't UTF-8 is believed. Saying nothing is normal, so that isn't. */
const plainTerminal = () => {
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || "";
  return env.TERM === "linux" || (locale !== "" && !/utf-?8/i.test(locale) && !/^C\b/.test(locale));
};
const columns = () => (stdout.isTTY ? stdout.columns : Number(env.COLUMNS)) || 80;

function screen(flags: Flags) {
  const charset = flags.ascii
    ? "ascii"
    : pick("charset", flags.charset, CHARSETS, plainTerminal() ? "ascii" : "auto");
  const theme = pick("theme", flags.theme, themeNames, "mono");
  const colored = flags["no-color"]
    ? false
    : flags.color || flags.theme
      ? true
      : !env.NO_COLOR && (stdout.isTTY || Boolean(env.FORCE_COLOR && env.FORCE_COLOR !== "0"));
  const depth = /truecolor|24bit/i.test(env.COLORTERM ?? "")
    ? 24
    : /256/.test(env.TERM ?? "")
      ? 256
      : stdout.isTTY
        ? 16
        : 24;
  const show = (grid: Grid) =>
    flags.html
      ? toHtml(grid)
      : colored
        ? toAnsi(grid, { theme: theme as ThemeName, depth })
        : toString(grid);
  return { charset: charset as CharsetName, show };
}

function options(flags: Flags, charset: CharsetName): Options & Record<string, unknown> {
  const o: Options & Record<string, unknown> = { charset };
  for (const k of ["title", "note", "caption", "label", "unit"] as const)
    if (flags[k] !== undefined) o[k] = flags[k];
  for (const k of ["min", "max"] as const)
    if (flags[k] !== undefined) o[k] = count(k, flags[k], false);
  if (flags.stacked) o.stacked = true;
  if (flags.sort) o.sort = true;
  if (flags.right) o.direction = "right";
  const height = count("height", flags.height);
  if (height) o.height = height;
  // The last column stays free: some terminals wrap when it is used
  o.width = count("width", flags.width) ?? Math.min(100, Math.max(20, columns() - 1));
  return o;
}

const pipe = () =>
  new Promise<string>((done, fail) => {
    let text = "";
    stdin.setEncoding("utf8");
    stdin.on("data", (d) => (text += d));
    stdin.on("end", () => done(text));
    stdin.on("error", fail);
  });

const draw = (kind: Kind, data: unknown, o: Options) => {
  try {
    return kind.draw(data as never, o);
  } catch (e) {
    throw new Mistake(
      `That data doesn't fit a ${kind.name} chart (${(e as Error).message}). Its example: ${kind.try}`,
    );
  }
};

const print = (text: string) => stdout.write(`${text}\n`);

/** Draws over itself. The cursor hides while it works and always comes back. */
function stage() {
  let lines = 0;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    if (stdout.isTTY) stdout.write("\u001b[?25h");
  };
  if (stdout.isTTY) stdout.write("\u001b[?25l");
  process.on("exit", stop);
  for (const s of ["SIGINT", "SIGTERM"] as const)
    process.on(s, () => process.exit(s === "SIGINT" ? 130 : 143));
  return (text: string) => {
    const rows = text.split("\n");
    if (!stdout.isTTY) return void print(text);
    // One write for each frame, clearing to the end of every line, so nothing flickers
    stdout.write(
      `${lines ? `\u001b[${lines}A\r` : ""}${rows.map((r) => `${r}\u001b[K`).join("\n")}\u001b[J\n`,
    );
    lines = rows.length;
  };
}

/** Numbers arriving on a pipe, a line at a time, drawn as they come. */
async function watch(kind: Kind, flags: Flags) {
  const { charset, show } = screen(flags);
  const put = stage();
  const runs = new Map<string, number[]>();
  let total = 0;
  let queued = false;
  const frame = () => {
    queued = false;
    const o = options(flags, charset);
    if (!flags.height) o.height = Math.min(16, Math.max(8, (stdout.rows || 20) - 2));
    const most = Math.max(2, Math.floor(o.width! * (kind.name === "column" ? 0.3 : 1)));
    const list = [...runs].map(([name, values]) => ({ name, values: values.slice(-most) }));
    if (!list.length) return;
    const n = Math.max(...list.map((s) => s.values.length));
    const table = {
      labels: Array.from({ length: n }, (_, i) => String(total - n + i + 1)),
      series: list,
    };
    const one = list[0]!.values;
    const { shape } = kind;
    const data =
      shape === "table"
        ? table
        : shape === "number"
          ? one.at(-1)
          : shape === "numbers"
            ? one
            : shape === "samples"
              ? Object.fromEntries(list.map((s) => [s.name, s.values]))
              : list.map((s) => ({ label: s.name || "now", value: s.values.at(-1)! }));
    put(show(draw(kind, data, o)));
  };
  let rest = "";
  const take = (line: string) => {
    const cells = line
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    let name = "";
    let k = 0;
    for (const c of cells) {
      const pair = /^(.+)=(-?[\d.]+)$/.exec(c);
      const v = Number(pair ? pair[2] : c);
      if (!Number.isFinite(v)) {
        name = c;
        continue;
      }
      const key = pair ? pair[1]! : name || (cells.length > 1 ? String(k + 1) : "");
      if (!runs.has(key)) runs.set(key, []);
      const run = runs.get(key)!;
      run.push(v);
      if (run.length > 4096) run.splice(0, 2048);
      name = "";
      k++;
    }
    if (k) total++;
  };
  stdin.setEncoding("utf8");
  for await (const chunk of stdin) {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop()!;
    lines.forEach(take);
    // A fast pipe is drawn thirty times a second, not once a line
    if (!queued) {
      queued = true;
      setTimeout(frame, 33);
    }
  }
  if (rest) take(rest);
  if (!total)
    throw new Mistake(
      "No numbers came through. --watch reads one line at a time: 12, or cpu=12 mem=40.",
    );
  if (queued) await new Promise((r) => setTimeout(r, 40));
  else frame();
}

function spin(
  kind: Kind,
  data: unknown,
  o: Options & Record<string, unknown>,
  show: (g: Grid) => string,
) {
  const put = stage();
  const start = Date.now();
  const frame = () => {
    const t = (Date.now() - start) / 1000;
    if (kind.name === "moon") put(show(draw(kind, (t / 12) % 1, o)));
    else put(show(draw(kind, data, { ...o, turn: t * 40 } as Options)));
  };
  frame();
  setInterval(frame, 50);
}

function gallery(flags: Flags) {
  const { charset, show } = screen(flags);
  const total = count("width", flags.width) ?? Math.max(20, columns() - 1);
  const across = total >= 150 ? 2 : 1;
  const w = Math.min(84, Math.floor((total - (across - 1) * 4) / across));
  const cells = KINDS.map((k) => {
    const { data, options: o } = k.sample();
    const body = draw(k, data, { ...o, charset, width: Math.min(w, o?.width ?? w) });
    const grid = new Grid(w, body.height + 2);
    grid.text(0, 0, k.name, { shade: 1, role: "label" });
    if (widthOf(k.name) + widthOf(k.about) + 2 <= w)
      grid.text(w - widthOf(k.about), 0, k.about, { shade: 1, role: "label" });
    grid.place(body, 0, 2);
    return grid;
  });
  print(show(banner("Glyphcharts", { width: total, height: 3, charset })));
  print("");
  for (let i = 0; i < cells.length; i += across) {
    const row = cells.slice(i, i + across);
    const page = new Grid(total, Math.max(...row.map((g) => g.height)));
    row.forEach((g, k) => page.place(g, k * (w + 4), 0));
    print(`${show(page)}\n`);
  }
}

function help() {
  const name = Math.max(...KINDS.map((k) => k.name.length)) + 2;
  print(`Charts drawn in text.

  glyphcharts bar 3 5 8
  glyphcharts column Mon=3 Tue=5 Wed=8 --title "Rain"
  cat data.csv | glyphcharts line
  vm_stat 1 | awk '{print $1; fflush()}' | glyphcharts line --watch
  glyphcharts torus --spin

Kinds

${KINDS.map((k) => `  ${k.name.padEnd(name)}${k.about}`).join("\n")}

Any kind on its own shows an example and the data it takes.

Options

  -w, --width N       columns, or as many as the window has
  -h, --height N      rows
  -a, --ascii         only the characters on a keyboard
  -c, --charset NAME  ${CHARSETS.join(", ")}
  -t, --theme NAME    ${themeNames.join(", ")}
      --title, --note, --caption, --label TEXT
  -u, --unit TEXT     written after values
      --min, --max N  ends of the scale
      --stacked       pile up series in bars and columns
      --sort          largest first
      --right         flow charts from left to right
  -f, --file PATH     read a file
      --json TEXT     data as JSON
      --watch         keep drawing as lines come in
      --spin          turn the surface, the torus or the moon
      --html          markup in place of color codes
      --color, --no-color
      --all           one of everything
      --list          names only`);
}

async function main() {
  const { flags, words } = read(process.argv.slice(2));
  if (flags.version)
    return print(
      (
        JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
          version: string;
        }
      ).version,
    );
  if (flags.help) return help();
  if (flags.list) return print(KINDS.map((k) => k.name).join("\n"));
  if (flags.all) return gallery(flags);

  let kind = words[0] ? findKind(words[0]) : undefined;
  const args = kind ? words.slice(1) : words;
  // Numbers with no name in front are a bar chart
  if (!kind && args.length && !/^-?[\d.]|=/.test(args[0]!)) {
    const near = KINDS.filter((k) =>
      k.name.toLowerCase().startsWith(args[0]!.slice(0, 2).toLowerCase()),
    ).map((k) => k.name);
    throw new Mistake(
      `There is no "${args[0]}" chart.${near.length ? ` Perhaps ${near.join(" or ")}.` : ""} See glyphcharts --list.`,
    );
  }
  if (flags.watch) return watch(kind ?? findKind("line")!, flags);

  const { charset, show } = screen(flags);
  const o = options(flags, charset);
  let data: unknown;
  let text: string | undefined;
  if (flags.json !== undefined) text = flags.json;
  else if (flags.file !== undefined)
    try {
      text = readFileSync(flags.file, "utf8");
    } catch {
      throw new Mistake(`Can't read ${flags.file}.`);
    }
  else if (!args.length && !stdin.isTTY) text = await pipe();

  const typed = args.length > 0 || Boolean(text?.trim());
  if (typed) {
    kind ??= findKind(text ? guess(text) : "bar")!;
    try {
      data = text?.trim() ? fromText(text, kind.shape) : fromArgs(args, kind.shape);
    } catch (e) {
      throw new Mistake((e as Error).message);
    }
    if (kind.name === "gauge" && flags.max === undefined && typeof data === "number" && data > 100)
      o.max = 10 ** Math.ceil(Math.log10(data));
  } else if (!kind) return help();
  else {
    const s = kind.sample();
    data = s.data;
    for (const [k, v] of Object.entries(s.options ?? {}))
      if (o[k] === undefined || (k === "width" && flags.width === undefined))
        o[k] = k === "width" ? Math.min(v as number, o.width!) : v;
  }
  if (flags.spin) {
    if (!["surface", "torus", "moon"].includes(kind.name))
      throw new Mistake("--spin turns surface, torus and moon.");
    return spin(kind, data, o, show);
  }
  print(show(draw(kind, data, o)));
  if (!typed && stdout.isTTY) print(`\n\u001b[2m${kind.about}\n${kind.try}\u001b[0m`);
}

// `| head` closes the pipe early. That's fine
stdout.on("error", (e: NodeJS.ErrnoException) => process.exit(e.code === "EPIPE" ? 0 : 1));
main().catch((e: unknown) => {
  if (!(e instanceof Mistake)) throw e;
  stderr.write(`${e.message}\n`);
  process.exitCode = 1;
});
