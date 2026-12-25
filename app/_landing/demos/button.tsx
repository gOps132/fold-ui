"use client";

import { useState } from "react";
import { Check } from "lucide-react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";

const LABELS = ["Order samples", "Ordered"];
const face = (n: number) => <>{LABELS[n % 2]}{n % 2 === 1 && <Check size={26} strokeWidth={2} aria-hidden />}</>;
const variant = (n: number) => (n % 2 ? "secondary" : "primary");

export default function Demo() {
  const [n, setN] = useState(0);
  return (
    <div className="grid justify-items-center gap-8">
      <FoldButton className="d-m d-pad" variant={variant(n)} turned={face(n + 1)} turnedVariant={variant(n + 1)} onClick={() => setN((x) => x + 1)}>
        {face(n)}
      </FoldButton>
      <span role="status" className="min-h-6 text-ink-2">{n % 2 ? "Three sheets, on their way. Press again to undo." : ""}</span>
    </div>
  );
}
