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
import type { FoldAxis } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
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
  draggable?: boolean;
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
  draggable = true,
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

  return (
    <article
      data-fold-component="card"
      data-flipped={flipped ? "true" : "false"}
      aria-label={title}
      className={cn("h-full min-w-0", className)}
    >
      <Crease
        mode="turn"
        axis={axis}
        flipped={flipped}
        onFlippedChange={setFlipped}
        draggable={draggable}
        speed={speed}
        className="h-full min-h-[22rem]"
      >
        <Face side="front" className="h-full">
          <Sheet
            tone={frontTone}
            grain={grain}
            speed={speed}
            className="flex h-full min-h-[22rem] flex-col justify-between p-6"
          >
            <div className="min-w-0 flex-1 break-words">{front}</div>
            <div className="fold-seam mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
              <span className="font-mono text-xs uppercase tracking-[0.04em] text-[var(--sheet-muted)]">
                {frontHint}
              </span>
              <FoldButton
                variant="secondary"
                aria-pressed={flipped}
                aria-label={`${frontActionLabel} ${title}`}
                onClick={() => setFlipped(true)}
                className="min-h-10 px-3 text-sm"
              >
                <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{frontActionLabel}</span>
              </FoldButton>
            </div>
          </Sheet>
        </Face>

        <Face side="back" className="h-full">
          <Sheet
            tone={backTone}
            grain={grain}
            speed={speed}
            className="flex h-full min-h-[22rem] flex-col justify-between p-6"
          >
            <div className="min-w-0 flex-1 break-words">{back}</div>
            <div className="fold-seam mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
              <span className="font-mono text-xs uppercase tracking-[0.04em] text-[var(--sheet-muted)]">
                {backHint}
              </span>
              <FoldButton
                variant="ink"
                aria-pressed={flipped}
                aria-label={`${backActionLabel} for ${title}`}
                onClick={() => setFlipped(false)}
                className="min-h-10 px-3 text-sm"
              >
                <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{backActionLabel}</span>
              </FoldButton>
            </div>
          </Sheet>
        </Face>
      </Crease>
    </article>
  );
}
