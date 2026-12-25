"use client";

import * as React from "react";
import { FoldBubble, FoldBubbleContent } from "@/registry/fold-ui/fold-bubble/fold-bubble";
import {
  FoldMessage,
  FoldMessageAvatar,
  FoldMessageContent,
  FoldMessageHeader,
} from "@/registry/fold-ui/fold-message/fold-message";
import {
  FoldMessageScroller,
  FoldMessageScrollerButton,
  FoldMessageScrollerContent,
  FoldMessageScrollerItem,
  FoldMessageScrollerViewport,
} from "@/registry/fold-ui/fold-message-scroller/fold-message-scroller";

type Entry = {
  id: string;
  author: string;
  initials: string;
  align: "start" | "end";
  text: string;
};

const SEED: Entry[] = [
  { id: "m1", author: "You", initials: "YR", align: "end", text: "List the paper weights we tested for the pocket edition." },
  { id: "m2", author: "Binder", initials: "BN", align: "start", text: "We ran three stocks: 90 gsm cream laid, 115 gsm cotton wove, and 130 gsm uncoated natural." },
  { id: "m3", author: "You", initials: "YR", align: "end", text: "How did the 90 gsm behave after twenty folds?" },
  { id: "m4", author: "Binder", initials: "BN", align: "start", text: "Clean crease with zero cracking along the grain. Cross-grain showed faint white fibres at fold twelve." },
  { id: "m5", author: "You", initials: "YR", align: "end", text: "Write up the cutting schedule for the short-grain sheet." },
  { id: "m6", author: "Binder", initials: "BN", align: "start", text: "Short-grain A4 sheets cut four-up with 3 mm trim all round." },
];

const STREAM_CHUNKS = [
  " Score the spine at 148 mm before folding.",
  " Press each signature under a flat board for two hours.",
  " Trim head, foot, and fore-edge in one pass so the block stays square.",
  " Stack finished copies flat away from direct sunlight.",
];

export default function Demo() {
  const [entries, setEntries] = React.useState<Entry[]>(SEED);
  const [streaming, setStreaming] = React.useState(false);
  const timerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const streamReply = () => {
    if (streaming) return;
    const id = `m${Date.now()}`;
    setStreaming(true);
    setEntries((prev) => [
      ...prev,
      { id, author: "Binder", initials: "BN", align: "start", text: "Step one: align grain parallel to the spine." },
    ]);
    let idx = 0;
    timerRef.current = window.setInterval(() => {
      const chunk = STREAM_CHUNKS[idx++];
      if (!chunk) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setStreaming(false);
        return;
      }
      setEntries((prev) =>
        prev.map((item) => (item.id === id ? { ...item, text: item.text + chunk } : item)),
      );
    }, 320);
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--fold-ink-muted)]">
          Scroll up to read older turns without losing your place.
        </span>
        <button
          type="button"
          disabled={streaming}
          onClick={streamReply}
          className="inline-flex min-h-11 items-center border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3 text-xs font-medium text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:opacity-50"
        >
          {streaming ? "Streaming..." : "Stream reply"}
        </button>
      </div>

      <FoldMessageScroller className="h-72 w-full">
        <FoldMessageScrollerViewport aria-label="Binding thread">
          <FoldMessageScrollerContent>
            {entries.map((entry) => (
              <FoldMessageScrollerItem key={entry.id} messageId={entry.id}>
                <FoldMessage align={entry.align}>
                  <FoldMessageAvatar fallback={entry.initials} alt={entry.author} />
                  <FoldMessageContent>
                    <FoldMessageHeader>
                      <span className="font-medium text-[var(--fold-ink)]">{entry.author}</span>
                    </FoldMessageHeader>
                    <FoldBubble
                      variant={entry.align === "end" ? "primary" : "default"}
                      side={entry.align}
                      className="max-w-[90%]"
                    >
                      <FoldBubbleContent>{entry.text}</FoldBubbleContent>
                    </FoldBubble>
                  </FoldMessageContent>
                </FoldMessage>
              </FoldMessageScrollerItem>
            ))}
          </FoldMessageScrollerContent>
        </FoldMessageScrollerViewport>
        <FoldMessageScrollerButton />
      </FoldMessageScroller>
    </div>
  );
}
