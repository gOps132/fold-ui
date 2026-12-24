"use client";

import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";

export default function Demo() {
  return (
    <FoldCard
      className="w-full max-w-xs"
      title="Kozo paper"
      frontTone="surface"
      backTone="ink"
      frontActionLabel="Turn over"
      backActionLabel="Turn back"
      frontHint=""
      backHint=""
      front={
        <>
          <h3 className="text-2xl">Kozo</h3>
          <p>Mulberry fibre. Long, strong and slow to tear.</p>
        </>
      }
      back={
        <>
          <h3 className="text-2xl">Details</h3>
          <p>30 gsm, 50 by 70 cm, undyed, sold in tens.</p>
        </>
      }
    />
  );
}
