"use client";

import { FoldSeparator } from "@/registry/fold-ui/fold-separator/fold-separator";

export function SeparatorDemo() {
  return (
    <div className="grid w-full max-w-md gap-5 border border-[var(--fold-ink)] bg-[var(--fold-surface)] p-6 shadow-[6px_6px_0_var(--fold-back)] text-[var(--fold-ink)]">
      <div className="grid gap-1 text-start">
        <p className="m-0 font-[family-name:var(--d-serif)] text-2xl">Kozo 30 gsm</p>
        <p className="m-0 text-[0.9375rem] text-[var(--fold-ink-muted)]">
          Long-fibred mulberry sheet for crisp mountain and valley folds.
        </p>
      </div>

      <FoldSeparator label="Specifications" decorative={false} />

      <div className="flex flex-wrap items-center gap-4 font-[family-name:var(--d-serif)] text-lg text-[var(--fold-ink-muted)]">
        <span>Weight 30 gsm</span>
        <FoldSeparator orientation="vertical" decorative={false} className="h-6" />
        <span>Deckle cut</span>
        <FoldSeparator orientation="vertical" decorative={false} className="h-6" />
        <span>Neutral pH</span>
      </div>
    </div>
  );
}

export default SeparatorDemo;
