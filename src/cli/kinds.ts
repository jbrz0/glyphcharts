import * as g from "../index.ts";
import type { Grid } from "../core/grid.ts";
import type { Options } from "../core/frame.ts";
import type { Shape } from "./parse.ts";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** The same numbers every time, spread like real ones. */
const luck = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const bell = (rnd: () => number) => rnd() + rnd() + rnd() + rnd() - 2;

const rain = {
  Jan: 18,
  Feb: 12,
  Mar: 31,
  Apr: 74,
  May: 168,
  Jun: 142,
  Jul: 131,
  Aug: 179,
  Sep: 286,
  Oct: 241,
  Nov: 77,
  Dec: 24,
};
const light = {
  labels: MONTHS,
  series: [
    {
      name: "Here",
      values: [11.4, 11.6, 12, 12.4, 12.8, 12.9, 12.8, 12.5, 12.2, 11.8, 11.5, 11.3],
    },
    {
      name: "Up north",
      values: [7.6, 9.4, 11.8, 14.2, 16.3, 17.4, 16.8, 14.9, 12.7, 10.5, 8.4, 7.1],
    },
  ],
};
const boats = {
  labels: MONTHS,
  series: [
    { name: "Ferry", values: [20, 21, 25, 32, 38, 47, 52, 50, 41, 33, 24, 20] },
    { name: "Fishing", values: [14, 15, 18, 22, 21, 17, 15, 16, 22, 25, 20, 15] },
    { name: "Kayak", values: [0, 0, 2, 8, 15, 26, 34, 31, 18, 7, 1, 0] },
    { name: "Lost", values: [3, 4, 2, 2, 3, 5, 6, 6, 4, 3, 4, 5] },
  ],
};
const cats = { "Harbor St": 41, "Fish Lane": 38, "Bakery Row": 17, "School Rd": 9, "Dog St": 1 };
const bait = { Shrimp: 41, Bread: 26, Squid: 17, Luck: 11, Cheese: 5 };
const fish = () => {
  const r = luck(7);
  const many = (mid: number, wide: number) =>
    Array.from({ length: 60 }, () => Math.round((mid + bell(r) * wide) * 10) / 10);
  return { Measured: many(24, 14), Told: many(48, 26), Remembered: many(66, 34) };
};
const ferry = `Is it windy? -> Is the captain up?: no
Is it windy? -> Wait an hour: yes
Wait an hour -> Is it windy?
Is the captain up? -> Sail: yes
Is the captain up? -> Knock: no
Knock -> Is the captain up?`;
const WAVES = [
  ["Ann", "Bo", 5],
  ["Ann", "Cy", 4],
  ["Bo", "Cy", 3],
  ["Cy", "Dee", 5],
  ["Dee", "Eli", 2],
  ["Dee", "Fay", 4],
  ["Fay", "Gus", 1],
  ["Gus", "Hal", 4],
  ["Hal", "Ida", 5],
  ["Ida", "Gus", 3],
  ["Eli", "Fay", 3],
  ["Ann", "Jo", 1],
] as const;
const ripple = (u: number, v: number) => {
  const d = Math.hypot(u - 0.5, v - 0.5) * 18;
  return Math.cos(d) / (1 + d * 0.25);
};

export type Kind = {
  name: string;
  also?: readonly string[];
  /** What it is for, in a few words. */
  about: string;
  /** How rows of text become its data. */
  shape: Shape;
  /** One line that works when pasted. */
  try: string;
  draw(data: never, options: Options): Grid;
  sample(): { data: unknown; options?: Options & Record<string, unknown> };
};

const kind = <D, O extends Options>(
  name: string,
  about: string,
  shape: Shape,
  tryIt: string,
  draw: (data: D, options?: O) => Grid,
  sample: () => { data: D; options?: O },
  also?: readonly string[],
): Kind => ({
  name,
  about,
  shape,
  try: tryIt,
  draw: draw as unknown as Kind["draw"],
  sample: sample as Kind["sample"],
  also,
});

/** Everything the library draws, with an example of each. The gallery, the help, the README and the tests all read this. */
export const KINDS: readonly Kind[] = [
  kind("line", "a value over time", "table", "glyphcharts line 3 5 4 8 7 12", g.line, () => ({
    data: light,
    options: { title: "Hours of light", height: 16 },
  })),
  kind(
    "area",
    "a line with its ground filled",
    "table",
    "glyphcharts area 3 5 4 8 7 12",
    g.area,
    () => ({
      data: {
        labels: Array.from({ length: 25 }, (_, i) => `${i}:00`),
        series: [
          {
            name: "",
            values: Array.from(
              { length: 25 },
              (_, i) =>
                Math.round(
                  (1.5 + 1.1 * Math.cos((i - 5) / 1.97) + 0.35 * Math.cos((i - 2) / 3.9)) * 100,
                ) / 100,
            ),
          },
        ],
      },
      options: { title: "Tide at the pier", unit: "m", height: 13 },
    }),
  ),
  kind(
    "stackedArea",
    "layers that add up",
    "table",
    "cat boats.csv | glyphcharts stackedArea",
    g.stackedArea,
    () => ({ data: boats, options: { title: "Boats out", height: 18 } }),
    ["stacked-area"],
  ),
  kind(
    "stream",
    "layers around a middle line",
    "table",
    "cat boats.csv | glyphcharts stream",
    g.stream,
    () => ({ data: boats, options: { title: "Boats out", height: 16 } }),
  ),
  kind(
    "column",
    "one upright bar for each thing",
    "table",
    "glyphcharts column Mon=3 Tue=5 Wed=8",
    g.column,
    () => ({ data: rain, options: { title: "Rain", unit: "mm", height: 14 } }),
  ),
  kind("bar", "one flat bar for each thing", "table", "glyphcharts bar 3 5 8", g.bar, () => ({
    data: cats,
    options: { title: "Cats seen, by street" },
  })),
  kind(
    "diverging",
    "bars either side of zero",
    "table",
    "glyphcharts diverging Mon=-4 Tue=6 Wed=-11",
    g.diverging,
    () => ({
      data: { Mon: -4, Tue: 6, Wed: -11, Thu: 3, Fri: 18, Sat: -2 },
      options: { title: "The ferry, against the timetable", unit: "min" },
    }),
  ),
  kind(
    "waterfall",
    "how one total became another",
    "steps",
    "glyphcharts waterfall Start=120 Sold=-48 Baked=60",
    g.waterfall,
    () => ({
      data: [
        { label: "Dawn", value: 120, total: true },
        { label: "School", value: -48 },
        { label: "Crew", value: -31 },
        { label: "Oven", value: 60 },
        { label: "Dog", value: -7 },
        { label: "Noon", value: 94, total: true },
      ],
      options: { title: "Buns in the bakery", height: 16 },
    }),
  ),
  kind(
    "histogram",
    "how often each size turns up",
    "numbers",
    "glyphcharts histogram 3 4 4 5 5 5 6 9",
    g.histogram,
    () => ({ data: fish().Told, options: { title: "Fish, as told", unit: "cm", height: 14 } }),
    ["hist"],
  ),
  kind(
    "box",
    "the middle half and the strays",
    "samples",
    "cat fish.csv | glyphcharts box",
    g.box,
    () => ({ data: fish(), options: { title: "The same fish", unit: "cm", height: 14 } }),
  ),
  kind(
    "violin",
    "the whole shape of a spread",
    "samples",
    "cat fish.csv | glyphcharts violin",
    g.violin,
    () => ({ data: fish(), options: { title: "The same fish", unit: "cm", height: 16 } }),
  ),
  kind(
    "ridge",
    "one curve behind another",
    "table",
    "cat days.csv | glyphcharts ridge",
    g.ridge,
    () => ({
      data: {
        labels: Array.from({ length: 41 }, (_, i) => String(i)),
        series: MONTHS.slice(0, 9).map((name, k) => ({
          name,
          values: Array.from(
            { length: 41 },
            (_, i) =>
              Math.exp(-(((i - 12 - 11 * Math.sin((k + 1) / 3.2)) / 4) ** 2)) +
              0.35 * Math.exp(-(((i - 28) / (3 + k / 3)) ** 2)),
          ),
        })),
      },
      options: { title: "Temperature by day", height: 20 },
    }),
  ),
  kind(
    "bullet",
    "a measure against its target",
    "bullets",
    "echo 'Rain,1389,1500' | glyphcharts bullet",
    g.bullet,
    () => ({
      data: [
        { label: "Rain", value: 1383, target: 1500, ranges: [800, 1300, 1800] },
        { label: "Sun", value: 2210, target: 2000, ranges: [1200, 1900, 2600] },
        { label: "Fog", value: 41, target: 60, ranges: [30, 50, 80] },
      ],
      options: { title: "Against a normal year" },
    }),
  ),
  kind(
    "dumbbell",
    "the gap between two numbers",
    "gaps",
    "echo 'Mayor,5,61' | glyphcharts dumbbell",
    g.dumbbell,
    () => ({
      data: [
        { label: "Captain", from: 12, to: 40 },
        { label: "Baker", from: 20, to: 22 },
        { label: "Mayor", from: 5, to: 61 },
      ],
      options: {
        title: "One fish, measured and told",
        unit: "cm",
        names: ["measured", "told"] as const,
      },
    }),
  ),
  kind(
    "slope",
    "before and after",
    "pairs",
    "printf ',2016,2026\\nCats,31,88\\n' | glyphcharts slope",
    g.slope,
    () => ({
      data: {
        labels: ["2016", "2026"],
        series: [
          { name: "Cats", values: [31, 88] },
          { name: "People", values: [140, 112] },
          { name: "Goats", values: [18, 60] },
        ],
      },
      options: { title: "Ten years", height: 14 },
    }),
  ),
  kind(
    "scatter",
    "two numbers for each thing",
    "points",
    "cat heat.csv | glyphcharts scatter",
    g.scatter,
    () => {
      const r = luck(11);
      return {
        data: Array.from({ length: 70 }, () => {
          const x = Math.round((18 + r() * 16) * 10) / 10;
          return [x, Math.max(0, Math.round((x - 16) * 9 + bell(r) * 34))] as const;
        }),
        options: {
          title: "Ice cream and heat",
          note: "sold a day",
          xLabel: "°C",
          trend: true,
          height: 17,
        },
      };
    },
  ),
  kind(
    "bubble",
    "a scatter with sizes",
    "points",
    "echo '3,40,31,Harbor' | glyphcharts bubble",
    g.bubble,
    () => ({
      data: [
        { label: "Harbor", x: 3, y: 40, size: 31 },
        { label: "Hill", x: 8, y: 70, size: 12 },
        { label: "Bay", x: 5.6, y: 22, size: 20 },
        { label: "Rock", x: 9.5, y: 30, size: 3 },
      ],
      options: { title: "Beaches: walk, shade, size", height: 19 },
    }),
  ),
  kind(
    "heatmap",
    "a table where dark means more",
    "heat",
    "cat fog.csv | glyphcharts heatmap",
    g.heatmap,
    () => {
      const rows = ["4 am", "6 am", "8 am", "10 am", "noon", "2 pm"];
      return {
        data: {
          rows,
          columns: MONTHS,
          values: rows.map((_, j) =>
            MONTHS.map((_, i) =>
              Math.max(
                0,
                Math.round(
                  17 * Math.exp(-(((j - 1) / 1.7) ** 2)) * (0.55 + 0.5 * Math.cos((i - 1) / 1.9)),
                ),
              ),
            ),
          ),
        },
        options: { title: "Fog", note: "days a month" },
      };
    },
    ["heat"],
  ),
  kind(
    "calendar",
    "a year of days",
    "items",
    "cat days.csv | glyphcharts calendar",
    g.calendar,
    () => {
      const r = luck(5);
      return {
        data: {
          start: "2026-01-01",
          values: Array.from({ length: 365 }, (_, i) => {
            const d = (i + 4) % 7;
            return Math.max(
              0,
              Math.round(
                (d >= 5 ? 14 : d === 3 ? 8 : 2) + 8 * Math.sin((i - 100) / 58) + bell(r) * 5,
              ),
            );
          }),
        },
        options: { title: "Night market, stalls a night" },
      };
    },
  ),
  kind(
    "candlestick",
    "open, high, low and close",
    "candles",
    "cat prices.csv | glyphcharts candlestick",
    g.candlestick,
    () => {
      const r = luck(11);
      let p = 40;
      return {
        data: Array.from({ length: 30 }, (_, i) => {
          const open = p;
          p = Math.round((p + bell(r) * 7) * 10) / 10;
          return {
            label: String(i + 1),
            open,
            close: p,
            high: Math.max(open, p) + Math.round(r() * 40) / 10,
            low: Math.min(open, p) - Math.round(r() * 40) / 10,
          };
        }),
        options: { title: "Price of squid", height: 16 },
      };
    },
    ["candles"],
  ),
  kind(
    "pie",
    "parts of a whole",
    "items",
    "glyphcharts pie Rice=31 Trees=24 Beach=14",
    g.pie,
    () => ({ data: bait, options: { title: "What works as bait", height: 15 } }),
  ),
  kind(
    "donut",
    "the same, with room in the middle",
    "items",
    "glyphcharts donut Rice=31 Trees=24 Beach=14",
    g.donut,
    () => ({
      data: bait,
      options: { title: "What works as bait", center: "1,204\nfish", height: 15 },
    }),
    ["doughnut"],
  ),
  kind(
    "rose",
    "petals around a compass",
    "items",
    "glyphcharts rose N=12 E=22 S=14 W=26",
    g.rose,
    () => ({
      data: { N: 12, NE: 31, E: 22, SE: 9, S: 14, SW: 38, W: 26, NW: 8 },
      options: { title: "Wind", note: "days", height: 19 },
    }),
  ),
  kind(
    "radar",
    "one shape across many measures",
    "table",
    "glyphcharts radar Sweet=8 Salty=5 Warm=9",
    g.radar,
    () => ({
      data: { Sweet: 8, Salty: 5, Warm: 9, Loud: 4, Late: 6, Crowded: 7 },
      options: { title: "Night market, tasted", height: 18 },
    }),
  ),
  kind(
    "waffle",
    "a hundred squares",
    "items",
    "glyphcharts waffle Rice=31 Trees=24 Beach=45",
    g.waffle,
    () => ({
      data: { Rice: 31, Trees: 24, Beach: 14, Houses: 9, Goats: 22 },
      options: { title: "The island by use" },
    }),
  ),
  kind(
    "treemap",
    "parts of a whole as fields",
    "items",
    "glyphcharts treemap Rice=31 Trees=24 Beach=14",
    g.treemap,
    () => ({
      data: {
        Rice: 31,
        Trees: 24,
        Beach: 14,
        Houses: 9,
        Goats: 8,
        Road: 5,
        Temple: 4,
        Football: 5,
      },
      options: { title: "The island by use", unit: "%", height: 17 },
    }),
  ),
  kind(
    "venn",
    "what two or three groups share",
    "json",
    `glyphcharts venn --json '{"sets":[{"label":"A","size":9},{"label":"B","size":7}],"overlaps":[{"sets":[0,1],"size":3}]}'`,
    g.venn,
    () => ({
      data: {
        sets: [
          { label: "Own a boat", size: 60 },
          { label: "Can swim", size: 72 },
          { label: "Admit it", size: 40 },
        ],
        overlaps: [
          { sets: [0, 1], size: 28 },
          { sets: [1, 2], size: 18 },
          { sets: [0, 2], size: 16 },
          { sets: [0, 1, 2], size: 9 },
        ],
      },
      options: { title: "Boat owners", height: 19 },
    }),
  ),
  kind(
    "funnel",
    "how many are left after each step",
    "items",
    "glyphcharts funnel Came=84 Wet=41 Swam=17",
    g.funnel,
    () => ({
      data: { "Said they'd swim": 120, "Came to the beach": 84, "Got wet": 41, Swam: 17 },
      options: { title: "The New Year swim" },
    }),
  ),
  kind(
    "sankey",
    "where things go",
    "links",
    "echo 'Net,Market,40' | glyphcharts sankey",
    g.sankey,
    () => ({
      data: [
        ["Net", "Market", 40],
        ["Net", "Home", 14],
        ["Line", "Home", 18],
        ["Line", "Market", 6],
        ["Luck", "Home", 3],
        ["Market", "Dinner", 34],
        ["Market", "Cats", 12],
        ["Home", "Dinner", 26],
        ["Home", "Cats", 9],
      ] as const,
      options: { title: "Where the fish goes", unit: "kg", height: 18 },
    }),
  ),
  kind(
    "flow",
    "steps, questions and arrows",
    "text",
    "echo 'Windy? -> Stay: yes' | glyphcharts flow",
    g.flow,
    () => ({ data: ferry, options: { title: "Should the ferry sail" } }),
  ),
  kind(
    "org",
    "who answers to whom",
    "tree",
    "printf 'Mayor\\n  Harbor\\n  Cats\\n' | glyphcharts org",
    g.org,
    () => ({
      data: {
        label: "The mayor",
        children: [
          { label: "Harbor", note: "4 people", children: [{ label: "Boats" }, { label: "Ropes" }] },
          {
            label: "Market",
            note: "2 people",
            children: [{ label: "Stalls" }, { label: "Lights" }],
          },
          { label: "Cats", note: "0 people" },
        ],
      },
      options: { title: "Who runs it" },
    }),
    ["tree"],
  ),
  kind(
    "network",
    "things and the ties between them",
    "links",
    "echo 'Ann,Bo' | glyphcharts network",
    g.network,
    () => ({ data: WAVES, options: { title: "Who waves to whom", height: 19 } }),
  ),
  kind(
    "gantt",
    "what happens when",
    "spans",
    "echo 'Paint,2026-01-10,2026-03-20' | glyphcharts gantt",
    g.gantt,
    () => ({
      data: [
        { label: "Paint the pier", start: "2026-01-10", end: "2026-03-20" },
        { label: "Wait for paint", start: "2026-03-20", end: "2026-05-05", done: 0.6 },
        { label: "Boat race", start: "2026-05-16" },
        { label: "Monsoon", start: "2026-06-01", end: "2026-10-15" },
        { label: "Paint it again", start: "2026-10-20", end: "2026-12-18", done: 0.2 },
      ],
      options: { title: "The year in jobs", now: "2026-08-01" },
    }),
    ["timeline"],
  ),
  kind("gauge", "one reading on a dial", "number", "glyphcharts gauge 72", g.gauge, () => ({
    data: 1013,
    options: {
      title: "Barometer",
      min: 960,
      max: 1050,
      unit: "hPa",
      marks: ["Storm", "Rain", "Change", "Fair", "Dry"],
      height: 15,
      width: 48,
    },
  })),
  kind(
    "kpi",
    "one number, large",
    "number",
    "glyphcharts kpi 212 --label People",
    g.kpi,
    () => ({
      data: 212,
      options: {
        label: "People, counted twice",
        previous: 209,
        trend: [204, 205, 203, 207, 209, 208, 209, 212],
        width: 40,
      },
    }),
    ["number"],
  ),
  kind(
    "spark",
    "a chart the height of a word",
    "numbers",
    "glyphcharts spark 3 5 4 8 7 12",
    (data: readonly number[], o?: Options) => {
      const t = g.spark(data, { width: o?.width, charset: o?.charset });
      const grid = new g.Grid(Math.max(1, [...t].length), 1);
      grid.text(0, 0, t, { shade: 4, role: "mark" });
      return grid;
    },
    () => ({ data: Object.values(rain) }),
    ["sparkline"],
  ),
  kind(
    "surface",
    "a landscape of numbers",
    "matrix",
    "cat heights.csv | glyphcharts surface --spin",
    g.surface,
    () => ({ data: ripple, options: { title: "One stone, dropped", height: 25, turn: 30 } }),
  ),
  kind(
    "torus",
    "a donut chart that is a donut",
    "items",
    "glyphcharts torus Shrimp=41 Bread=26 Squid=17 --spin",
    g.torus,
    () => ({ data: bait, options: { title: "What works as bait, actual size", height: 21 } }),
  ),
  kind(
    "moon",
    "the moon at a point in its month",
    "number",
    "glyphcharts moon 0.36",
    g.moon,
    () => ({ data: 0.36, options: { width: 26, height: 13 } }),
  ),
  kind(
    "banner",
    "large letters",
    "words",
    "glyphcharts banner High tide",
    (d: string, o?: Options) => g.banner(d, o),
    () => ({ data: "High tide", options: { height: 3 } }),
    ["big"],
  ),
];

export const findKind = (name: string) => {
  const key = name.toLowerCase();
  return KINDS.find((k) => k.name.toLowerCase() === key || k.also?.includes(key));
};
