export type Format = (value: number) => string;

const trim = (s: string) => (s.includes(".") ? s.replace(/\.?0+$/, "") : s);

const thousands = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A number as you would write it by hand: 1,250 or 0.35, and never 0.30000000000000004. */
export function plain(value: number): string {
  if (!Number.isFinite(value)) return "?";
  const size = Math.abs(value);
  if (size >= 1e12) return compact(value);
  const digits = size >= 100 || size === 0 ? (Number.isInteger(value) ? 0 : 1) : size >= 1 ? 2 : 3;
  const [whole = "0", part] = trim(size.toFixed(digits)).split(".");
  const text = thousands(whole) + (part ? `.${part}` : "");
  return value < 0 && text !== "0" ? `-${text}` : text;
}

const UNITS = [
  [1e12, "t"],
  [1e9, "b"],
  [1e6, "m"],
  [1e3, "k"],
] as const;

/** Short enough for an axis: 12.5k, 3m. */
export function compact(value: number): string {
  if (!Number.isFinite(value)) return "?";
  const size = Math.abs(value);
  for (const [at, unit] of UNITS)
    if (size >= at)
      return trim((value / at).toFixed(size / at >= 100 ? 0 : size / at >= 10 ? 1 : 2)) + unit;
  return plain(value);
}

/** One style for a whole axis, so the ticks read as a set. */
export function axisFormat(step: number, top: number): Format {
  const size = Math.max(Math.abs(top), Math.abs(step));
  if (size >= 10000) {
    const [at, unit] = UNITS.find(([u]) => size >= u && step >= u / 100) ?? [1, ""];
    if (at > 1) {
      const digits = Math.max(0, Math.min(2, -Math.floor(Math.log10(step / at) + 1e-9)));
      return (v) => (v === 0 ? "0" : (v / at).toFixed(digits) + unit);
    }
  }
  let digits = 0;
  while (digits < 6 && Math.abs(step * 10 ** digits - Math.round(step * 10 ** digits)) > 1e-6)
    digits++;
  return (v) => {
    const text = thousandsOf(Math.abs(v).toFixed(digits));
    return v < 0 && Number(v.toFixed(digits)) !== 0 ? `-${text}` : text;
  };
}

const thousandsOf = (s: string) => {
  const [whole = "0", part] = s.split(".");
  return thousands(whole) + (part ? `.${part}` : "");
};
