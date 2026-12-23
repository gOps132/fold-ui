"use client";

import * as React from "react";
import { Compass, RotateCw } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { COMPONENT_SPECS } from "./data";
import {
  ReferencePanel,
  ReferenceToggle,
  useReferenceDrawer,
} from "./reference-drawer";

export type ScenesAProps = {
  speed: number;
  onTogglePageDrawer: () => void;
  pageDrawerOpen: boolean;
};

/**
 * Scenes 01 & 02:
 * - Scene 01 (FoldNav): full-frame bright sheet (--sheet) with a real-scale masthead whose
 *   drawer unfolds over most of the block.
 * - Scene 02 (FoldCard): full-frame dyed block (leaf-1) with one large Seto ferry ticket.
 */
export function ScenesA({ speed, onTogglePageDrawer, pageDrawerOpen }: ScenesAProps) {
  const [controlledFlip, setControlledFlip] = React.useState(false);
  const [issueChoice, setIssueChoice] = React.useState("Issue 04 · Seto Ferries");

  const navSpec = COMPONENT_SPECS["fold-nav"];
  const cardSpec = COMPONENT_SPECS["fold-card"];
  const navRef = useReferenceDrawer(navSpec.id);
  const cardRef = useReferenceDrawer(cardSpec.id);

  return (
    <>
      {/* SCENE 01: FoldNav — Full-width real-size header whose drawer unfolds over the block */}
      <section id="fold-nav" aria-labelledby="fold-nav-title" className="frame scroll-mt-20">
        <div className="leaf flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[82svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-nav-title"
                className="font-semibold tracking-[-0.035em] text-ink"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {navSpec.name}
              </h2>
              <p className="text-base text-ink-2 sm:text-lg">{navSpec.summary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <FoldButton
                variant="ink"
                size="sm"
                onClick={onTogglePageDrawer}
                aria-pressed={pageDrawerOpen}
                data-testid="scene-toggle-page-nav"
                className="text-sm"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>
                  {pageDrawerOpen ? "Close page header" : "Open page header"}
                </span>
              </FoldButton>
              <ReferenceToggle
                specId={navSpec.id}
                open={navRef.open}
                panelId={navRef.panelId}
                onToggle={navRef.toggle}
              />
            </div>
          </div>

          {/* Real-scale embedded masthead directly on the block (no nested outer box) */}
          <div data-demo-box="fold-nav" className="min-w-0">
            <div className="border-y border-[var(--rule-strong)] bg-[var(--paper)]">
              <FoldNav
                sticky={false}
                speed={speed}
                containerClassName="px-4 sm:px-6"
                drawerClassName="min-h-[19rem] py-8 sm:min-h-[22rem] sm:py-10"
                brand={
                  <span className="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.02em]">
                    <span className="inline-block h-3.5 w-3.5 bg-[var(--fold-accent)]" aria-hidden="true" />
                    <span>SHIKOKU PRESS</span>
                  </span>
                }
                subtitle="Quarterly Monograph"
                items={[
                  { href: "#fold-nav", label: "Dispatches" },
                  { href: "#fold-card", label: "Specimens" },
                  { href: "#fold-dialog", label: "Letters" },
                  { href: "#fold-tabs", label: "Archive" },
                ]}
                drawerLabel="Catalogue"
                drawerContent={
                  <div className="grid gap-5 sm:grid-cols-3">
                    {[
                      { code: "Issue 04", title: "Seto Ferries", stock: "78 gsm unbleached kozo" },
                      { code: "Issue 03", title: "Echizen Mills", stock: "92 gsm satin mitsumata" },
                      { code: "Issue 02", title: "Inland Post", stock: "68 gsm glazed gampi" },
                    ].map((issue) => (
                      <button
                        key={issue.code}
                        type="button"
                        onClick={() => setIssueChoice(`${issue.code} · ${issue.title}`)}
                        className="border border-current/25 p-5 text-left transition-colors hover:border-current"
                      >
                        <p className="text-sm opacity-75">{issue.code}</p>
                        <p className="mt-2 text-xl font-semibold tracking-[-0.02em]">{issue.title}</p>
                        <p className="mt-2 text-sm opacity-80">{issue.stock}</p>
                      </button>
                    ))}
                  </div>
                }
                action={
                  <FoldButton variant="primary" size="sm" className="text-sm">
                    Subscribe
                  </FoldButton>
                }
              />

              <div className="flex flex-col justify-between gap-4 px-5 py-10 sm:px-8 sm:py-14 lg:min-h-[18rem]">
                <p
                  className="max-w-[20ch] font-semibold tracking-[-0.03em] text-ink"
                  style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.75rem)", lineHeight: 1.08 }}
                >
                  {issueChoice}
                </p>
                <p className="max-w-[50ch] text-base text-ink-2">
                  Open Catalogue above to drop the dyed index flap across this sheet, or toggle this
                  page&apos;s own header drawer at the top right.
                </p>
              </div>
            </div>
          </div>

          <ReferencePanel
            spec={navSpec}
            open={navRef.open}
            hashId={navRef.hashId}
            panelId={navRef.panelId}
            anchorRef={navRef.anchorRef}
            onOpen={() => navRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>

      {/* SCENE 02: FoldCard — One full-frame dyed block, one large two-sided ferry ticket */}
      <section id="fold-card" aria-labelledby="fold-card-title" className="frame scroll-mt-20">
        <div className="leaf leaf-1 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[84svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-card-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {cardSpec.name}
              </h2>
              <p className="text-base opacity-85 sm:text-lg">{cardSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={cardSpec.id}
              open={cardRef.open}
              panelId={cardRef.panelId}
              onToggle={cardRef.toggle}
            />
          </div>

          {/* Dominant single object: ~64% frame width on desktop, no outer demo box */}
          <div
            data-demo-box="fold-card"
            className="mx-auto flex w-full max-w-[50rem] flex-col items-center gap-5 py-2 lg:w-[64%]"
          >
            <FoldCard
              size="lg"
              title="Seto Inland Ferry Boarding Pass"
              frontTone="surface"
              backTone="cypress"
              flipped={controlledFlip}
              onFlippedChange={setControlledFlip}
              speed={speed}
              className="w-full"
              front={
                <div className="space-y-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-ink-2">Seto Inland Line</span>
                    <span className="font-mono text-sm tabular-nums text-ink-2">¥620</span>
                  </div>

                  <div className="space-y-2">
                    <p
                      className="font-semibold tracking-[-0.03em] text-ink"
                      style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.75rem)", lineHeight: 1.08 }}
                    >
                      Takamatsu to Naoshima
                    </p>
                    <p className="text-base text-ink-2">
                      Deck passenger ticket, single crossing to Miyanoura Port.
                    </p>
                  </div>

                  <dl className="fold-seam grid grid-cols-3 gap-4 pt-5">
                    <div>
                      <dt className="text-sm text-ink-2">Departs</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink sm:text-xl">
                        08:12
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-ink-2">Crossing</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink sm:text-xl">
                        50 min
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-ink-2">Berth</dt>
                      <dd className="mt-1 text-lg font-semibold text-ink sm:text-xl">Pier 02</dd>
                    </div>
                  </dl>
                </div>
              }
              back={
                <div className="space-y-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <span className="text-sm font-medium opacity-85">Boarding conditions</span>
                    <span className="font-mono text-sm tabular-nums opacity-85">Pier 02</span>
                  </div>

                  <div className="space-y-2">
                    <p
                      className="font-semibold tracking-[-0.03em]"
                      style={{ fontSize: "clamp(1.65rem, 3vw, 2.5rem)", lineHeight: 1.1 }}
                    >
                      Gate closes ten minutes before horn.
                    </p>
                    <p className="text-base opacity-90">
                      Bicycles roll onto the aft deck via the starboard ramp. Present this stub at
                      Miyanoura Pier when disembarking.
                    </p>
                  </div>

                  <dl className="fold-seam grid grid-cols-2 gap-4 pt-5 sm:grid-cols-3">
                    <div>
                      <dt className="text-sm opacity-80">Vessel</dt>
                      <dd className="mt-1 text-lg font-semibold">Asahi</dd>
                    </div>
                    <div>
                      <dt className="text-sm opacity-80">Arrival</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">09:02</dd>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <dt className="text-sm opacity-80">Fare</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold tabular-nums">¥620</dd>
                    </div>
                  </dl>
                </div>
              }
            />

            <div className="flex w-full justify-end pt-1">
              <FoldButton
                variant="secondary"
                size="sm"
                onClick={() => setControlledFlip((v) => !v)}
                data-testid="controlled-card-toggle"
                className="text-sm"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                <span>{controlledFlip ? "Show front face" : "Turn to dyed back"}</span>
              </FoldButton>
            </div>
          </div>

          <ReferencePanel
            spec={cardSpec}
            open={cardRef.open}
            hashId={cardRef.hashId}
            panelId={cardRef.panelId}
            anchorRef={cardRef.anchorRef}
            onOpen={() => cardRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>
    </>
  );
}
