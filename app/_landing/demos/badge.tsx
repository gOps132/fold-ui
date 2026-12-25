"use client";

import { FoldBadge } from "@/registry/fold-ui/fold-badge/fold-badge";

export default function Demo() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <FoldBadge>First run</FoldBadge>
      <FoldBadge variant="secondary">120 gsm</FoldBadge>
      <FoldBadge variant="outline">Deckle edge</FoldBadge>
      <FoldBadge variant="destructive">Out of stock</FoldBadge>
      <FoldBadge variant="outline" asChild>
        <a href="#badge-spec" onClick={(e) => e.preventDefault()}>
          Spec sheet
        </a>
      </FoldBadge>
    </div>
  );
}
