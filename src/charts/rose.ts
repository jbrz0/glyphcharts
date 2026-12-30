import { items, type ItemsInput } from "../core/data.ts";
import { begin, LABEL, LIT, type Options, widest } from "../core/frame.ts";
import type { Grid } from "../core/grid.ts";
import { Raster } from "../core/raster.ts";
import { fillRegions } from "../core/regions.ts";
import { widthOf } from "../core/text.ts";

/** Petals around a compass, each as long as its value. First one points up, the rest go clockwise. */
export function rose(data: ItemsInput, options: Options = {}): Grid {
  const list = items(data);
  const f = begin(options, 44, 18);
  const { grid, cs, area } = f;
  const n = list.length;
  if (!n) return grid;
  const labels = list.map((d) => d.label);
  // Every other name when there are many: a compass with sixteen names is a crowd
  const every = n > 8 ? Math.ceil(n / 8) : 1;
  const side = Math.min(widest(labels.filter((_, i) => i % every === 0)), Math.floor(area.w / 4));
  const r = Math.max(2, Math.min((area.h - 2) * 2 - 1, area.w - side * 2 - 3));
  const [cx, cy] = [area.w - 0.5, area.h * 2 - 0.5];
  const max = Math.max(...list.map((d) => d.value || 0)) || 1;
  const web = new Raster(area.w, area.h);
  for (const k of r > 14 ? [0.5, 1] : [1]) web.circle(cx, cy, r * k, -1, k === 1 ? [1, 2] : [1, 3]);
  web.ink(
    grid,
    0,
    area.y,
    cs,
    { shade: 0, role: "grid" },
    { thin: true, hand: cs.ascii ? "ascii" : "braille" },
  );
  if (cs.ascii)
    for (let y = area.y; y < area.y + area.h; y++)
      for (let x = 0; x < area.w; x++) if (grid.at(x, y) !== " ") grid.set(x, y, ".");
  const ids = list.map((d) =>
    grid.datum({ label: d.label, value: d.value, text: `${d.label} ${f.say(d.value)}` }),
  );
  const petal = (x: number, y: number) => {
    const turn = ((Math.atan2(x - cx, cy - y) / (Math.PI * 2) + 1) % 1) * n;
    return {
      k: Math.round(turn) % n,
      off: Math.abs(turn - Math.round(turn)),
      d: Math.hypot(x - cx, y - cy),
    };
  };
  for (let y = 0; y < area.h; y++)
    for (let x = 0; x < area.w; x++) {
      const p = petal(x * 2 + 0.5, y * 4 + 1.5);
      if (p.d <= r + 3) grid.zone(x, area.y + y, 1, 1, ids[p.k]!);
    }
  const top = list.reduce((b, d, i) => ((d.value || 0) > (list[b]!.value || 0) ? i : b), 0);
  fillRegions(
    f,
    { x: 0, y: area.y, w: area.w, h: area.h },
    (x, y) => {
      const { k, off, d } = petal(x, y);
      // Area carries the value, so a petal twice the number isn't four times the ink
      if (d > Math.sqrt(Math.max(0, list[k]!.value || 0) / max) * r || d < 1.2) return -1;
      return (0.5 - off) * ((Math.PI * 2) / n) * d < 1 ? -1 : k;
    },
    list.map((_, i) => ({
      texture: i === top ? 0 : cs.line === "box" ? 2 : 4,
      style: { shade: i === top ? 4 : 2, role: "fill", series: i === top ? 0 : 1, datum: ids[i]! },
    })),
  );
  labels.forEach((label, i) => {
    const lit = f.lit === i;
    if (i % every && !lit) return;
    const a = (i / n) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const text = lit ? grid.data[i]!.text : f.fit(label, Math.max(2, side));
    const w = widthOf(text);
    const [x, y] = [(cx + s * r) / 2, (cy - c * r) / 4];
    const col =
      Math.abs(s) < 0.2
        ? Math.round((cx + 0.5) / 2 - w / 2)
        : s > 0
          ? Math.ceil(x) + 1
          : Math.floor(x) - w;
    const row = Math.abs(s) < 0.2 ? (c > 0 ? Math.floor(y) - 1 : Math.floor(y) + 1) : Math.floor(y);
    grid.text(
      Math.max(0, Math.min(area.w - w, col)),
      area.y + Math.max(0, Math.min(area.h - 1, row)),
      text,
      lit ? LIT : { ...LABEL, datum: ids[i]! },
    );
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
