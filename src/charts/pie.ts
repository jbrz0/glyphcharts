import { items, type ItemsInput } from "../core/data.ts";
import { begin, type Frame, LABEL, type Options, TITLE, VALUE, widest } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { fillRegions, type Region, swatch } from "../core/regions.ts";
import { separate } from "../core/scale.ts";
import { widthOf } from "../core/text.ts";

export type PieOptions = Options & {
  /** Size of the hole, 0 to 0.9. */
  hole?: number;
  /** What to say in the hole. The total, unless you set it. */
  center?: string;
  /** Print shares ("41%") or the values themselves. */
  show?: "share" | "value";
};

const SHADES: readonly Shade[] = [4, 2, 3, 2, 3, 1];

/** Slices of a whole, clockwise from the top. */
export function pie(data: ItemsInput, options: PieOptions = {}): Grid {
  const list = items(data).filter((d) => d.value > 0);
  const f = begin(options, 56, 16);
  const { grid, area } = f;
  const total = list.reduce((t, d) => t + d.value, 0);
  if (!total) return grid;
  let sum = 0;
  const slices = list.map((d, i) => {
    const from = sum / total;
    sum += d.value;
    const share = `${Math.round((d.value / total) * 100)}%`;
    const id = grid.datum({
      label: d.label,
      value: d.value,
      text: `${d.label} ${options.show === "value" ? f.say(d.value) : share}`,
    });
    const region: Region = {
      texture: i,
      style: { shade: SHADES[i % 6]!, role: "fill", series: i, datum: id },
    };
    return {
      ...d,
      id,
      from,
      to: sum / total,
      say: options.show === "value" ? f.say(d.value) : share,
      region,
    };
  });

  // Names stand around the pie when there is room, and make a list beside or below it when not
  const nameW = Math.min(18, widest(slices.map((s) => `${s.label} ${s.say}`)));
  const around = area.w - 2 * (nameW + 3) >= Math.min(area.h * 2, 14) && slices.length <= area.h;
  const beside =
    !around && area.w - nameW - 6 >= Math.min(area.h * 2, 12) && slices.length <= area.h;
  const below = !around && !beside ? Math.min(slices.length, Math.max(0, area.h - 5)) : 0;
  const h = Math.max(1, area.h - (below ? below + 1 : 0));
  const wide = around ? area.w - 2 * (nameW + 3) : beside ? area.w - nameW - 6 : area.w;
  const r = Math.max(1, Math.min(h * 2, wide)) - 0.5;
  const boxW = Math.min(area.w, Math.ceil(r) + 1);
  const x0 = beside ? 0 : Math.floor((area.w - boxW) / 2);
  const [cx, cy] = [boxW - 0.5, h * 2 - 0.5];
  const hole = Math.max(0, Math.min(0.9, options.hole ?? 0));

  fillRegions(
    f,
    { x: x0, y: area.y, w: boxW, h },
    (x, y) => {
      const [dx, dy] = [x - cx, y - cy];
      const d = Math.hypot(dx, dy);
      if (d > r || d < hole * r) return -1;
      const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
      const k = slices.findIndex((s) => turn >= s.from && turn < s.to);
      if (k < 0 || slices.length === 1) return k;
      // A gap of about a dot between slices
      const near = Math.min(turn - slices[k]!.from, slices[k]!.to - turn) * Math.PI * 2;
      return near < 1 && Math.sin(near) * d < 0.62 ? -1 : k;
    },
    slices.map((s) => s.region),
  );

  if (around) names(f, slices, { x0, w: boxW, y0: area.y, h, r, cx, cy, nameW });
  else if (beside) {
    const step = slices.length * 2 - 1 <= area.h ? 2 : 1;
    const top = area.y + ((area.h - (slices.length * step - (step - 1))) >> 1);
    slices.forEach((s, i) => key(f, boxW + 3, top + i * step, nameW, s));
  } else
    slices
      .slice(0, below)
      .forEach((s, i) =>
        key(f, Math.max(0, (area.w - nameW - 2) >> 1), area.y + h + 1 + i, area.w - 2, s),
      );

  const inner = Math.floor(hole * r * 0.9);
  if (hole > 0 && inner >= 4) {
    const [big, small] = (options.center ?? `${f.say(total)}\ntotal`).split("\n");
    const mid = area.y + Math.floor(cy / 4);
    const at = (t: string) => x0 + Math.round((cx + 0.5) / 2 - widthOf(t) / 2);
    const a = f.fit(big ?? "", inner);
    grid.text(at(a), mid, a, TITLE);
    if (small && h > 7) grid.text(at(f.fit(small, inner)), mid + 1, f.fit(small, inner), LABEL);
  }
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}

export const donut = (data: ItemsInput, options: PieOptions = {}) =>
  pie(data, { hole: 0.58, ...options });

type Slice = { label: string; say: string; id: number; from: number; to: number; region: Region };

function key(f: Frame, x: number, y: number, w: number, s: Slice) {
  f.grid.zone(x, y, w + 2, 1, s.id);
  f.grid.set(x, y, swatch(f, s.region.texture), s.region.style);
  const name = f.fit(s.label, w - widthOf(s.say) - 1);
  f.grid.text(x + 2, y, name, { ...LABEL, shade: 3, datum: s.id });
  f.grid.text(x + 3 + widthOf(name), y, s.say, { ...VALUE, shade: 2, datum: s.id });
}

/** Names left and right at the height of their slice, joined to it by a short line. */
function names(
  f: Frame,
  slices: readonly Slice[],
  at: {
    x0: number;
    w: number;
    y0: number;
    h: number;
    r: number;
    cx: number;
    cy: number;
    nameW: number;
  },
) {
  const { grid, cs } = f;
  for (const right of [true, false]) {
    const mine = slices.filter((s) => (s.from + s.to) / 2 < 0.5 === right);
    if (!mine.length) continue;
    const rows = separate(
      mine.map((s) => (at.cy - Math.cos((s.from + s.to) * Math.PI) * at.r * 0.92) / 4),
      1,
      0,
      at.h - 1,
    );
    mine.forEach((s, i) => {
      const row = rows[i]!;
      const dy = row * 4 + 1.5 - at.cy;
      const reach = Math.sqrt(Math.max(0, at.r ** 2 - dy * dy)) / 2;
      const mid = at.x0 + (at.cx + 0.5) / 2;
      const text = `${f.fit(s.label, at.nameW - widthOf(s.say) - 1)} ${s.say}`;
      const edge = right ? Math.ceil(mid + reach) : Math.floor(mid - reach) - 1;
      const x = right ? at.x0 + at.w + 2 : at.x0 - 3 - widthOf(text) + 1;
      const [a, b] = right ? [edge + 1, x - 2] : [x + widthOf(text) + 1, edge - 1];
      for (let c = a; c <= b; c++)
        if (grid.at(c, at.y0 + row) === " ")
          grid.set(c, at.y0 + row, cs.ascii ? "-" : "─", { shade: 1, role: "axis" });
      grid.zone(x, at.y0 + row, widthOf(text), 1, s.id);
      const name = text.slice(0, text.length - s.say.length - 1);
      grid.text(x, at.y0 + row, name, { ...LABEL, shade: 3, datum: s.id });
      grid.text(x + widthOf(name) + 1, at.y0 + row, s.say, { ...VALUE, shade: 2, datum: s.id });
    });
  }
}
