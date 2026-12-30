import { begin, type Options, VALUE, widest } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { clean, widthOf } from "../core/text.ts";
import { across, leader } from "./bar.ts";

export type Bullet = {
  label: string;
  value: number;
  /** The mark to reach. */
  target?: number;
  /** Where poor, fair and good end. Up to three, smallest first. */
  ranges?: readonly number[];
  max?: number;
};

/** A measure against its target, on a ground that says what is good. */
export function bullet(data: readonly Bullet[], options: Options = {}): Grid {
  const n = data.length;
  const f = begin(options, 64, n * 2 - 1 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs, area } = f;
  if (!n) return grid;
  const labels = data.map((d) => clean(d.label));
  const labelW = Math.min(widest(labels), Math.max(3, Math.floor(area.w * 0.34)));
  const texts = data.map(
    (d) => f.say(d.value) + (d.target === undefined ? "" : ` / ${f.say(d.target)}`),
  );
  const valueW = widest(texts) + 1;
  const room = Math.max(3, area.w - labelW - 1 - valueW);
  const gap = n * 2 - 1 <= area.h ? 1 : 0;
  data.forEach((d, i) => {
    const y = area.y + i * (1 + gap);
    if (y >= area.y + area.h) return;
    const top = d.max ?? Math.max(d.value, d.target ?? 0, ...(d.ranges ?? []), 1e-9);
    const id = grid.datum({
      label: d.label,
      value: d.value,
      text: `${labels[i]} ${f.say(d.value)}${d.target === undefined ? "" : `, target ${f.say(d.target)}`}`,
    });
    grid.zone(0, y, area.w, 1 + gap, id);
    leader(f, y, labelW, labels[i]!, id);
    const x = labelW + 1;
    const at = (v: number) => Math.max(0, Math.min(room, (v / top) * room));
    const ground = [...(d.ranges ?? [])].sort((a, b) => a - b);
    const tones = [cs.tones[1]!, cs.tones[2]!, cs.ascii ? "." : "·"];
    let from = 0;
    ground.forEach((r, k) => {
      const to = Math.round(at(r));
      grid.fill(x + from, y, to - from, 1, tones[Math.min(2, k + 3 - ground.length)]!, {
        shade: k ? 0 : 1,
        role: "axis",
        datum: id,
      });
      from = to;
    });
    across(f, x, y, at(d.value), { shade: 4, role: "fill", series: 0, datum: id });
    if (d.target !== undefined)
      grid.set(x + Math.min(room - 1, Math.round(at(d.target))), y, cs.ascii ? "|" : "┃", {
        shade: 4,
        role: "value",
        datum: id,
      });
    grid.text(area.w - widthOf(texts[i]!), y, texts[i]!, { ...VALUE, datum: id });
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
