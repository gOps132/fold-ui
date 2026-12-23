"use client";

import * as React from "react";
import { FoldNav, type FoldNavItem } from "@/registry/fold-ui/fold-nav/fold-nav";
import { PaperControls } from "./paper-controls";
import { MomentOpening } from "./moment-opening";
import { MomentChain } from "./moment-chain";
import { MomentEnvelope } from "./moment-envelope";
import { MomentApp } from "./moment-app";
import { MomentStyle } from "./moment-style";
import { MomentClose } from "./moment-close";

const NAV_ITEMS: readonly FoldNavItem[] = [
  { href: "/foundation/components", label: "Components" },
  { href: "/sdk", label: "SDK" },
  { href: "/playground", label: "Playground" },
  { href: "https://github.com/gOps132/fold-ui", label: "GitHub" },
];

export function ShowcaseClient() {
  const [grain, setGrain] = React.useState(0.55);
  const [speed, setSpeed] = React.useState(1);

  return (
    <div
      id="top"
      className="min-h-screen bg-[var(--paper)] text-[var(--ink)]"
      style={
        {
          "--fold-grain": String(grain),
          "--fold-speed": String(speed),
        } as React.CSSProperties
      }
    >
      <FoldNav
        brand={
          <span className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-[-0.03em]">
            <span
              aria-hidden="true"
              className="fold-corner inline-block h-5 w-5 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] [--corner:0.45rem]"
            />
            <span>fold-ui</span>
          </span>
        }
        brandHref="/foundation"
        items={NAV_ITEMS}
        speed={speed}
        utility={
          <PaperControls
            grain={grain}
            speed={speed}
            onGrainChange={setGrain}
            onSpeedChange={setSpeed}
          />
        }
      />

      <main className="mx-auto w-full max-w-[82rem] px-[clamp(0.75rem,3vw,2.75rem)] py-[var(--seam)]">
        <div className="frame">
          <MomentOpening grain={grain} />
          <MomentChain grain={grain} />
          <MomentEnvelope grain={grain} speed={speed} />
          <MomentApp grain={grain} speed={speed} />
          <MomentStyle />
          <MomentClose />
        </div>
      </main>
    </div>
  );
}
