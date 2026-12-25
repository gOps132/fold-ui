"use client";

import * as React from "react";
import { FoldSonner, toast } from "@/registry/fold-ui/fold-sonner/fold-sonner";

export function SonnerDemo() {
  const [lastAction, setLastAction] = React.useState("None yet");

  const runPromise = () => {
    const task = new Promise<number>((resolve) => {
      setTimeout(() => resolve(8), 900);
    });
    toast.promise(task, {
      loading: "Trimming sheet batch...",
      success: (count) => `Trimmed ${count} sheets`,
      error: "Trim failed",
    });
  };

  return (
    <div className="mx-auto grid max-w-lg justify-items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className="min-h-11 cursor-pointer border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-4 text-sm font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-ink)] hover:text-[var(--fold-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
          onClick={() =>
            toast("Sheet archived", {
              description: "Kozo 30 gsm moved to storage.",
              action: {
                label: "Undo",
                onClick: () => setLastAction("Restored Kozo 30 gsm"),
              },
            })
          }
        >
          Action toast
        </button>
        <button
          type="button"
          className="min-h-11 cursor-pointer border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-4 text-sm font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-ink)] hover:text-[var(--fold-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
          onClick={() => toast.success("Crease saved", { description: "Pressing schedule updated." })}
        >
          Success
        </button>
        <button
          type="button"
          className="min-h-11 cursor-pointer border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-4 text-sm font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-ink)] hover:text-[var(--fold-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
          onClick={() => toast.error("Margin too small", { description: "Minimum bleed is 4 mm." })}
        >
          Error
        </button>
        <button
          type="button"
          className="min-h-11 cursor-pointer border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-4 text-sm font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-ink)] hover:text-[var(--fold-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
          onClick={runPromise}
        >
          Promise
        </button>
        <button
          type="button"
          className="min-h-11 cursor-pointer border border-[var(--fold-rule-strong)] bg-transparent px-4 text-sm font-medium text-[var(--fold-ink-muted)] hover:border-[var(--fold-ink)] hover:text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)]"
          onClick={() => toast.dismiss()}
        >
          Dismiss all
        </button>
      </div>
      <p className="text-sm text-[var(--fold-ink-muted)]">
        Last action: <span className="font-medium text-[var(--fold-ink)]">{lastAction}</span>
      </p>
      <FoldSonner closeButton position="bottom-right" />
    </div>
  );
}

export default SonnerDemo;
