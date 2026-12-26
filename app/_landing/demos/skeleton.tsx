"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldSkeleton } from "@/registry/fold-ui/fold-skeleton/fold-skeleton";

export function SkeletonDemo() {
  const [loading, setLoading] = React.useState(true);

  return (
    <div className="grid w-full max-w-md justify-items-center gap-4">
      <FoldSkeleton loading={loading} label="Loading paper specimen" className="w-full" lines={3}>
        <div className="grid gap-2 border border-[var(--fold-ink)] bg-[var(--fold-surface)] p-4 text-start text-[var(--fold-ink)]">
          <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--fold-ink-muted)]">
            Specimen 04
          </p>
          <p className="m-0 font-[family-name:var(--d-serif)] text-2xl">Unbleached Mitsumata</p>
          <p className="m-0 text-[0.9375rem] text-[var(--fold-ink-muted)]">
            Smooth short fibres, 35 gsm. Holds sharp creases with low spring-back.
          </p>
        </div>
      </FoldSkeleton>

      <FoldButton className="min-h-14 text-lg" variant="secondary" onClick={() => setLoading((v) => !v)}>
        {loading ? "Unfold content" : "Fold placeholder"}
      </FoldButton>
    </div>
  );
}

export default SkeletonDemo;
