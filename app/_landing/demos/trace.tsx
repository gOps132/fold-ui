"use client";

import * as React from "react";
import {
  FoldTrace,
  FoldTraceCollapsible,
  FoldTraceCollapsibleContent,
  FoldTraceCollapsibleTrigger,
  FoldTraceIcon,
  FoldTraceLine,
  FoldTraceTitle,
} from "@/registry/fold-ui/fold-trace/fold-trace";

export default function Demo() {
  return (
    <div className="mx-auto w-full max-w-lg border border-[var(--fold-ink)] bg-[var(--fold-surface)] p-5 shadow-[6px_6px_0_var(--fold-back)]">
      <FoldTrace aria-label="Build trace">
        <FoldTraceLine status="done">
          <FoldTraceIcon />
          <FoldTraceTitle>Read bindery manifest</FoldTraceTitle>
        </FoldTraceLine>

        <FoldTraceCollapsible defaultOpen status="done">
          <FoldTraceCollapsibleTrigger>
            <FoldTraceIcon />
            <FoldTraceTitle>Check 2 paper stocks</FoldTraceTitle>
          </FoldTraceCollapsibleTrigger>
          <FoldTraceCollapsibleContent>
            <FoldTrace aria-label="Paper stock checks">
              <FoldTraceLine status="done">
                <FoldTraceIcon />
                <FoldTraceTitle>90 gsm cream laid: grain short, 420 sheets</FoldTraceTitle>
              </FoldTraceLine>
              <FoldTraceLine status="done">
                <FoldTraceIcon />
                <FoldTraceTitle>115 gsm cotton wove: grain short, 180 sheets</FoldTraceTitle>
              </FoldTraceLine>
            </FoldTrace>
          </FoldTraceCollapsibleContent>
        </FoldTraceCollapsible>

        <FoldTraceCollapsible status="running">
          <FoldTraceCollapsibleTrigger>
            <FoldTraceIcon />
            <FoldTraceTitle>Score imposition proof</FoldTraceTitle>
          </FoldTraceCollapsibleTrigger>
          <FoldTraceCollapsibleContent>
            <p>Verifying 3 mm outer bleed and 1.5 mm spine creep across 32 pages.</p>
          </FoldTraceCollapsibleContent>
        </FoldTraceCollapsible>

        <FoldTraceLine status="default">
          <FoldTraceIcon />
          <FoldTraceTitle>Export press plate PDF</FoldTraceTitle>
        </FoldTraceLine>
      </FoldTrace>
    </div>
  );
}
