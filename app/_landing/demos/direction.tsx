"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import {
  FoldDirection,
  type FoldTextDirection,
} from "@/registry/fold-ui/fold-direction/fold-direction";

export function DirectionDemo() {
  const [dir, setDir] = React.useState<FoldTextDirection>("rtl");

  return (
    <div className="grid w-full max-w-md justify-items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <FoldButton
          variant={dir === "ltr" ? "primary" : "secondary"}
          aria-pressed={dir === "ltr"}
          onClick={() => setDir("ltr")}
        >
          LTR
        </FoldButton>
        <FoldButton
          variant={dir === "rtl" ? "primary" : "secondary"}
          aria-pressed={dir === "rtl"}
          onClick={() => setDir("rtl")}
        >
          RTL
        </FoldButton>
      </div>

      <FoldDirection dir={dir} className="w-full">
        <div className="grid gap-3 border border-[var(--fold-rule)] bg-[var(--fold-surface)] p-4 text-[var(--fold-ink)]">
          <div className="flex items-baseline gap-3 text-start">
            <span className="shrink-0 border border-[var(--fold-rule)] bg-[var(--fold-stage)] px-2 py-0.5 text-xs font-semibold tracking-wider">
              {dir.toUpperCase()}
            </span>
            <p className="m-0 text-sm leading-relaxed">
              {dir === "rtl"
                ? "ورق كوزو مطوي بخط واضح وحواف مربعة."
                : "Kozo paper folded along a clean crease with square edges."}
            </p>
          </div>
          <div className="flex justify-between gap-3 border-t border-[var(--fold-rule)] pt-2.5 text-xs text-[var(--fold-ink-muted)]">
            <span>{dir === "rtl" ? "البداية" : "Start edge"}</span>
            <span>{dir === "rtl" ? "النهاية" : "End edge"}</span>
          </div>
        </div>
      </FoldDirection>
    </div>
  );
}

export default DirectionDemo;
