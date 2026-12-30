/** Turns what people type or pipe in into what each chart takes. */

export type Shape =
  | "table"
  | "pairs"
  | "items"
  | "numbers"
  | "number"
  | "samples"
  | "steps"
  | "bullets"
  | "gaps"
  | "points"
  | "heat"
  | "candles"
  | "links"
  | "spans"
  | "matrix"
  | "tree"
  | "text"
  | "words"
  | "json";

const isNumber = (s: string) => s.trim() !== "" && Number.isFinite(num(s));
/** "1,204", "$3", "41%" and "12 mm" are all numbers to a person. */
const num = (s: string) => {
  const t = s.trim();
  if (t === "") return NaN;
  const bare = t
    .replace(/^[$€£]/, "")
    .replace(/(?<=\d),(?=\d{3}\b)/g, "")
    .replace(/\s?(%|[a-z°]{1,3})$/i, "");
  // Number("") is 0, and "Jan" without its letters is ""
  return bare === "" ? NaN : Number(bare);
};

/** Rows of cells. Commas, tabs, semicolons, or plain spaces if there is none of those. */
export function rows(text: string): string[][] {
  const lines = text
    .replace(/^\ufeff/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const first = lines[0] ?? "";
  const cut = ["\t", ";", ","].find((c) => first.includes(c));
  if (!cut) return lines.map((l) => l.trim().split(/\s+/));
  // Quoted cells may hold the separator, a doubled quote or a new line
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const all = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < all.length; i++) {
    const c = all[i]!;
    if (quoted) {
      if (c === '"' && all[i + 1] === '"') cell += all[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) [quoted, cell] = [true, ""];
    else if (c === cut || c === "\n") {
      row.push(cell.trim());
      cell = "";
      if (c === "\n") {
        if (row.some(Boolean)) out.push(row);
        row = [];
      }
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) out.push(row);
  return out;
}

/** The names on top, if the first row has them. */
function headed(cells: string[][]): { head?: string[]; body: string[][] } {
  if (cells.length < 2) return { body: cells };
  const [first, ...rest] = cells as [string[], ...string[][]];
  const named = first.some(
    (c, i) => !isNumber(c) && rest.filter((r) => isNumber(r[i] ?? "")).length > rest.length / 2,
  );
  // Years on top of numbers look like numbers, but the corner is empty or a word
  const years =
    !isNumber(first[0] ?? "") &&
    first.slice(1).every(isNumber) &&
    !isNumber(rest[0]?.[0] ?? "") &&
    (first[0] === "" || first.slice(1).every((c) => /^(19|20)\d\d$/.test(c)));
  return named || years ? { head: first, body: rest } : { body: cells };
}

/** From words on the command line: `3 5 8`, or `Mon=3 Tue=5`. */
export function fromArgs(args: readonly string[], shape: Shape): unknown {
  if (shape === "words" || shape === "text") return args.join(" ");
  if (shape === "number") return wantNumber(args[0] ?? "");
  const pairs = args.map((a) => {
    const at = a.lastIndexOf("=");
    return at > 0
      ? ([a.slice(0, at), num(a.slice(at + 1))] as const)
      : ([undefined, num(a)] as const);
  });
  const bad = args.find((_, i) => !Number.isFinite(pairs[i]![1]));
  if (bad !== undefined) throw new Error(`"${bad}" is not a number. Write 3 5 8, or Mon=3 Tue=5.`);
  if (shape === "numbers") return pairs.map((p) => p[1]);
  const list = pairs.map(([label, value], i) => ({ label: label ?? String(i + 1), value }));
  if (shape === "steps") return list;
  if (shape === "samples") return { "": pairs.map((p) => p[1]) };
  if (shape === "table" || shape === "items") return list;
  throw new Error("This chart needs more than one number for each thing. Pipe in CSV or JSON.");
}

const wantNumber = (s: string) => {
  const v = num(s);
  if (!Number.isFinite(v)) throw new Error(`"${s}" is not a number.`);
  return v;
};

/** From a file or a pipe. */
export function fromText(text: string, shape: Shape): unknown {
  const start = text.trimStart()[0];
  if (shape === "text") return text;
  if (shape === "words") return text.trim();
  if (start === "{" || start === "[") {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error(`That looks like JSON but doesn't parse: ${(e as Error).message}`);
    }
    return fromJson(data, shape);
  }
  if (shape === "json") throw new Error("This chart takes JSON.");
  if (shape === "tree") return tree(text);
  const cells = rows(text);
  if (!cells.length) throw new Error("Nothing to draw.");
  if (shape === "number") return wantNumber(cells[0]![0]!);
  return fromRows(cells, shape);
}

/** A list of flat objects is a table with its column names repeated. Anything else goes in as it is. */
function fromJson(data: unknown, shape: Shape): unknown {
  const flat =
    Array.isArray(data) &&
    data.length > 0 &&
    data.every((d) => d && typeof d === "object" && !Array.isArray(d));
  if (!flat || !["table", "samples", "pairs", "items"].includes(shape)) return data;
  const list = data as Record<string, unknown>[];
  if (list.every((d) => "label" in d && ("value" in d || "values" in d))) return data;
  const keys = Object.keys(list[0]!);
  return fromRows([keys, ...list.map((d) => keys.map((k) => String(d[k] ?? "")))], shape);
}

function fromRows(cells: string[][], shape: Shape): unknown {
  const { head, body } = headed(cells);
  const wide = Math.max(...body.map((r) => r.length));
  const named =
    body.some((r) => !isNumber(r[0] ?? "") && (r[0] ?? "") !== "") ||
    (head !== undefined &&
      wide > 2 &&
      /^(date|day|month|year|week|time|hour|name|label)$/i.test(head[0] ?? ""));
  const at = (r: string[], i: number) => num(r[i] ?? "");
  switch (shape) {
    case "numbers":
      return body.flat().map(num).filter(Number.isFinite);
    case "table": {
      // One row of plain numbers is a series, not a table with one row
      if (!named && body.length === 1) return body[0]!.map(num);
      const from = named ? 1 : 0;
      const labels = body.map((r, i) => (named ? r[0]! : String(i + 1)));
      const count = Math.max(1, wide - from);
      if (named && wide === 1) throw new Error("There are names here but no numbers.");
      return {
        labels,
        series: Array.from({ length: count }, (_, k) => ({
          name: head?.[k + from] ?? (count > 1 ? `Series ${k + 1}` : ""),
          values: body.map((r) => at(r, k + from)),
        })),
      };
    }
    case "pairs": {
      // Each row is a thing and each column a moment
      const from = named ? 1 : 0;
      return {
        labels: Array.from(
          { length: wide - from },
          (_, k) => head?.[k + from] ?? ["Before", "After"][k] ?? String(k + 1),
        ),
        series: body.map((r, i) => ({
          name: named ? r[0]! : String(i + 1),
          values: Array.from({ length: wide - from }, (_, k) => at(r, k + from)),
        })),
      };
    }
    case "items":
    case "steps":
      if (!named && body.length === 1)
        return body[0]!.map((c, i) => ({ label: String(i + 1), value: num(c) }));
      return body.map((r, i) => ({
        label: named ? r[0]! : String(i + 1),
        value: at(r, named ? 1 : 0),
        ...(shape === "steps" && /^(total|sum)$/i.test(r[2] ?? "") && { total: true }),
      }));
    case "samples": {
      // Either a column for each group, or a name and a number on every row
      if (named && wide === 2) {
        const groups: Record<string, number[]> = {};
        for (const r of body) (groups[r[0]!] ??= []).push(at(r, 1));
        return groups;
      }
      return Object.fromEntries(
        Array.from({ length: wide }, (_, k) => [
          head?.[k] ?? (wide > 1 ? `Series ${k + 1}` : ""),
          body.map((r) => at(r, k)).filter(Number.isFinite),
        ]),
      );
    }
    case "bullets":
      return body.map((r) => ({
        label: r[0]!,
        value: at(r, 1),
        target: Number.isFinite(at(r, 2)) ? at(r, 2) : undefined,
        ranges: r.slice(3).map(num).filter(Number.isFinite),
      }));
    case "gaps":
      return body.map((r) => ({ label: r[0]!, from: at(r, 1), to: at(r, 2) }));
    case "points":
      return body.map((r) => {
        const n = r.map(num).filter(Number.isFinite);
        const words = r.filter((c) => c && !isNumber(c));
        return { x: n[0]!, y: n[1]!, size: n[2], label: words[0], group: words[1] };
      });
    case "heat":
    case "matrix": {
      const from = named ? 1 : 0;
      const values = body.map((r) =>
        Array.from({ length: wide - from }, (_, k) => at(r, k + from)),
      );
      if (shape === "matrix") return values;
      return {
        rows: body.map((r, i) => (named ? r[0]! : String(i + 1))),
        columns: Array.from({ length: wide - from }, (_, k) => head?.[k + from] ?? String(k + 1)),
        values,
      };
    }
    case "candles": {
      const from = named || wide > 4 ? 1 : 0;
      return body.map((r, i) => ({
        label: from ? r[0]! : String(i + 1),
        open: at(r, from),
        high: at(r, from + 1),
        low: at(r, from + 2),
        close: at(r, from + 3),
      }));
    }
    case "links":
      return body.map((r) => [r[0] ?? "", r[1] ?? "", Number.isFinite(at(r, 2)) ? at(r, 2) : 1]);
    case "spans":
      return body.map((r) => ({
        label: r[0]!,
        start: r[1]!,
        end: r[2] || undefined,
        done: Number.isFinite(at(r, 3)) ? (at(r, 3) > 1 ? at(r, 3) / 100 : at(r, 3)) : undefined,
      }));
    default:
      return cells;
  }
}

type Branch = { label: string; note?: string; children: Branch[] };
/** An indented list, as people write trees by hand. A note goes after a colon. */
function tree(text: string): Branch {
  const root: Branch = { label: "", children: [] };
  const open: { depth: number; node: Branch }[] = [{ depth: -1, node: root }];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const depth = line.replace(/\t/g, "  ").search(/\S/);
    const [label = "", note] = line
      .trim()
      .replace(/^[-*]\s+/, "")
      .split(/:\s+/);
    const node: Branch = { label, note, children: [] };
    while (open.at(-1)!.depth >= depth) open.pop();
    open.at(-1)!.node.children.push(node);
    open.push({ depth, node });
  }
  return root.children.length === 1 ? root.children[0]! : { ...root, label: "All" };
}

/** What to draw when nobody says: the simplest chart the data fits. */
export function guess(text: string): string {
  if (/->/.test(text)) return "flow";
  const start = text.trimStart()[0];
  if (start === "{" || start === "[") {
    try {
      const data = JSON.parse(text) as unknown;
      const n = Array.isArray(data) ? data.length : Object.keys(data as object).length;
      return n > 12 ? "line" : "bar";
    } catch {
      return "line";
    }
  }
  const { body } = headed(rows(text));
  if (body.length === 1 && body[0]!.length === 1) return "kpi";
  return (body.length === 1 ? body[0]!.length : body.length) > 12 ? "line" : "bar";
}
