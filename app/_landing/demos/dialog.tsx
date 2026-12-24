"use client";

import * as React from "react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";

export default function Demo() {
  const [open, setOpen] = React.useState(false);
  const [said, setSaid] = React.useState("");
  const answer = (next: string) => {
    setSaid(next);
    setOpen(false);
  };
  return (
    <div className="grid justify-items-center gap-4">
      <FoldDialog
        title="Order samples"
        origin="trigger"
        footerHint=""
        grain={0}
        open={open}
        onOpenChange={(next) => {
          if (next) setSaid("");
          setOpen(next);
        }}
        trigger={<button type="button" className="k-seal d-m">Order samples</button>}
        actions={(close) => (
          <>
            <FoldButton size="lg" onClick={() => answer("Samples ordered.")}>Send them</FoldButton>
            <FoldButton size="lg" variant="ghost" onClick={close}>Not now</FoldButton>
          </>
        )}
      >
        <p>Three small sheets, one of each fibre: kozo, gampi and mitsumata. Posted flat, free of charge.</p>
      </FoldDialog>
      <span role="status" className="min-h-6 text-ink-2">{said}</span>
    </div>
  );
}
