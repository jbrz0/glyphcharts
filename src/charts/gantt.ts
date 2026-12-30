import { AXIS, begin, LABEL, LIT, type Options, widest, xRule } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { extent, fitScale, spread } from "../core/scale.ts";
import { clean, widthOf } from "../core/text.ts";
import { leader } from "./bar.ts";

type When = number | string | Date;
export type Span = {
  label: string;
  start: When;
  /** Leave it out for a single moment. */
  end?: When;
  /** Share done, 0 to 1. */
  done?: number;
};
export type GanttOptions = Options & {
  /** Draws a line at this moment. */ now?: When;
  /** Names a position on a plain number axis. */ tick?: (value: number) => string;
};

const DAY = 86400000;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const isDate = (v: When | undefined) =>
  v instanceof Date || (typeof v === "string" && !Number.isFinite(Number(v)));
const num = (v: When) =>
  v instanceof Date
    ? v.getTime()
    : typeof v === "number"
      ? v
      : Number.isFinite(Number(v))
        ? Number(v)
        : Date.parse(v);

/** What happens when: a bar from start to end on each row. */
export function gantt(data: readonly Span[], options: GanttOptions = {}): Grid {
  const n = data.length;
  const f = begin(options, 72, n * 2 + 1 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs, area } = f;
  if (!n) return grid;
  const labels = data.map((d) => clean(d.label));
  const labelW = Math.min(widest(labels), Math.max(3, Math.floor(area.w * 0.32)));
  const x0 = labelW + 2;
  const w = Math.max(2, area.w - x0);
  const dates = isDate(data[0]!.start);
  const spans = data.map((d) => ({
    a: num(d.start),
    b: d.end === undefined ? num(d.start) : num(d.end),
  }));
  const [lo, hi] = extent(spans.flatMap((s) => [s.a, s.b]));
  let at: (v: number) => number;
  let ticks: { at: number; text: string }[];
  const say = (v: number) => {
    if (!dates) return options.tick?.(v) ?? f.say(v);
    const d = new Date(v);
    return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  };
  if (dates) {
    at = (v) => ((v - lo) / (hi - lo || 1)) * (w - 1);
    const months = (hi - lo) / DAY > 62;
    ticks = [];
    const d = new Date(lo);
    if (months) {
      for (let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); t <= hi;) {
        const c = new Date(t);
        if (t >= lo) ticks.push({ at: at(t), text: MONTHS[c.getUTCMonth()]! });
        t = Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1);
      }
    } else {
      const step = [1, 2, 7, 14].find((s) => ((hi - lo) / DAY / s) * 8 <= w) ?? 14;
      for (let t = Math.ceil(lo / DAY) * DAY; t <= hi; t += step * DAY)
        ticks.push({ at: at(t), text: say(t) });
    }
  } else {
    const wide = options.tick ? Math.max(widthOf(options.tick(lo)), widthOf(options.tick(hi))) : 4;
    const scale = fitScale(lo, hi, w, { gap: Math.max(8, wide + 4), least: wide + 2 });
    at = scale.at;
    ticks = scale.ticks.map((t) => ({
      at: t.at,
      text: options.tick?.(t.value) ?? scale.format(t.value),
    }));
  }
  const roomy = area.h - 1 >= n * 2;
  const step = roomy ? 2 : 1;
  const foot = area.y + Math.min(area.h - 2, n * step);
  const names = spread(
    ticks.map((t) => t.text),
    ticks.map((t) => t.at),
    w,
    { measure: widthOf },
  );
  for (const l of names)
    for (let y = area.y; y < foot; y++)
      grid.set(x0 + Math.round(ticks[l.index]!.at), y, cs.guideV, { shade: 0, role: "grid" });
  xRule(
    f,
    x0,
    foot,
    w,
    names.map((l) => ticks[l.index]!.at),
    false,
  );
  for (const l of names) grid.text(x0 + l.x, foot + 1, l.text, LABEL);
  data.forEach((d, i) => {
    const y = area.y + i * step;
    if (y >= foot) return;
    const s = spans[i]!;
    const one = s.a === s.b;
    const id = grid.datum({
      label: d.label,
      value: s.b - s.a,
      text: `${labels[i]}: ${say(s.a)}${one ? "" : ` to ${say(s.b)}`}`,
    });
    grid.zone(0, y, area.w, step, id);
    leader(f, y, labelW, labels[i]!, id);
    const a = Math.max(0, Math.min(w - 1, Math.round(at(s.a))));
    const b = Math.max(a + 1, Math.min(w, Math.round(at(s.b)) + 1));
    if (one) grid.set(x0 + a, y, cs.ascii ? "*" : "◆", { shade: 4, role: "mark", datum: id });
    else {
      const done =
        d.done === undefined ? b - a : Math.round((b - a) * Math.max(0, Math.min(1, d.done)));
      grid.fill(x0 + a, y, done, 1, cs.right[8]!, { shade: 4, role: "fill", series: 0, datum: id });
      grid.fill(x0 + a + done, y, b - a - done, 1, cs.name === "box" ? "╌" : cs.tones[2]!, {
        shade: 2,
        role: "fill",
        series: 1,
        datum: id,
      });
    }
  });
  if (options.now !== undefined) {
    const x = x0 + Math.round(at(num(options.now)));
    if (x >= x0 && x < x0 + w)
      for (let y = area.y; y <= foot; y++)
        if (grid.role(x, y) !== "fill") grid.set(x, y, cs.ruleV, { ...AXIS, shade: 3 });
  }
  const d = grid.data[f.lit];
  if (d) {
    grid.light(f.lit);
    const text = f.fit(d.text.slice(d.text.indexOf(": ") + 2), w);
    const b = Math.round(at(spans[f.lit]!.b)) + 2;
    const y = area.y + f.lit * step;
    const x =
      b + widthOf(text) <= w
        ? x0 + b
        : Math.max(x0, x0 + Math.round(at(spans[f.lit]!.a)) - 1 - widthOf(text));
    if (y < foot) grid.text(x, y, text, LIT);
  }
  return grid;
}
