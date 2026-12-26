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
          className="d-act"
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
          className="d-act"
          onClick={() => toast.success("Crease saved", { description: "Pressing schedule updated." })}
        >
          Success
        </button>
        <button
          type="button"
          className="d-act"
          onClick={() => toast.error("Margin too small", { description: "Minimum bleed is 4 mm." })}
        >
          Error
        </button>
        <button
          type="button"
          className="d-act"
          onClick={runPromise}
        >
          Promise
        </button>
        <button
          type="button"
          className="d-act"
          onClick={() => toast.dismiss()}
        >
          Dismiss all
        </button>
      </div>
      <p className="d-note-line">
        Last action: <span className="font-medium text-[var(--fold-ink)]">{lastAction}</span>
      </p>
      <FoldSonner closeButton position="bottom-right" />
    </div>
  );
}

export default SonnerDemo;
