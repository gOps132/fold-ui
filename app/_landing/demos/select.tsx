"use client";

import { FoldSelect } from "@/registry/fold-ui/fold-select/fold-select";

/** A sheet drawn to scale against the others. */
const art = (w: number, h: number) => (
  <svg width="40" height="42" viewBox="-20 -21 40 42">
    <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="var(--fold-back)" stroke="var(--fold-ink)" />
  </svg>
);

export default function Demo() {
  return (
    <div className="w-full max-w-sm">
      <FoldSelect
        label="Sheet size"
        hideLabel
        grain={0}
        name="size"
        defaultValue="half"
        options={[
          { value: "postcard", label: "Postcard", detail: "10 × 15 cm", art: art(8, 12) },
          { value: "letter", label: "Letter", detail: "21 × 30 cm", art: art(13, 18) },
          { value: "half", label: "Half sheet", detail: "35 × 50 cm", art: art(19, 27) },
          { value: "full", label: "Full sheet", detail: "50 × 70 cm", art: art(26, 36) },
          { value: "roll", label: "Roll", detail: "1 × 10 m", art: art(8, 40) },
        ]}
      />
    </div>
  );
}
