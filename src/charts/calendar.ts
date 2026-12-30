import { begin, LABEL, LIT, type Options } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { extent } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";
import { heatShade, heatSteps } from "./heatmap.ts";

export type CalendarInput =
  | Readonly<Record<string, number>>
  | { /** ISO day of the first value. */ start: string; values: readonly number[] };
export type CalendarOptions = Options & {
  min?: number;
  max?: number;
  /** 0 for Sunday, 1 for Monday. */ weekStart?: 0 | 1;
};

const DAY = 86400000;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const DAYS = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** A year of days, weeks across and weekdays down. It folds in two or more when the page is narrow. */
export function calendar(data: CalendarInput, options: CalendarOptions = {}): Grid {
  const pairs: [number, number][] =
    "start" in data && typeof data.start === "string"
      ? (data as { start: string; values: readonly number[] }).values.map((v, i) => [
          time((data as { start: string }).start) + i * DAY,
          v,
        ])
      : Object.entries(data as Record<string, number>)
          .map(([k, v]) => [time(k), v] as [number, number])
          .filter(([t]) => Number.isFinite(t))
          .sort((a, b) => a[0] - b[0]);
  const first = options.weekStart ?? 1;
  const width = Math.max(1, Math.floor(options.width ?? 58));
  const labelW = width >= 24 ? 4 : 0;
  if (!pairs.length) return begin(options, 58, 9).grid;
  const weekday = (t: number) => (new Date(t).getUTCDay() - first + 7) % 7;
  const origin = pairs[0]![0] - weekday(pairs[0]![0]) * DAY;
  const weeks = Math.floor((pairs.at(-1)![0] - origin) / (7 * DAY)) + 1;
  const wide = weeks * 2 + labelW <= width ? 2 : 1;
  const per = Math.max(1, Math.floor((width - labelW) / wide));
  const folds = Math.ceil(weeks / per);
  // Folding into even parts beats one full row and a stub
  const each = Math.min(per, Math.ceil(weeks / folds));
  const f = begin(options, 58, folds * 9 - 1 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs, area } = f;
  const [lo, hi] = extent(pairs.map((p) => p[1]));
  const [min, max] = [options.min ?? lo, options.max ?? hi];
  const steps = heatSteps(cs.name);
  // Too short for the whole year: the latest part of it is the part to keep
  const kept = Math.max(1, Math.min(folds, Math.floor((area.h + 1) / 9)));
  for (let k = 0; k < kept; k++)
    if (labelW)
      for (const d of [0, 2, 4])
        grid.text(0, area.y + k * 9 + 1 + d, DAYS[(d + first) % 7]!, { ...LABEL, shade: 1 });
  let month = -1;
  let end = -9;
  for (const [t, v] of pairs) {
    const week = Math.floor((t - origin) / (7 * DAY));
    const fold = Math.floor(week / each) - (folds - kept);
    const x = labelW + (week % each) * wide;
    const y = area.y + fold * 9 + 1 + weekday(t);
    const date = new Date(t);
    const name = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
    const id = grid.datum({
      label: name,
      value: v,
      text: `${name}: ${Number.isFinite(v) ? f.say(v) : "no data"}`,
    });
    if (fold < 0) continue;
    if (Number.isFinite(v)) {
      const s =
        max > min ? Math.max(0, Math.min(5, Math.floor(((v - min) / (max - min)) * 5.999))) : 0;
      grid.fill(x, y, wide, 1, steps[s]!, { shade: heatShade(s), role: "fill", datum: id });
    }
    if (date.getUTCMonth() !== month && date.getUTCDate() <= 7) {
      month = date.getUTCMonth();
      const at = fold * 100000 + x;
      if (at >= end + 1 && x + 3 <= area.w) {
        grid.text(x, area.y + fold * 9, MONTHS[month]!, LABEL);
        end = at + 3;
      }
    }
  }
  const d = grid.data[f.lit];
  if (d) {
    grid.light(f.lit);
    const text = f.fit(d.text, area.w);
    grid.text(area.w - widthOf(text), options.title ? 0 : area.y, text, LIT);
  }
  return grid;
}
