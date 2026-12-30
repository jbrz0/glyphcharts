/**
 * Boxes that would each like to sit at `want` (their centers), kept in order
 * and `gap` apart, moved as little as possible. Neighbours that would overlap
 * are pooled and share the difference.
 */
export function settle(want: readonly number[], sizes: readonly number[], gap: number): number[] {
  const n = want.length;
  const offset: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    offset.push(run + sizes[i]! / 2);
    run += sizes[i]! + gap;
  }
  const pools: { sum: number; n: number }[] = [];
  for (let i = 0; i < n; i++) {
    let pool = { sum: want[i]! - offset[i]!, n: 1 };
    while (pools.length && pools.at(-1)!.sum / pools.at(-1)!.n > pool.sum / pool.n) {
      const last = pools.pop()!;
      pool = { sum: pool.sum + last.sum, n: pool.n + last.n };
    }
    pools.push(pool);
  }
  const out: number[] = [];
  for (const p of pools) for (let k = 0; k < p.n; k++) out.push(p.sum / p.n + offset[out.length]!);
  return out;
}
