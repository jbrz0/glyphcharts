import { clean } from "./text.ts";

export type Item = { label: string; value: number };

/** One number per label, in whichever form you have it. */
export type ItemsInput =
  | readonly number[]
  | readonly Item[]
  | readonly (readonly [string, number])[]
  | Readonly<Record<string, number>>;

export type Table = { labels: string[]; series: { name: string; values: number[] }[] };

/** Several numbers per label. */
export type TableInput =
  | ItemsInput
  | readonly (readonly number[])[]
  | Readonly<Record<string, readonly number[]>>
  | { labels?: readonly string[]; series: readonly { name?: string; values: readonly number[] }[] };

/** Anything that can't be drawn to scale, infinity included, counts as missing. */
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : v === null || v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : NaN;
};

export function items(data: ItemsInput): Item[] {
  if (!data) return [];
  if (!Array.isArray(data))
    return Object.entries(data).map(([label, value]) => ({
      label: clean(label),
      value: num(value),
    }));
  return (data as readonly unknown[]).map((d, i) => {
    if (Array.isArray(d)) return { label: clean(d[0]), value: num(d[1]) };
    if (d && typeof d === "object")
      return { label: clean((d as Item).label), value: num((d as Item).value) };
    return { label: String(i + 1), value: num(d) };
  });
}

export function table(data: TableInput): Table {
  if (!data) return { labels: [], series: [] };
  if (!Array.isArray(data) && "series" in data && Array.isArray(data.series)) {
    const series = data.series.map((s, i) => ({
      name: clean(s.name ?? `Series ${i + 1}`),
      values: s.values.map(num),
    }));
    const n = Math.max(0, ...series.map((s) => s.values.length));
    const labels = Array.from({ length: n }, (_, i) =>
      clean((data.labels as string[] | undefined)?.[i] ?? String(i + 1)),
    );
    return { labels, series };
  }
  const many = Array.isArray(data)
    ? data.length > 0 && data.every((d) => Array.isArray(d) && typeof d[0] !== "string")
    : Object.values(data).every((d) => Array.isArray(d)) && Object.keys(data).length > 0;
  if (many) {
    const entries = Array.isArray(data)
      ? (data as unknown as number[][]).map((values, i) => [`Series ${i + 1}`, values] as const)
      : Object.entries(data as Record<string, number[]>);
    return table({ series: entries.map(([name, values]) => ({ name, values })) });
  }
  const list = items(data as ItemsInput);
  return {
    labels: list.map((d) => d.label),
    series: [{ name: "", values: list.map((d) => d.value) }],
  };
}
