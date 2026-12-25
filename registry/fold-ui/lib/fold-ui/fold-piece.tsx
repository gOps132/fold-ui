"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clampSpeed, readCssSpeed, useReducedMotion } from "./fold-motion";

/** The `--fold-grain` and `--fold-speed` a piece sets from its props, so CSS can set them too. */
export function foldVars(grain?: number, speed?: number, style?: React.CSSProperties): React.CSSProperties {
  return {
    ...(grain === undefined ? {} : { "--fold-grain": Math.min(1, Math.max(0, grain)) }),
    ...(speed === undefined ? {} : { "--fold-speed": clampSpeed(speed) }),
    ...style,
  } as React.CSSProperties;
}

/** Paper fibre over a small flat colour. Put it inside a positioned face. */
export function Grain() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ backgroundImage: "var(--fold-washi)", opacity: "var(--fold-grain, 1)" }}
    />
  );
}

type Turn = { page: number; from: number | null };

export type FoldPagesProps = {
  /** Order of the page. A higher number than before turns forward. */
  page: number;
  /** Draws a page. `live` is false for the copies that are only paper in motion. */
  render: (page: number, live: boolean) => React.ReactNode;
  /** Which half folds over when the number goes up. */
  forward?: "top" | "bottom";
  ms?: number;
  className?: string;
};

/**
 * Half a page folds over to show the next one. The live page stays in place
 * underneath, so focus and screen readers never see the paper copies.
 * Reduced motion cross-fades in 180 ms.
 */
export function FoldPages({ page, render, forward = "top", ms = 380, className }: FoldPagesProps) {
  const reduced = useReducedMotion();
  const [turn, setTurn] = React.useState<Turn>({ page, from: null });
  if (turn.page !== page) setTurn({ page, from: turn.page });
  const box = React.useRef<HTMLDivElement>(null);
  const leaf = React.useRef<HTMLDivElement>(null);
  const old = turn.from;
  const top = old !== null && (page > old) === (forward === "top");

  React.useLayoutEffect(() => {
    if (old === null) return;
    const duration = reduced ? 180 : ms / readCssSpeed(box.current);
    leaf.current?.animate?.(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: "rotateX(0deg)" }, { transform: `rotateX(${top ? -180 : 180}deg)` }],
      { duration, easing: "cubic-bezier(.5,.05,.2,1)", fill: "forwards" },
    );
    const done = setTimeout(() => setTurn((t) => ({ ...t, from: null })), duration);
    return () => clearTimeout(done);
  }, [old, page, reduced, ms, top]);

  const paper = "bg-[var(--fold-surface)]";
  const half = (which: "top" | "bottom", p: number) => (
    <div className={cn("absolute inset-0 overflow-hidden", paper)}>
      <div className={cn("absolute inset-x-0 h-[200%]", which === "top" ? "top-0" : "bottom-0")}>{render(p, false)}</div>
    </div>
  );

  return (
    <div ref={box} className={cn("relative", className)} style={{ perspective: "700px" }}>
      <div className={paper}>{render(page, true)}</div>
      {old !== null && (
        <div key={`${old}>${page}`} data-fold-turning="" aria-hidden="true" inert className="pointer-events-none absolute inset-0 [transform-style:preserve-3d]">
          {reduced ? (
            <div ref={leaf} className={cn("absolute inset-0", paper)}>{render(old, false)}</div>
          ) : (
            <>
              {/* The half not yet folded over still shows the old page. */}
              <div className={cn("absolute inset-0", paper)} style={{ clipPath: top ? "inset(50% 0 0 0)" : "inset(0 0 50% 0)" }}>
                {render(old, false)}
              </div>
              <div
                ref={leaf}
                className={cn("absolute inset-x-0 h-1/2 [transform-style:preserve-3d]", top ? "top-0" : "bottom-0")}
                style={{ transformOrigin: top ? "50% 100%" : "50% 0%" }}
              >
                <div className="absolute inset-0 [backface-visibility:hidden]">{half(top ? "top" : "bottom", old)}</div>
                <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateX(180deg)]">
                  {half(top ? "bottom" : "top", page)}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
