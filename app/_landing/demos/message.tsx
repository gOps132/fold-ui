"use client";

import * as React from "react";
import { Check, Copy, RotateCcw } from "lucide-react";
import { FoldBubble, FoldBubbleContent } from "@/registry/fold-ui/fold-bubble/fold-bubble";
import {
  FoldMessage,
  FoldMessageActions,
  FoldMessageAvatar,
  FoldMessageContent,
  FoldMessageFooter,
  FoldMessageHeader,
} from "@/registry/fold-ui/fold-message/fold-message";

export default function Demo() {
  const [copied, setCopied] = React.useState(false);
  const [regenerated, setRegenerated] = React.useState(false);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
      <FoldMessage align="end">
        <FoldMessageAvatar fallback="YR" alt="You" />
        <FoldMessageContent>
          <FoldMessageHeader>
            <span className="font-medium text-[var(--fold-ink)]">You</span>
            <time dateTime="14:04">14:04</time>
          </FoldMessageHeader>
          <FoldBubble variant="primary" side="end" className="max-w-[88%]">
            <FoldBubbleContent>
              Check whether the bleed margin is wide enough for saddle stitching.
            </FoldBubbleContent>
          </FoldBubble>
          <FoldMessageFooter>Delivered</FoldMessageFooter>
        </FoldMessageContent>
      </FoldMessage>

      <FoldMessage align="start">
        <FoldMessageAvatar fallback="ED" alt="Editor" />
        <FoldMessageContent>
          <FoldMessageHeader>
            <span className="font-medium text-[var(--fold-ink)]">Editor</span>
            <time dateTime="14:05">14:05</time>
          </FoldMessageHeader>
          <FoldBubble variant="default" side="start" className="max-w-[88%]">
            <FoldBubbleContent>
              {regenerated
                ? "Trim is set to 3 mm on all outer edges. Inner gutter adds 2 mm for creep on 32 pages."
                : "3 mm outer bleed is set. Add 1.5 mm to the inner gutter so the centre spread stays even."}
            </FoldBubbleContent>
          </FoldBubble>
          <FoldMessageActions>
            <button
              type="button"
              onClick={() => setCopied((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-2.5 text-xs font-medium text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={() => setRegenerated((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1.5 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-2.5 text-xs font-medium text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </FoldMessageActions>
        </FoldMessageContent>
      </FoldMessage>
    </div>
  );
}
