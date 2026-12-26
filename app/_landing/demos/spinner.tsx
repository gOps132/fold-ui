"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldSpinner } from "@/registry/fold-ui/fold-spinner/fold-spinner";

const STEPS = [
  "Waiting to start",
  "Cutting paper sheet",
  "Scoring valley creases",
  "Folding corner flaps",
  "Sheet ready",
];

export function SpinnerDemo() {
  const [step, setStep] = React.useState(1);

  return (
    <div className="grid w-full max-w-md justify-items-center gap-5">
      <div className="flex w-full items-center justify-center border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-5 py-10 shadow-[6px_6px_0_var(--fold-back)]">
        <FoldSpinner
          step={step}
          steps={STEPS.length - 1}
          status={`${STEPS[step]} (${step}/${STEPS.length - 1})`}
          size="lg"
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <FoldButton
          className="min-h-14 text-lg"
          variant="secondary"
          onClick={() => setStep((s) => (s >= STEPS.length - 1 ? 0 : s + 1))}
        >
          {step >= STEPS.length - 1 ? "Start again" : "Advance step"}
        </FoldButton>
      </div>
    </div>
  );
}

export default SpinnerDemo;
