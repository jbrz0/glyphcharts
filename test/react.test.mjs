import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bar } from "../dist/index.js";
import { Chart } from "../dist/react.js";

test("renders on the server, with words for people who can't see it", () => {
  const html = renderToStaticMarkup(
    createElement(Chart, {
      chart: bar,
      data: { Cats: 41, "<b>": 1 },
      options: { title: "Seen" },
      columns: 40,
    }),
  );
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="Seen: Cats 41/);
  assert.match(html, /█/);
  assert.doesNotMatch(html, /<b>/);
});
