"use client";

import { useState } from "react";

import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";

const STEPS = [
  ["Mon", "Packed between two boards"],
  ["Tue", "With the carrier"],
  ["Wed", "At your local depot"],
  ["Thu", "At your door, uncreased"],
];

export default function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="k-drawer">
      <button type="button" className="k-trigger d-m" aria-expanded={open} aria-controls="k-steps" onClick={() => setOpen(!open)}>
        <span>Delivery, four days</span>
        <i aria-hidden className="k-arrow" data-open={open} />
      </button>
      <FoldDrawer id="k-steps" pleats pull open={open} onOpenChange={setOpen}>
        {STEPS.map(([when, what]) => (
          <div key={when} className="flex items-center gap-6">
            <b className="d-m">{when}</b>
            <span>{what}</span>
          </div>
        ))}
      </FoldDrawer>
      <p className="mt-5 text-center text-ink-2">Free over ten sheets.</p>
    </div>
  );
}
