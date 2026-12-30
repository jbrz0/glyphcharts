import { begin, LABEL, LIT, type Options, VALUE } from "../core/frame.ts";
import type { Grid, Shade } from "../core/grid.ts";
import { fillRegions } from "../core/regions.ts";
import { clean, widthOf, wrap } from "../core/text.ts";

export type VennInput = {
  /** Two or three sets with their full sizes. */
  sets: readonly { label: string; size: number }[];
  /** How many two sets share, as positions in `sets`. */
  overlaps?: readonly { sets: readonly number[]; size: number; label?: string }[];
};

/** The area two circles share. */
function lens(a: number, b: number, d: number) {
  if (d >= a + b) return 0;
  if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const p = a * a * Math.acos((d * d + a * a - b * b) / (2 * d * a));
  const q = b * b * Math.acos((d * d + b * b - a * a) / (2 * d * b));
  return p + q - 0.5 * Math.sqrt((-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b));
}
function apart(a: number, b: number, shared: number) {
  let [lo, hi] = [Math.abs(a - b), a + b];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (lens(a, b, m) > shared) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** Circles sized by their sets and set apart by what they share. */
export function venn(data: VennInput, options: Options = {}): Grid {
  const f = begin(options, 56, 18);
  const { grid, cs, area } = f;
  const sets = data.sets
    .slice(0, 3)
    .map((s) => ({ label: clean(s.label), size: Math.max(0, s.size) }));
  const n = sets.length;
  if (!n) return grid;
  const shared = (...ids: number[]) =>
    data.overlaps?.find(
      (o) => o.sets.length === ids.length && ids.every((i) => o.sets.includes(i)),
    );
  const r = sets.map((s) => Math.sqrt(s.size / Math.PI) || 0.1);
  const d = (i: number, j: number) => apart(r[i]!, r[j]!, shared(i, j)?.size ?? 0);
  const at: [number, number][] = [[0, 0]];
  if (n > 1) at.push([d(0, 1), 0]);
  if (n > 2) {
    const [a, b, c] = [d(0, 1) || 1e-6, d(0, 2), d(1, 2)];
    const x = (a * a + b * b - c * c) / (2 * a);
    at.push([x, Math.sqrt(Math.max(0, b * b - x * x))]);
  }
  // Names go above the first two and below the third
  const head = 1;
  const foot = n > 2 ? 1 : 0;
  const box = { x: 0, y: area.y + head, w: area.w, h: Math.max(1, area.h - head - foot) };
  const left = Math.min(...at.map((p, i) => p[0] - r[i]!));
  const right = Math.max(...at.map((p, i) => p[0] + r[i]!));
  const top = Math.min(...at.map((p, i) => p[1] - r[i]!));
  const low = Math.max(...at.map((p, i) => p[1] + r[i]!));
  const scale = Math.min((box.w * 2 - 1) / (right - left), (box.h * 4 - 1) / (low - top));
  const [ox, oy] = [
    box.w - 0.5 - ((left + right) / 2) * scale,
    box.h * 2 - 0.5 - ((top + low) / 2) * scale,
  ];
  const c = at.map((p, i) => ({ x: ox + p[0] * scale, y: oy + p[1] * scale, r: r[i]! * scale }));
  const inSet = (x: number, y: number) =>
    c.reduce((m, q, i) => m | (Math.hypot(x - q.x, y - q.y) <= q.r ? 1 << i : 0), 0);

  const regions: {
    mask: number;
    id: number;
    texture: number;
    shade: Shade;
    text: string;
    size?: number;
  }[] = [];
  const names = (mask: number) => sets.filter((_, i) => (mask >> i) & 1).map((s) => s.label);
  const exactly = (mask: number) => {
    // Sizes as given count everyone in a set, so take away what overlaps
    let sum = 0;
    for (let m = mask; m < 1 << n; m++) {
      if ((m & mask) !== mask) continue;
      const ids = [0, 1, 2].filter((i) => (m >> i) & 1);
      const size = ids.length === 1 ? sets[ids[0]!]!.size : (shared(...ids)?.size ?? 0);
      const bits = (v: number) => [0, 1, 2].filter((i) => (v >> i) & 1).length;
      sum += ((bits(m) - bits(mask)) % 2 ? -1 : 1) * size;
    }
    return Math.max(0, sum);
  };
  const textures = cs.line === "box" ? [2, 4, 1] : [1, 5, 3];
  for (let mask = 1; mask < 1 << n; mask++) {
    const count = [0, 1, 2].filter((i) => (mask >> i) & 1).length;
    const size = exactly(mask);
    const text = `${count > 1 ? (count === n && n > 2 ? "All three" : names(mask).join(" and ")) : `Only ${names(mask)[0]}`}: ${f.say(size)}`;
    const id = grid.datum({ label: names(mask).join(" and "), value: size, text });
    regions.push({
      mask,
      id,
      texture: count === 1 ? textures[Math.log2(mask)]! : count === 2 ? 4 : 0,
      shade: count === 1 ? 2 : count === 2 ? 3 : 4,
      text,
      size,
    });
  }
  if (cs.line === "box")
    for (const q of regions) if (q.texture === 4 && q.mask !== 2) q.texture = 3;
  fillRegions(
    f,
    box,
    (x, y) => inSet(x, y) - 1,
    regions.map((q) => ({
      texture: q.texture,
      style: {
        shade: q.shade,
        role: q.id === f.lit ? "highlight" : "fill",
        series: q.id,
        datum: q.id,
      },
    })),
  );

  // Each number sits as deep inside its region as it can
  for (const q of regions) {
    const text = f.say(q.size!);
    const w = widthOf(text);
    let best = { room: 0, x: 0, y: 0 };
    for (let y = 0; y < box.h; y++)
      for (let x = 0; x < box.w; x++) {
        const [px, py] = [x * 2 + 0.5, y * 4 + 1.5];
        if (inSet(px, py) !== q.mask) continue;
        const room = Math.min(
          ...c.map((k, i) =>
            (q.mask >> i) & 1
              ? k.r - Math.hypot(px - k.x, py - k.y)
              : Math.hypot(px - k.x, py - k.y) - k.r,
          ),
        );
        if (room > best.room + 0.2) best = { room, x, y };
      }
    if (best.room < w + 1) continue;
    const x = best.x - ((w - 1) >> 1);
    grid.fill(x - 1, box.y + best.y, w + 2, 1, " ", { datum: q.id });
    grid.text(x, box.y + best.y, text, q.id === f.lit ? LIT : { ...VALUE, shade: 4, datum: q.id });
  }
  sets.forEach((s, i) => {
    const q = c[i]!;
    const room = i < 2 && n > 1 ? Math.floor(area.w / 2) - 1 : area.w;
    const text = wrap(s.label, room, 1, cs.more)[0] ?? "";
    const w = widthOf(text);
    const mid = q.x / 2;
    const x =
      i === 0 && n > 1
        ? Math.min(mid - w / 2, area.w / 2 - 1 - w)
        : i === 1
          ? Math.max(mid - w / 2, area.w / 2 + 1)
          : mid - w / 2;
    const y =
      i < 2
        ? Math.max(area.y, box.y + Math.floor((q.y - q.r) / 4) - 1)
        : Math.min(area.y + area.h - 1, box.y + Math.floor((q.y + q.r) / 4) + 1);
    grid.text(Math.max(0, Math.min(area.w - w, Math.round(x))), y, text, { ...LABEL, shade: 3 });
  });
  return grid;
}
