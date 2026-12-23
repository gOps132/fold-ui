"use client";

import * as React from "react";
import dynamic from "next/dynamic";

const DynamicChainStage = dynamic(
  () => import("./moment-chain-stage").then((mod) => mod.MomentChainStage),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center"
      >
        <div className="aspect-square w-[min(46svh,52vw)] border border-[var(--fold-rule-strong)] bg-[var(--fold-face)]" />
      </div>
    ),
  },
);

export type MomentChainProps = {
  grain: number;
};

/**
 * Moment 2: Sticky scroll-driven fold from one uncut sheet through square,
 * fox, word, onigiri, and back to square. Short scroll travel so the visitor
 * glides through without feeling trapped.
 */
export function MomentChain({ grain }: MomentChainProps) {
  const [solvedCount, setSolvedCount] = React.useState(0);

  return (
    <section
      aria-labelledby="moment-chain-heading"
      data-testid="moment-2-track"
      data-solved-count={String(solvedCount)}
      className="relative min-h-[250svh] sm:min-h-[270svh]"
    >
      <div className="sticky top-[calc(4rem+var(--seam))] flex h-[calc(100svh-4rem-var(--seam)*2)] flex-col">
        <div className="leaf relative flex h-full flex-col justify-between overflow-hidden px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="moment-chain-heading"
              className="t-title text-[var(--fold-ink)]"
            >
              One sheet, many shapes.
            </h2>
            <p className="text-sm font-medium text-[var(--fold-ink-muted)]">
              Scroll to fold and unfold
            </p>
          </div>

          <div className="relative min-h-0 flex-1 py-2">
            <DynamicChainStage
              grain={grain}
              onSolvedCountChange={setSolvedCount}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
