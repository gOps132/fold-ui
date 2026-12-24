"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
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

/** A strip of parts that turn over to their red side, one after another. */
export function FoldProgress({ label, value, max = 100, parts = 12, showValue, grain, speed, className }: FoldProgressProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const now = Math.min(max, Math.max(0, value));
  const share = max > 0 ? now / max : 0;
  const count = Math.max(1, Math.round(parts));
  const done = Math.floor(share * count + 1e-9);
  const percent = `${Math.round(share * 100)}%`;

  return (
    <div data-fold-component="progress" className={cn("grid w-full gap-2", className)} style={foldVars(grain, speed)}>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span id={id} className="min-w-0 break-words">{label}</span>
        {showValue && <span aria-hidden="true" className="tabular-nums text-[var(--fold-ink-muted)]">{percent}</span>}
      </div>
      <div
        role="progressbar"
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={now}
        aria-valuetext={percent}
        className="h-7 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] p-[3px]"
      >
        <div aria-hidden="true" className="flex h-full gap-[2px]">
          {Array.from({ length: count }, (_, i) => {
            const on = i < done;
            const delay = `calc(${(i % 4) * 45}ms / var(--fold-speed, 1))`;
            return (
              <span key={i} data-fold-part={on ? "on" : "off"} className="relative block min-w-0 flex-1" style={{ perspective: 160 }}>
                {reduced ? (
                  <>
                    <span className="absolute inset-0 bg-[var(--fold-stage)]" />
                    <span className="absolute inset-0 bg-[var(--fold-face)]" style={{ opacity: on ? 1 : 0, transition: "opacity 180ms" }}>
                      <Grain />
                    </span>
                  </>
                ) : (
                  <span
                    className="absolute inset-0"
                    style={{
                      transformStyle: "preserve-3d",
                      transform: `rotateY(${on ? 180 : 0}deg)`,
                      transition: `transform calc(420ms / var(--fold-speed, 1)) cubic-bezier(.3,.1,.2,1) ${delay}`,
                    }}
                  >
                    <span className="absolute inset-0 bg-[var(--fold-stage)] [backface-visibility:hidden]" />
                    <span className="absolute inset-0 bg-[var(--fold-face)] [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
                      <Grain />
                    </span>
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
