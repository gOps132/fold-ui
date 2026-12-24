"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldToast } from "@/registry/fold-ui/fold-toast/fold-toast";

export default function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FoldButton variant="secondary" onClick={() => setOpen(true)}>
        Archive sheet
      </FoldButton>
      <FoldToast open={open} onOpenChange={setOpen} onUndo={() => setOpen(false)}>
        Sheet archived.
      </FoldToast>
    </>
  );
}
