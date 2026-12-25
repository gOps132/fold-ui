"use client";

import { useState } from "react";

import {
  FoldNativeSelect,
  FoldNativeSelectOptGroup,
  FoldNativeSelectOption,
} from "@/registry/fold-ui/fold-native-select/fold-native-select";

export default function Demo() {
  const [fibre, setFibre] = useState("kozo");
  return (
    <div className="grid w-[min(20rem,100%)] gap-2">
      <FoldNativeSelect
        name="fibre"
        aria-label="Paper fibre"
        value={fibre}
        onChange={(event) => setFibre(event.target.value)}
      >
        <FoldNativeSelectOptGroup label="Bast fibres">
          <FoldNativeSelectOption value="kozo">Kozo (mulberry, 30 gsm)</FoldNativeSelectOption>
          <FoldNativeSelectOption value="gampi">Gampi (smooth, 24 gsm)</FoldNativeSelectOption>
          <FoldNativeSelectOption value="mitsumata">Mitsumata (soft, 36 gsm)</FoldNativeSelectOption>
        </FoldNativeSelectOptGroup>
        <FoldNativeSelectOptGroup label="Blends">
          <FoldNativeSelectOption value="kozo-gampi">Kozo and gampi blend</FoldNativeSelectOption>
        </FoldNativeSelectOptGroup>
      </FoldNativeSelect>
      <span className="text-sm text-[var(--fold-ink-muted)]">Selected: {fibre}</span>
    </div>
  );
}
