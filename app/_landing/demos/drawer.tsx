"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";

export default function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid w-full max-w-xs justify-items-center">
      <FoldButton variant="ink" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Fold away" : "Show delivery"}
      </FoldButton>
      <FoldDrawer open={open} className="mt-3 w-full" contentClassName="border border-current p-4">
        <h3 className="font-medium">Flat post, three days</h3>
        <p className="text-sm">Sheets travel between two boards, so nothing arrives creased.</p>
      </FoldDrawer>
    </div>
  );
}
