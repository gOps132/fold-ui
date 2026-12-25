"use client";

import * as React from "react";
import {
  FoldBubble,
  FoldBubbleContent,
  FoldBubbleGroup,
  FoldBubbleReactions,
} from "@/registry/fold-ui/fold-bubble/fold-bubble";

export default function Demo() {
  const [endorsed, setEndorsed] = React.useState(false);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <FoldBubbleGroup side="start">
        <FoldBubble variant="default" className="max-w-[85%]">
          <FoldBubbleContent>
            The print proof arrived. Paper weight matches the spec sheet.
          </FoldBubbleContent>
        </FoldBubble>
        <FoldBubble variant="muted" className="max-w-[85%]">
          <FoldBubbleContent>
            Should we lock the trim size before the afternoon run?
          </FoldBubbleContent>
        </FoldBubble>
      </FoldBubbleGroup>

      <FoldBubbleGroup side="end">
        <FoldBubble variant="primary" className="max-w-[85%]">
          <FoldBubbleContent>
            Yes. Lock A5 and send the cover plate to press.
          </FoldBubbleContent>
          <FoldBubbleReactions>
            <button
              type="button"
              aria-pressed={endorsed}
              onClick={() => setEndorsed((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 border border-[var(--sheet-rule,var(--fold-rule))] px-2.5 text-xs font-medium text-[var(--sheet-fg,var(--fold-on-ink))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
            >
              <span>Approved</span>
              <span>{endorsed ? 2 : 1}</span>
            </button>
          </FoldBubbleReactions>
        </FoldBubble>
      </FoldBubbleGroup>
    </div>
  );
}
