"use client";

import { useId } from "react";

import { FoldLabel } from "@/registry/fold-ui/fold-label/fold-label";

export default function Demo() {
  const id = useId();
  return (
    <div className="grid w-[min(22rem,100%)] gap-2">
      <FoldLabel htmlFor={id} required>
        Mill batch number
      </FoldLabel>
      <input
        id={id}
        type="text"
        defaultValue="KZ-041"
        placeholder="KZ-041"
        className="min-h-11 w-full rounded-none border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-3.5 py-2 text-[var(--fold-ink)] placeholder:text-[var(--fold-ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
      />
    </div>
  );
}
