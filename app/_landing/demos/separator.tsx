"use client";

import { FoldSeparator } from "@/registry/fold-ui/fold-separator/fold-separator";

export function SeparatorDemo() {
  return (
    <div className="grid w-full max-w-sm gap-4 border border-[var(--fold-rule)] bg-[var(--fold-surface)] p-5 text-[var(--fold-ink)]">
      <div className="grid gap-1 text-start">
        <p className="m-0 text-sm font-semibold">Kozo 30 gsm</p>
        <p className="m-0 text-xs text-[var(--fold-ink-muted)]">
          Long-fibred mulberry sheet for crisp mountain and valley folds.
        </p>
      </div>

      <FoldSeparator label="Specifications" decorative={false} />

      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--fold-ink-muted)]">
        <span>Weight 30 gsm</span>
        <FoldSeparator orientation="vertical" decorative={false} className="h-4" />
        <span>Deckle cut</span>
        <FoldSeparator orientation="vertical" decorative={false} className="h-4" />
        <span>Neutral pH</span>
      </div>
    </div>
  );
}

export default SeparatorDemo;
