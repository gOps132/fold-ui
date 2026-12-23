"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";
import { FoldNav, type FoldNavItem } from "@/registry/fold-ui/fold-nav/fold-nav";
import { PaperControls } from "./paper-controls";
import { MomentOpening } from "./moment-opening";
import { MomentChain } from "./moment-chain";
import { MomentEnvelope } from "./moment-envelope";

const INSTALL_CMD = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";

const NAV_ITEMS: readonly FoldNavItem[] = [
  { href: "/foundation/components", label: "Components" },
  { href: "/sdk", label: "SDK" },
  { href: "/playground", label: "Playground" },
  { href: "https://github.com/gOps132/fold-ui", label: "GitHub" },
];

export function ShowcaseClient() {
  const [grain, setGrain] = React.useState(0.55);
  const [speed, setSpeed] = React.useState(1);
  const [copiedFooter, setCopiedFooter] = React.useState(false);

  const handleCopyFooter = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopiedFooter(true);
      window.setTimeout(() => setCopiedFooter(false), 1800);
    } catch {
      setCopiedFooter(false);
    }
  };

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

          {/* Checkpoint 1 closing band: install command + component reference link */}
          <footer className="leaf leaf-2 px-4 py-8 sm:px-8 sm:py-12">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 flex-1 lg:max-w-[46rem]">
                <h2 className="t-title">Add it to your app.</h2>
                <div className="mt-4 flex min-w-0 items-center justify-between gap-2 border border-current/35 bg-black/20 px-3 py-2">
                  <code className="min-w-0 truncate font-mono text-sm">
                    {INSTALL_CMD}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyFooter}
                    aria-label={
                      copiedFooter
                        ? "Copied install command"
                        : "Copy install command"
                    }
                    className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 border border-current/35 px-2.5 text-sm font-medium hover:bg-black/15"
                  >
                    {copiedFooter ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <Link
                href="/foundation/components"
                data-testid="closing-components-link"
                className="press inline-flex min-h-12 shrink-0 items-center justify-center gap-2 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-6 text-base font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-stage)]"
              >
                <span>Browse component reference</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
