"use client";

import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import {
  FoldCollapsible,
  FoldCollapsibleContent,
  FoldCollapsibleTrigger,
} from "@/registry/fold-ui/fold-collapsible/fold-collapsible";

export default function Demo() {
  const [open, setOpen] = useState(false);

  return (
    <FoldCollapsible
      open={open}
      onOpenChange={setOpen}
      className="w-full max-w-md border border-[var(--fold-ink)] bg-[var(--fold-surface)] text-[var(--fold-ink)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--fold-rule)] px-4 py-2">
        <span className="font-[family-name:var(--d-serif)] text-xl">3 stock weights in press</span>
        <FoldCollapsibleTrigger
          className="inline-flex min-h-14 min-w-14 items-center justify-center border border-[var(--fold-ink)] bg-[var(--fold-stage)] px-2.5 text-xs font-medium text-[var(--fold-ink)]"
          aria-label={open ? "Hide stock weights" : "Show stock weights"}
        >
          <ChevronsUpDown className="h-4 w-4" aria-hidden="true" />
        </FoldCollapsibleTrigger>
      </div>
      <div className="px-4 py-5 font-mono text-[0.9375rem]">kozo-natural-30gsm.sheet</div>
      <FoldCollapsibleContent className="border-t border-[var(--fold-rule)] bg-[var(--fold-back)] text-[var(--fold-on-back)]">
        <div className="divide-y divide-[var(--fold-rule)] font-mono text-[0.9375rem]">
          <div className="px-4 py-4">mitsumata-cream-65gsm.sheet</div>
          <div className="px-4 py-4">gampi-glazed-120gsm.sheet</div>
        </div>
      </FoldCollapsibleContent>
    </FoldCollapsible>
  );
}
