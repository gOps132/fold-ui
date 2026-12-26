"use client";

import { FoldAspectRatio } from "@/registry/fold-ui/fold-aspect-ratio/fold-aspect-ratio";

export function AspectRatioDemo() {
  return (
    <div className="w-full max-w-md">
      <FoldAspectRatio ratio={16 / 9} aria-label="16 by 9 crease pattern specimen">
        <div className="relative flex h-full w-full items-center justify-center bg-[var(--fold-stage)] text-[var(--fold-ink)]">
          <svg
            viewBox="0 0 320 180"
            className="h-full w-full"
            role="img"
            aria-label="Square crease grid inside a 16 by 9 frame"
          >
            <rect
              x="16"
              y="16"
              width="288"
              height="148"
              fill="var(--fold-surface)"
              stroke="var(--fold-rule)"
              strokeWidth="1"
            />
            <line x1="16" y1="90" x2="304" y2="90" stroke="var(--fold-rule)" strokeWidth="1" />
            <line x1="160" y1="16" x2="160" y2="164" stroke="var(--fold-rule)" strokeWidth="1" />
            <line
              x1="16"
              y1="16"
              x2="304"
              y2="164"
              stroke="var(--fold-accent)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <line
              x1="304"
              y1="16"
              x2="16"
              y2="164"
              stroke="var(--fold-accent)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <rect
              x="112"
              y="46"
              width="96"
              height="88"
              fill="var(--fold-back)"
              fillOpacity="0.35"
              stroke="var(--fold-ink)"
              strokeWidth="1"
            />
          </svg>
          <span
            dir="ltr"
            className="pointer-events-none absolute bottom-3 end-3 border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-3 py-1 font-[family-name:var(--d-serif)] text-base text-[var(--fold-ink)]"
          >
            16 : 9
          </span>
        </div>
      </FoldAspectRatio>
    </div>
  );
}

export default AspectRatioDemo;
