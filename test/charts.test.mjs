import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import * as g from "../dist/index.js";
import { KINDS } from "../dist/cli/kinds.js";

const WIDTHS = [1, 2, 5, 12, 24, 31, 40, 57, 80, 120, 160, 200];
const HEIGHTS = [undefined, 1, 2, 3, 5, 8, 13, 24, 40];
const PRIVATE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\ufffd]/;

const cellsOf = (row) => [...row].length;
const snap = (name, text) => {
  const dir = new URL("./snapshots/", import.meta.url);
  const file = new URL(`${name}.txt`, dir);
  if (process.env.UPDATE || !existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, `${text}\n`);
  }
  assert.equal(
    `${text}\n`,
    readFileSync(file, "utf8"),
    `${name} changed. Run UPDATE=1 npm test if that was meant`,
  );
};

for (const kind of KINDS) {
  test(`${kind.name} keeps to its box at every size and in every charset`, () => {
    const { data, options } = kind.sample();
    for (const charset of g.CHARSETS)
      for (const width of WIDTHS)
        for (const height of HEIGHTS) {
          const grid = kind.draw(data, { ...options, height, width, charset });
          const at = `${kind.name} ${charset} ${width} x ${height}`;
          if (kind.name !== "spark") assert.equal(grid.width, width, at);
          if (height && kind.name !== "spark") assert.equal(grid.height, height, at);
          for (const row of grid.toString().split("\n"))
            assert.equal(cellsOf(row), grid.width, `${at}: "${row}"`);
          const text = grid.toString();
          assert.doesNotMatch(text, PRIVATE, at);
          assert.doesNotMatch(text, /NaN|undefined|Infinity|\[object/, at);
          if (charset === "ascii") assert.match(text.replace(/°/g, "o"), /^[\n\x20-\x7e]*$/, at);
          for (const id of grid.datums)
            assert.ok(
              id >= -1 && id < Math.max(grid.data.length, 1),
              `${at}: datum ${id} of ${grid.data.length}`,
            );
          for (const s of grid.shades) assert.ok(s <= 4, at);
        }
  });

  test(`${kind.name} draws the same thing twice`, () => {
    const { data, options } = kind.sample();
    const draw = () => kind.draw(data, { ...options, width: 72 }).toString();
    assert.equal(draw(), draw());
  });

  test(`${kind.name} looks the way it did`, () => {
    const { data, options } = kind.sample();
    for (const charset of ["auto", "ascii"])
      for (const width of [40, 80])
        snap(
          `${kind.name}-${charset}-${width}`,
          g.toString(
            kind.draw(data, {
              ...options,
              width: Math.min(width, options?.width ?? width),
              charset,
            }),
          ),
        );
  });

  if (kind.name !== "spark" && kind.name !== "banner")
    test(`${kind.name} can be pointed at`, () => {
      const { data, options } = kind.sample();
      const grid = kind.draw(data, { ...options, width: 80 });
      if (kind.name === "surface") return;
      assert.ok(grid.data.length > 0);
      const seen = new Set(grid.datums);
      seen.delete(-1);
      assert.ok(seen.size > 0, "no cell reads out a datum");
      for (const id of seen) {
        assert.ok(grid.data[id].text, "a datum has no words");
        const lit = kind.draw(data, { ...options, width: 80, highlight: id });
        assert.equal(lit.width, 80);
        assert.equal(lit.height, grid.height);
        assert.ok(
          [...lit.roles].includes(g.ROLES.indexOf("highlight")),
          `${grid.data[id].text} doesn't light up`,
        );
      }
    });
}

const EMPTY = {
  table: [],
  items: [],
  numbers: [],
  samples: {},
  steps: [],
  bullets: [],
  gaps: [],
  points: [],
  heat: { rows: [], columns: [], values: [] },
  candles: [],
  links: [],
  spans: [],
  matrix: [],
  text: "",
  words: "",
  number: 0,
  pairs: [],
  tree: { label: "" },
  json: { sets: [] },
};
test("nothing to draw is not a crash", () => {
  for (const kind of KINDS)
    for (const width of [1, 24, 80]) kind.draw(EMPTY[kind.shape], { width, title: "Empty" });
});

test("odd numbers are not a crash", () => {
  for (const values of [
    [0, 0, 0],
    [NaN, 3, NaN],
    [1e12, 2e12, 5e11],
    [1e-9, 3e-9, 2e-9],
    [-5, -3, -8],
    [7],
    [Infinity, 1, 2],
  ])
    for (const draw of [
      g.line,
      g.area,
      g.column,
      g.bar,
      g.diverging,
      g.pie,
      g.donut,
      g.waffle,
      g.treemap,
      g.funnel,
      g.radar,
      g.rose,
      g.histogram,
      g.torus,
      g.stackedArea,
      g.stream,
      g.ridge,
    ])
      for (const charset of g.CHARSETS) {
        const text = draw(values, { width: 48, height: 12, charset }).toString();
        assert.doesNotMatch(text, /NaN|undefined/, `${draw.name} ${values}`);
      }
});

test("a longer bar always means a larger number", () => {
  const ink = (v) => {
    const row = g.bar([v, 100], { width: 60, height: 3 }).toString().split("\n")[0];
    return [...row].reduce(
      (t, c) => t + (" ▏▎▍▌▋▊▉█".indexOf(c) > 0 ? " ▏▎▍▌▋▊▉█".indexOf(c) : 0),
      0,
    );
  };
  let last = -1;
  for (let v = 0; v <= 100; v++) {
    const now = ink(v);
    assert.ok(now >= last, `${v} drew ${now}, ${v - 1} drew ${last}`);
    last = now;
  }
});

test("a taller column always means a larger number", () => {
  const tall = (v) => {
    const grid = g.column([v, 100], { width: 40, height: 14 });
    let ink = 0;
    for (let i = 0; i < grid.chars.length; i++)
      if (grid.datums[i] === 0) ink += Math.max(0, " ▁▂▃▄▅▆▇█".indexOf(grid.chars[i]));
    return ink;
  };
  let last = -1;
  for (let v = 0; v <= 100; v += 2) {
    const now = tall(v);
    assert.ok(now >= last, `${v} drew ${now} after ${last}`);
    last = now;
  }
});

test("shares in a waffle add up to a hundred squares", () => {
  const grid = g.waffle({ a: 1, b: 1, c: 1 }, { width: 60 });
  assert.equal(
    [...grid.datums].filter((d, i) => d >= 0 && i % 60 < 20 && grid.chars[i] !== " ").length,
    100,
  );
});

test("labels never run into each other", () => {
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  for (let width = 24; width <= 160; width++)
    for (const draw of [g.line, g.column, g.stackedArea, g.stream]) {
      const rows = draw(
        { labels: months, series: [{ name: "", values: months.map((_, i) => i + 1) }] },
        { width, height: 10 },
      )
        .toString()
        .split("\n");
      for (const word of rows.at(-1).split(/\s+/).filter(Boolean))
        assert.ok(
          months.some((m) => m === word || m[0] === word),
          `${draw.name} at ${width}: "${word}"`,
        );
    }
});

test("text from outside can't move the cursor or color the screen", () => {
  const nasty = "\u001b[31mred\u001b[0m\u0007\n\tx\u202e";
  for (const charset of g.CHARSETS) {
    const text = g.toAnsi(g.bar({ [nasty]: 3 }, { width: 40, title: nasty, unit: nasty, charset }));
    assert.doesNotMatch(text.replace(/\u001b\[[\d;]*m/g, ""), /[\u0000-\u0009\u000b-\u001f\u202e]/);
    assert.doesNotMatch(text, /\u001b\[31m/);
  }
});

test("wide characters keep the columns straight", () => {
  const rows = g
    .bar({ "猫 cats": 3, "犬 dogs": 5 }, { width: 40 })
    .toString()
    .split("\n")
    .filter((r) => r.trim());
  const wide = (r) => [...r].reduce((t, c) => t + (/[猫犬]/.test(c) ? 2 : 1), 0);
  for (const r of rows) assert.equal(wide(r), 40);
});

test("html is escaped", () => {
  const html = g.toHtml(g.bar({ "<img src=x onerror=1>": 3 }, { width: 60 }), {
    label: '"><script>',
  });
  assert.doesNotMatch(html, /<img|<script/);
});

test("color codes cost no width and always close", () => {
  for (const theme of g.themeNames)
    for (const depth of [16, 256, 24]) {
      const grid = g.column([3, 5, 8], { width: 50, title: "T", highlight: 1 });
      const text = g.toAnsi(grid, { theme, depth, trim: false });
      assert.equal(text.replace(/\u001b\[[\d;]*m/g, ""), grid.toString());
      for (const line of text.split("\n"))
        assert.ok([undefined, "\u001b[0m"].includes(line.match(/\u001b\[[\d;]*m/g)?.at(-1)));
    }
});

test("a chart can be drawn into the same grid again", () => {
  const first = g.line([1, 2, 3], { width: 50, height: 10 });
  const again = g.line([3, 2, 1], { width: 50, height: 10, into: first });
  assert.equal(again, first);
  assert.equal(again.toString(), g.line([3, 2, 1], { width: 50, height: 10 }).toString());
});

test("the words cover the data", () => {
  const text = g.describe(g.bar({ Cats: 41, Dogs: 1 }), { title: "Seen" });
  assert.match(text, /^Seen: Cats 41\. Dogs 1$/);
});
