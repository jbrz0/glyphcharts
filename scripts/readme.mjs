// Fills README.md with what the library really prints. Text between a pair of
// markers is replaced, so the examples can't drift from the code.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { toString } from "../dist/index.js";
import { KINDS } from "../dist/cli/kinds.js";

const file = new URL("../README.md", import.meta.url);
const main = new URL("../dist/cli/main.js", import.meta.url).pathname;
const WIDTH = 72;
// GitHub's font has lines and blocks but no braille, and borrowed braille is the wrong width
const SAFE = /^[\n\x20-\x7e°─│┌┐└┘├┤┬┴┼╭╮╰╯═║╔╗╚╝╤╧╟╢╪╫━┃┈┊╌▔▀▁▂▃▄▅▆▇█▉▊▋▌▍▎▏▐░▒▓■□◆◇●○▲▼▶◀·…]*$/;

const block = (text, lang = "text") => `\`\`\`${lang}\n${text.replace(/\s+$/, "")}\n\`\`\``;
const chart = (kind) => {
  const { data, options } = kind.sample();
  const draw = (charset) =>
    toString(
      kind.draw(data, { ...options, width: Math.min(WIDTH, options?.width ?? WIDTH), charset }),
    );
  const auto = draw("auto");
  return SAFE.test(auto) ? auto : draw("ascii");
};
const run = (args, input) =>
  spawnSync(process.execPath, [main, ...args], {
    input,
    encoding: "utf8",
    env: { ...process.env, COLUMNS: "61", NO_COLOR: "1" },
  }).stdout;

const parts = {
  count: () => String(KINDS.length),
  gallery: () =>
    KINDS.map(
      (k) =>
        `### ${k.name}\n\n${k.about[0].toUpperCase()}${k.about.slice(1)}. \`${k.try.replace(/`/g, "")}\`\n\n${block(chart(k))}`,
    ).join("\n\n"),
  first: () => block(`$ npx glyphcharts bar 3 5 8\n\n${run(["bar", "3", "5", "8"])}`),
  pipe: () =>
    block(
      `$ cat rain.csv | npx glyphcharts column --title Rain --height 12\n\n${run(["column", "--title", "Rain", "--height", "12"], "month,mm\nJan,18\nFeb,12\nMar,31\nApr,74\nMay,168\nJun,142\nJul,131\nAug,179\nSep,286\nOct,241\nNov,77\nDec,24\n")}`,
    ),
  hero: () => block(chart(KINDS.find((k) => k.name === "torus"))),
};

let text = readFileSync(file, "utf8");
for (const [name, make] of Object.entries(parts))
  text = text.replace(
    new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`, "g"),
    (_, a, b) => (name === "count" ? `${a}${make()}${b}` : `${a}\n\n${make()}\n\n${b}`),
  );
if (process.argv.includes("--check")) {
  if (text !== readFileSync(file, "utf8")) {
    console.error("README.md is behind the code. Run npm run readme.");
    process.exit(1);
  }
} else writeFileSync(file, text);
