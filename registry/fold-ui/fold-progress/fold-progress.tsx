"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { clamp, pleat, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldProgressProps = {
  /** Names the bar, and is shown above it. */
  label: string;
  value: number;
  max?: number;
  /** Number of parts that turn over. */
  parts?: number;
  /** Shows the percentage beside the label. */
  showValue?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/** A pleated strip that draws flat from the left as the value grows; the rest stays gathered at its end. */
export function FoldProgress({ label, value, max = 100, parts = 16, showValue, grain, speed, className }: FoldProgressProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const now = Math.min(max, Math.max(0, value));
  const share = max > 0 ? now / max : 0;
  const count = Math.max(1, Math.round(parts));
  const done = Math.floor(share * count + 1e-9);
  const percent = `${Math.round(share * 100)}%`;
  const strip = React.useRef<HTMLDivElement>(null);
  const panels = React.useRef<(HTMLElement | null)[]>([]);
  const pace = Math.min(4, Math.max(0.25, speed ?? 1));

  const motion = useSpring(share * count, (x) => {
    const el = strip.current;
    if (!el || reduced) return;
    const all = panels.current.slice(0, count);
    const width = el.offsetWidth / count;
    pleat(all, all.map(() => width), all.map((_, i) => 84 * (1 - clamp((x - i + 1.5) / 2.5))), "x");
  }, { k: 90 * pace * pace, c: 18 * pace });

  // The panels are placed in pixels: lay them out again for a new width or number of parts.
  React.useLayoutEffect(() => {
    motion.redraw();
    if (reduced || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => motion.redraw());
    watch.observe(strip.current!);
    return () => watch.disconnect();
  }, [motion, count, reduced]);

  return (
    <div data-fold-component="progress" className={cn("grid w-full gap-6", className)} style={foldVars(grain, speed)}>
      <div className="flex items-end justify-between gap-4">
        <span id={id} data-label="" className="min-w-0 break-words text-2xl">{label}</span>
        {showValue && <span aria-hidden="true" data-value="" className="text-[4.5rem] leading-none tabular-nums">{percent}</span>}
      </div>
      <div
        role="progressbar"
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={now}
        aria-valuetext={percent}
        className="h-24 border border-[var(--fold-ink)] bg-[rgb(var(--fold-shade)/0.06)]"
      >
        <div key={reduced ? "flat" : "pleated"} ref={strip} aria-hidden="true" className="relative h-full" style={{ perspective: 900 }}>
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              ref={(el) => {
                panels.current[i] = el;
              }}
              data-fold-part={i < done ? "on" : "off"}
              className="absolute top-0 block h-full origin-left bg-[var(--fold-face)] after:absolute after:inset-0 after:bg-[rgb(var(--fold-shade))] after:opacity-[var(--dim,0)] after:content-['']"
              style={{
                width: `calc(${100 / count}% + 0.5px)`,
                ...(reduced && { left: `${(i * 100) / count}%`, opacity: i < done ? 1 : 0, transition: "opacity 180ms" }),
              }}
            >
              <Grain />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
