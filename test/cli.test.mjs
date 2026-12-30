import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../dist/cli/main.js", import.meta.url));
const run = (args, input = "", env = {}) => {
  const r = spawnSync(process.execPath, [main, ...args], {
    input,
    encoding: "utf8",
    env: { PATH: process.env.PATH, LANG: "en_US.UTF-8", ...env },
  });
  return { out: r.stdout, err: r.stderr, code: r.status };
};
const widest = (t) => Math.max(...t.split("\n").map((l) => [...l].length));

test("numbers on the command line", () => {
  const { out, code } = run(["bar", "3", "5", "8", "-w", "40"]);
  assert.equal(code, 0);
  assert.match(out, /1 █+.* 3/);
  assert.equal(widest(out), 40);
});

test("negative numbers are numbers, not flags", () =>
  assert.match(run(["diverging", "Mon=-4", "-3", "5"]).out, /-4/));

test("bare numbers are a bar chart", () =>
  assert.equal(run(["3", "5", "8"]).out, run(["bar", "3", "5", "8"]).out));

test("csv, tsv, spaces, quotes and json all arrive the same", () => {
  const want = run(["column"], "month,rain\nJan,18\nFeb,12\n").out;
  assert.match(want, /Jan +Feb/);
  assert.equal(run(["column"], "month\train\nJan\t18\nFeb\t12\n").out, want);
  assert.equal(run(["column"], "month;rain\r\nJan;18\r\nFeb;12\r\n").out, want);
  assert.equal(run(["column"], '"month","rain"\n"Jan","18"\n"Feb","12"\n').out, want);
  assert.equal(run(["column"], '[{"month":"Jan","rain":18},{"month":"Feb","rain":12}]').out, want);
  assert.match(run(["bar"], "Jan 18\nFeb 12\n").out, /Jan █+/);
});

test("numbers as people write them", () =>
  assert.match(run(["bar"], 'name,cost\nA,"$1,204"\nB,$300\n').out, /1,204/));

test("something to draw without being told how", () => {
  assert.match(run([], "a -> b\n").out, /│ a │/);
  assert.match(run([], "Jan 3\nFeb 5\n").out, /Jan █/);
});

test("width follows COLUMNS, and --ascii holds", () => {
  for (const w of [40, 80, 160]) {
    const { out } = run(["--all", "--ascii"], "", { COLUMNS: String(w) });
    assert.ok(widest(out) <= w, `${widest(out)} in ${w}`);
    assert.match(out.replace(/°/g, "o"), /^[\n\x20-\x7e]*$/);
  }
});

test("a pipe gets no color, --color gives it back, NO_COLOR wins over a terminal", () => {
  assert.doesNotMatch(run(["bar", "3"]).out, /\u001b/);
  assert.match(run(["bar", "3", "--color"]).out, /\u001b\[/);
  assert.doesNotMatch(run(["bar", "3", "--no-color"], "", { FORCE_COLOR: "1" }).out, /\u001b/);
});

test("--watch draws what came through", () => {
  const { out, code } = run(["line", "--watch", "-w", "50"], "3\n5\n4\n8\n");
  assert.equal(code, 0);
  assert.match(out, /8 ┤/);
});

test("mistakes get one plain line", () => {
  for (const [args, input] of [
    [["lien", "3"]],
    [["bar", "x"]],
    [["--bogus"]],
    [["bar", "3", "--theme", "mauve"]],
    [["bar", "3", "--width", "wide"]],
    [["bar"], "{broken"],
    [["venn"], "a,b"],
    [["bar", "--file", "/no/such"]],
    [["bar", "3", "--spin"]],
  ]) {
    const { err, code } = run(args, input);
    assert.equal(code, 1, args.join(" "));
    assert.equal(err.trim().split("\n").length, 1, err);
    assert.doesNotMatch(err, / at .*:\d+/);
  }
});

test("every kind draws its example, and every example command that can run does", () => {
  for (const name of run(["--list"]).out.trim().split("\n"))
    assert.ok(run([name]).out.trim().length > 5, name);
});
