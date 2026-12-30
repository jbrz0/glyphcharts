import { items, type ItemsInput } from "../core/data.ts";
import { begin, LABEL, type Options, VALUE, widest } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { widthOf } from "../core/text.ts";

/** How many are left after each step. */
export function funnel(data: ItemsInput, options: Options = {}): Grid {
  const list = items(data);
  const n = list.length;
  const f = begin(options, 64, n * 3 - 1 + (options.title ? 2 : 0) + (options.caption ? 2 : 0));
  const { grid, cs, area } = f;
  if (!n) return grid;
  const first = Math.max(...list.map((d) => d.value || 0)) || 1;
  const nameW = Math.min(widest(list.map((d) => d.label)), Math.floor(area.w * 0.3));
  const says = list.map((d) => f.say(d.value));
  const shares = list.map((d) =>
    Number.isFinite(d.value) ? `${Math.round((d.value / first) * 100)}%` : "",
  );
  const roomy = area.w >= nameW + widest(says) + 24;
  const tail = widest(says) + (roomy ? 6 : 0);
  const x0 = nameW + 1;
  let w = Math.max(3, area.w - x0 - tail - 2);
  if (w % 2 === 0) w--;
  const each = Math.max(1, Math.min(5, Math.floor((area.h + 1) / n)));
  const half = list.map((d) => ((d.value || 0) / first) * (w / 2));
  const mid = x0 + (w >> 1);
  const box = cs.name === "box";
  const tones = box
    ? ["│", "│", "│", "│"]
    : cs.name === "auto"
      ? ["█", "█", "█", "█"]
      : [cs.tones[0]!];
  list.forEach((d, i) => {
    const y = area.y + i * each;
    const id = grid.datum({
      label: d.label,
      value: d.value,
      text: `${d.label} ${says[i]}, ${shares[i]}`,
    });
    grid.zone(0, y, area.w, each, id);
    const solid = Math.max(1, Math.ceil(each / 2));
    const next = half[i + 1] ?? half[i]!;
    for (let j = 0; j < each; j++) {
      const taper = j >= solid;
      if (taper && i === n - 1) break;
      const t = taper ? (j - solid + 1) / (each - solid + 1) : 0;
      const r = half[i]! + (next - half[i]!) * t;
      const shade = (taper ? 1 : 4 - Math.min(2, Math.floor(i / Math.max(1, n / 3)))) as Shade;
      for (let c = 0; c < w; c++) {
        const d2 = Math.abs(x0 + c - mid);
        const cover = r + 0.5 - d2;
        if (cover <= 0.25 && !(d2 === 0 && !taper)) continue;
        const side = x0 + c < mid;
        // The ends are drawn to half a cell where the hand has halves
        const part = cover < 0.75 && d2 > 0;
        let char = taper
          ? box
            ? "·"
            : cs.ascii
              ? ":"
              : cs.name === "braille"
                ? "⢕"
                : "░"
          : tones[0]!;
        if (part)
          char =
            cs.ascii || taper || box
              ? " "
              : cs.name === "braille"
                ? side
                  ? "⢸"
                  : "⡇"
                : side
                  ? "▐"
                  : "▌";
        if (char !== " ")
          grid.set(x0 + c, y + j, char, { shade, role: "fill", series: 0, datum: id });
      }
    }
    const row = y + ((solid - 1) >> 1);
    grid.text(0, row, f.fit(d.label, nameW), { ...LABEL, shade: 3, datum: id });
    grid.text(area.w - tail + widest(says) - widthOf(says[i]!), row, says[i]!, {
      ...VALUE,
      datum: id,
    });
    if (roomy) grid.text(area.w - widthOf(shares[i]!), row, shares[i]!, { ...LABEL, datum: id });
  });
  if (f.lit >= 0) grid.light(f.lit);
  return grid;
}
