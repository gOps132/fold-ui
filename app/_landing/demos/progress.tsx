"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldProgress } from "@/registry/fold-ui/fold-progress/fold-progress";

export default function Demo() {
  const [value, setValue] = useState(35);
  return (
    <div className="grid w-full max-w-sm justify-items-center gap-5">
      <FoldProgress className="w-full" label="Folding the order" value={value} showValue />
      <FoldButton variant="secondary" onClick={() => setValue(value >= 100 ? 0 : Math.min(100, value + 20))}>
        {value >= 100 ? "Start again" : "Continue"}
      </FoldButton>
    </div>
  );
}
