"use client";

import {
  createElement,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Options } from "./core/frame.ts";
import type { Datum, Grid } from "./core/grid.ts";
import { describe } from "./render/describe.ts";
import { toHtml } from "./render/html.ts";

export type ChartProps<D, O extends Options> = {
  /** Any chart from glyphcharts: `line`, `bar`, `sankey`. */
  chart: (data: D, options?: O) => Grid;
  data: D;
  options?: Omit<O, "width" | "highlight">;
  /** Columns to start from, before the box has been measured and on the server. */
  columns?: number;
  /** What it says to people who can't see it. Made from the data unless you write your own. */
  label?: string;
  /** Let people point at it, or walk through it with the arrow keys. On by default. */
  pointer?: boolean;
  onPoint?: (datum: Datum | undefined) => void;
  className?: string;
  style?: CSSProperties;
};

const useBrowserLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A chart that fills the width it is given and is drawn again whenever that changes. */
export function Chart<D, O extends Options>({
  chart,
  data,
  options,
  columns = 64,
  label,
  pointer = true,
  onPoint,
  className,
  style,
}: ChartProps<D, O>): ReactNode {
  const box = useRef<HTMLPreElement>(null);
  const [width, setWidth] = useState(columns);
  const [lit, setLit] = useState(-1);

  useBrowserLayout(() => {
    const el = box.current;
    if (!el) return;
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(50);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    const measure = () => {
      el.append(probe);
      const cell = probe.getBoundingClientRect().width / 50;
      probe.remove();
      // A hair over, so a width that is an exact number of cells doesn't lose one
      if (cell > 0) setWidth(Math.max(1, Math.floor(el.clientWidth / cell + 0.02)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    // The font may arrive later and be wider
    void document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, []);

  const grid = useMemo(
    () => chart(data, { ...options, width, highlight: lit } as unknown as O),
    [chart, data, options, width, lit],
  );
  const rows = useMemo(() => toHtml(grid, { pre: false }).split("\n"), [grid]);

  const point = (id: number) => {
    if (id === lit) return;
    setLit(id);
    onPoint?.(grid.data[id]);
  };
  const move = (e: PointerEvent<HTMLPreElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    point(
      grid.hit(
        ((e.clientX - r.left) / r.width) * width,
        ((e.clientY - r.top) / r.height) * grid.height,
      )?.id ?? -1,
    );
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Escape") point(-1);
    if (!step || !grid.data.length) return;
    e.preventDefault();
    point((lit + step + (lit < 0 && step < 0 ? 1 : 0) + grid.data.length) % grid.data.length);
  };

  const said = lit >= 0 ? grid.data[lit]?.text : undefined;
  return createElement(
    "pre",
    {
      ref: box,
      className: className ? `glyphchart ${className}` : "glyphchart",
      style: { margin: 0, overflow: "hidden", ...style },
      role: "img",
      "aria-label": said ?? label ?? describe(grid, { title: options?.title }),
      ...(pointer && {
        tabIndex: 0,
        onPointerMove: move,
        onPointerDown: move,
        onPointerLeave: () => point(-1),
        onKeyDown: key,
        onBlur: () => point(-1),
      }),
    },
    rows.map((html, i) =>
      createElement("span", {
        key: i,
        style: { display: "block" },
        dangerouslySetInnerHTML: { __html: html || " " },
      }),
    ),
  );
}
