"use client";

import * as React from "react";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Crease,
  Face,
  Sheet,
  type SheetTone,
} from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { useReducedMotion, type FoldAxis } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";

export type FoldCardProps = {
  front: React.ReactNode;
  back: React.ReactNode;
  frontTone?: SheetTone;
  backTone?: SheetTone;
  frontActionLabel?: string;
  backActionLabel?: string;
  frontHint?: string;
  backHint?: string;
  title: string;
  axis?: FoldAxis;
  size?: "md" | "lg";
  draggable?: boolean;
  /** Lean toward the mouse. */
  tilt?: boolean;
  flipped?: boolean;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/**
 * Two-sided reversible paper card. Supports 1:1 pointer dragging, keyboard
 * flip buttons, controlled and uncontrolled state, and automatic `inert`
 * handoff past 90 degrees so turned-away controls cannot be tabbed into.
 */
export function FoldCard({
  front,
  back,
  frontTone = "surface",
  backTone = "celadon",
  frontActionLabel = "Turn over",
  backActionLabel = "Return to front",
  frontHint = "Drag sheet or turn",
  backHint = "Reverse face",
  title,
  axis = "y",
  size = "md",
  draggable = true,
  tilt = true,
  flipped: controlledFlipped,
  defaultFlipped = false,
  onFlippedChange,
  grain,
  speed,
  className,
}: FoldCardProps) {
  const [internalFlipped, setInternalFlipped] = React.useState(defaultFlipped);
  const flipped = controlledFlipped ?? internalFlipped;

  const setFlipped = React.useCallback(
    (next: boolean) => {
      if (controlledFlipped === undefined) setInternalFlipped(next);
      onFlippedChange?.(next);
    },
    [controlledFlipped, onFlippedChange],
  );

  const reduced = useReducedMotion();
  const leaf = React.useRef<HTMLDivElement>(null);
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    if (!tilt || reduced || e.pointerType !== "mouse" || !leaf.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    leaf.current.style.transform = `perspective(1100px) rotateX(${(-y * 9).toFixed(2)}deg) rotateY(${(x * 11).toFixed(2)}deg)`;
  };

  const faceSizeClass =
    size === "lg" ? "min-h-[24rem] sm:min-h-[27rem] p-6 sm:p-10" : "min-h-[20rem] p-6";

  return (
    <article
      data-fold-component="card"
      data-flipped={flipped ? "true" : "false"}
      aria-label={title}
      className={cn("flex min-w-0 flex-col", className)}
      onPointerMove={lean}
      onPointerLeave={() => {
        if (leaf.current) leaf.current.style.transform = "";
      }}
    >
      <div ref={leaf} data-fold-tilt="" className="fold-card-tilt flex min-h-0 flex-1 flex-col">
        <Crease
          mode="turn"
          axis={axis}
          flipped={flipped}
          onFlippedChange={setFlipped}
          draggable={draggable}
          speed={speed}
          className="flex-1"
        >
          <Face side="front">
            <Sheet
              tone={frontTone}
              grain={grain}
              speed={speed}
              className={cn("flex flex-col justify-between", faceSizeClass)}
            >
              <div className="flex min-w-0 flex-1 flex-col break-words">{front}</div>
              <div className="fold-seam mt-6 flex flex-wrap items-center justify-between gap-3 pt-4">
                {frontHint ? (
                  <span className="text-sm text-[var(--sheet-muted)]">{frontHint}</span>
                ) : (
                  <span />
                )}
                <FoldButton
                  variant="secondary"
                  data-fold-turn-focus=""
                  aria-pressed={flipped}
                  aria-label={`${frontActionLabel} ${title}`}
                  onClick={() => setFlipped(true)}
                  className="min-h-11 px-4 text-sm"
                >
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{frontActionLabel}</span>
                </FoldButton>
              </div>
            </Sheet>
          </Face>

          <Face side="back">
            <Sheet
              tone={backTone}
              grain={grain}
              speed={speed}
              className={cn("flex flex-col justify-between", faceSizeClass)}
            >
              <div className="flex min-w-0 flex-1 flex-col break-words">{back}</div>
              <div className="fold-seam mt-6 flex flex-wrap items-center justify-between gap-3 pt-4">
                {backHint ? (
                  <span className="text-sm text-[var(--sheet-muted)]">{backHint}</span>
                ) : (
                  <span />
                )}
                <FoldButton
                  variant="ink"
                  data-fold-turn-focus=""
                  aria-pressed={flipped}
                  aria-label={`${backActionLabel} for ${title}`}
                  onClick={() => setFlipped(false)}
                  className="min-h-11 px-4 text-sm"
                >
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{backActionLabel}</span>
                </FoldButton>
              </div>
            </Sheet>
          </Face>
        </Crease>
      </div>
    </article>
  );
}
