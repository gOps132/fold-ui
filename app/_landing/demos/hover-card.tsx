"use client";

import {
  FoldHoverCard,
  FoldHoverCardContent,
  FoldHoverCardTrigger,
} from "@/registry/fold-ui/fold-hover-card/fold-hover-card";

export default function Demo() {
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
      <p className="text-sm text-[var(--fold-ink-muted)]">
        Inspect{" "}
        <FoldHoverCard>
          <FoldHoverCardTrigger href="#kozo-spec" onClick={(e) => e.preventDefault()}>
            Kozo 30 gsm
          </FoldHoverCardTrigger>
          <FoldHoverCardContent side="bottom" align="center">
            <div className="grid gap-2 text-left">
              <div className="flex items-baseline justify-between gap-2 border-b border-[var(--fold-rule)] pb-2">
                <strong className="text-base font-medium">Kozo natural</strong>
                <span className="text-xs text-[var(--fold-ink-muted)]">30 gsm</span>
              </div>
              <p className="text-sm leading-relaxed text-[var(--fold-ink-muted)]">
                Long mulberry fibre cooked in wood ash. Holds sharp valley and mountain creases without cracking.
              </p>
              <div className="flex justify-between text-xs text-[var(--fold-ink-muted)]">
                <span>50 x 70 cm</span>
                <span>Pack of 10</span>
              </div>
            </div>
          </FoldHoverCardContent>
        </FoldHoverCard>{" "}
        before ordering a roll.
      </p>
    </div>
  );
}
