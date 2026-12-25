"use client";

import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";

const Folded = () => (
  <svg viewBox="0 0 240 150" className="block w-full" aria-hidden="true">
    <path d="M0 150 75 0l75 150z" fill="var(--fold-back)" />
    <path d="M75 0l75 150H75z" fill="rgb(var(--shade) / .16)" />
    <path d="M90 150 165 30l75 120z" fill="var(--accent)" />
    <path d="M165 30l75 120h-75z" fill="rgb(var(--shade) / .24)" />
    <path d="M0 150h240" stroke="var(--ink)" />
  </svg>
);

export default function Demo() {
  return (
    <FoldCard
      className="w-full max-w-sm"
      title="Kozo paper"
      frontTone="surface"
      backTone="ink"
      frontActionLabel="Turn over"
      backActionLabel="Turn back"
      frontHint=""
      backHint=""
      front={
        <div className="grid gap-4">
          <Folded />
          <p className="fold-card-name text-4xl">Kozo</p>
          <p>Mulberry fibre. Long, strong and slow to tear.</p>
        </div>
      }
      back={
        <div className="grid gap-4">
          <p className="fold-card-name text-4xl">Details</p>
          <dl className="k-specs">
            <dt>Weight</dt>
            <dd>30 gsm</dd>
            <dt>Size</dt>
            <dd>50 × 70 cm</dd>
            <dt>Colour</dt>
            <dd>Undyed</dd>
            <dt>Pack</dt>
            <dd>Ten sheets</dd>
          </dl>
        </div>
      }
    />
  );
}
