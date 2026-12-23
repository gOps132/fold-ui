"use client";

import * as React from "react";
import { Compass, RotateCw } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { COMPONENT_SPECS } from "./data";
import { ReferenceDrawer } from "./reference-drawer";

export type ScenesAProps = {
  speed: number;
  onTogglePageDrawer: () => void;
  pageDrawerOpen: boolean;
};

/**
 * First two scenes for the redesign:
 * - Scene 01 (FoldNav): full-width top-band architectural masthead tied to the page's own header.
 * - Scene 02 (FoldCard): asymmetric 4/8 split with two-sided Seto ferry ticket & Echizen seed packet.
 */
export function ScenesA({ speed, onTogglePageDrawer, pageDrawerOpen }: ScenesAProps) {
  const [controlledFlip, setControlledFlip] = React.useState(false);
  const [issueChoice, setIssueChoice] = React.useState("Issue 04 · Seto Ferries");

  const navSpec = COMPONENT_SPECS["fold-nav"];
  const cardSpec = COMPONENT_SPECS["fold-card"];

  return (
    <>
      {/* SCENE 01: FoldNav — Full-width architectural band tied to the page's own header */}
      <section id="fold-nav" aria-labelledby="fold-nav-title" className="frame scroll-mt-20">
        <div className="leaf grid min-w-0 gap-3.5 p-4 sm:gap-5 sm:p-[var(--pad)]">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div className="max-w-[54ch]">
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                {navSpec.number} · {navSpec.verb}
              </p>
              <h2 id="fold-nav-title" className="t-title mt-1">
                {navSpec.name}
              </h2>
              <p className="mt-2 text-ink-2">{navSpec.summary}</p>
            </div>
            <FoldButton
              variant="ink"
              size="sm"
              onClick={onTogglePageDrawer}
              aria-pressed={pageDrawerOpen}
              data-testid="scene-toggle-page-nav"
              className="text-xs"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {pageDrawerOpen ? "Close this page's header drawer" : "Open this page's header drawer"}
              </span>
            </FoldButton>
          </div>

          {/* Large 12-col live stage (>65% scene area) */}
          <div
            data-demo-box="fold-nav"
            className="min-w-0 border border-[var(--rule-strong)] bg-[var(--stage)] p-3 sm:p-6"
          >
            <div className="border border-[var(--rule)] bg-[var(--paper)]">
              <FoldNav
                sticky={false}
                speed={speed}
                containerClassName="px-4 sm:px-6"
                brand={
                  <span className="inline-flex items-center gap-2 font-semibold tracking-[-0.02em]">
                    <span className="inline-block h-3 w-3 bg-[var(--fold-accent)]" aria-hidden="true" />
                    <span>SHIKOKU PRESS</span>
                  </span>
                }
                subtitle="Quarterly Paper Monograph"
                items={[
                  { href: "#fold-nav", label: "Dispatches", code: "01" },
                  { href: "#fold-card", label: "Specimens", code: "02" },
                  { href: "#fold-dialog", label: "Letters", code: "03" },
                  { href: "#fold-tabs", label: "Archive", code: "05" },
                ]}
                drawerLabel="Catalogue"
                drawerContent={
                  <div className="grid gap-4 sm:grid-cols-3 t-small">
                    {[
                      { code: "ISSUE 04", title: "Seto Ferries", stock: "78 gsm kozo" },
                      { code: "ISSUE 03", title: "Echizen Mills", stock: "92 gsm mitsumata" },
                      { code: "ISSUE 02", title: "Inland Post", stock: "68 gsm gampi" },
                    ].map((issue) => (
                      <button
                        key={issue.code}
                        type="button"
                        onClick={() => setIssueChoice(`${issue.code} · ${issue.title}`)}
                        className="border border-current/25 p-3 text-left transition-colors hover:border-current"
                      >
                        <p className="font-mono text-[0.68rem] uppercase opacity-75">{issue.code}</p>
                        <p className="mt-1 font-semibold">{issue.title}</p>
                        <p className="mt-0.5 text-xs opacity-80">{issue.stock}</p>
                      </button>
                    ))}
                  </div>
                }
                action={
                  <FoldButton variant="primary" size="sm" className="text-xs">
                    Subscribe
                  </FoldButton>
                }
              />

              <div className="grid gap-2.5 p-3.5 sm:grid-cols-12 sm:gap-3 sm:p-6">
                <div className="sm:col-span-8">
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.05em] text-ink-2">
                    Live embedded masthead
                  </p>
                  <p className="mt-0.5 text-base font-semibold tracking-[-0.02em] text-ink sm:mt-1 sm:text-lg">
                    {issueChoice}
                  </p>
                  <p className="mt-1 t-small text-ink-2">
                    Open Catalogue above or resize to phone width to test the hinged flap. Both use
                    opaque paper stock tinted by the active Wada palette&apos;s nav dye.
                  </p>
                </div>
                <div className="hidden items-end sm:col-span-4 sm:flex sm:justify-end">
                  <span className="border border-[var(--rule)] bg-[var(--sheet)] px-3 py-1.5 font-mono text-[0.7rem] text-ink-2">
                    Escape returns focus to trigger
                  </span>
                </div>
              </div>
            </div>
          </div>

          <ReferenceDrawer spec={navSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 02: FoldCard — Asymmetric 4/8 split: Seto ferry ticket & Echizen seed packet */}
      <section id="fold-card" aria-labelledby="fold-card-title" className="frame scroll-mt-20 lg:grid-cols-12">
        <div className="leaf flex min-w-0 flex-col justify-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-4">
          <div className="space-y-2 sm:space-y-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
              {cardSpec.number} · {cardSpec.verb}
            </p>
            <h2 id="fold-card-title" className="t-title">
              {cardSpec.name}
            </h2>
            <p className="text-ink-2">{cardSpec.summary}</p>
          </div>

          <div className="space-y-2.5 border-t border-[var(--rule)] pt-3 sm:space-y-3 sm:pt-4">
            <p className="hidden font-mono text-[0.7rem] uppercase tracking-[0.05em] text-ink-2 sm:block">
              Controlled toggle
            </p>
            <p className="hidden t-small text-ink-2 sm:block">
              Drag either specimen sideways, press Turn over on the card, or flip the seed packet
              externally below.
            </p>
            <FoldButton
              variant="secondary"
              size="sm"
              onClick={() => setControlledFlip((v) => !v)}
              data-testid="controlled-card-toggle"
              className="text-xs"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Flip seed packet ({controlledFlip ? "back" : "front"})</span>
            </FoldButton>
          </div>
        </div>

        {/* 8-col two-object stage (~67% width) */}
        <div className="leaf grid min-w-0 content-start gap-3.5 bg-[var(--stage)] p-3.5 sm:gap-5 sm:p-[var(--pad)] lg:col-span-8">
          <div
            data-demo-box="fold-card"
            className="grid min-w-0 gap-3.5 sm:grid-cols-2 sm:gap-5"
          >
            {/* Object A: Uncontrolled Two-Sided Seto Inland Ferry Boarding Pass */}
            <FoldCard
              title="Seto Inland Ferry Boarding Pass"
              frontTone="surface"
              backTone="celadon"
              speed={speed}
              front={
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase tracking-[0.05em] text-ink-2">
                    <span>SETO LINE · PASS 0812</span>
                    <span>UNCONTROLLED</span>
                  </div>
                  <div>
                    <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">
                      Takamatsu to Naoshima
                    </p>
                    <p className="mt-1 t-small text-ink-2">
                      Deck passenger ticket · single crossing
                    </p>
                  </div>
                  <dl className="fold-seam grid grid-cols-3 gap-2 pt-3 font-mono text-xs">
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Departs</dt>
                      <dd className="mt-0.5 font-semibold text-ink">08:12</dd>
                    </div>
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Pier</dt>
                      <dd className="mt-0.5 font-semibold text-ink">Berth 02</dd>
                    </div>
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Vessel</dt>
                      <dd className="mt-0.5 font-semibold text-ink">Asahi</dd>
                    </div>
                  </dl>
                  <div className="flex items-center justify-between gap-2 border border-[var(--rule)] bg-[var(--stage)] px-2.5 py-2 font-mono text-[0.68rem] uppercase text-ink-2">
                    <span>TAKAMATSU PORT</span>
                    <span className="text-ink">50 MIN CROSSING</span>
                  </div>
                </div>
              }
              back={
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase tracking-[0.05em]">
                    <span>BOARDING CONDITIONS</span>
                    <span>REVERSE FACE</span>
                  </div>
                  <p className="text-base font-semibold tracking-[-0.015em]">
                    Gate closes ten minutes before horn.
                  </p>
                  <p className="t-small opacity-90">
                    Bicycles board via the aft ramp at Berth 02. Crossing time is 50 minutes to
                    Miyanoura Port. Front controls are marked inert while this reverse face is up.
                  </p>
                  <p className="fold-seam pt-2.5 font-mono text-[0.7rem] break-all opacity-80">
                    SETO_PASS_2026_TAKAMATSU_MIYANOURA_0812_BERTH02
                  </p>
                </div>
              }
            />

            {/* Object B: Controlled Two-Sided Echizen Indigo Seed Packet */}
            <FoldCard
              title="Echizen Indigo Seed Packet"
              frontTone="surface"
              backTone="ochre"
              flipped={controlledFlip}
              onFlippedChange={setControlledFlip}
              speed={speed}
              front={
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase tracking-[0.05em] text-ink-2">
                    <span>TADEAI · DYE CROP</span>
                    <span>CONTROLLED</span>
                  </div>
                  <div>
                    <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">
                      Persicaria tinctoria
                    </p>
                    <p className="mt-1 t-small text-ink-2">
                      Japanese indigo seed packet · spring sowing
                    </p>
                  </div>
                  <dl className="fold-seam grid grid-cols-3 gap-2 pt-3 font-mono text-xs">
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Depth</dt>
                      <dd className="mt-0.5 font-semibold text-ink">6 mm</dd>
                    </div>
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Space</dt>
                      <dd className="mt-0.5 font-semibold text-ink">25 cm</dd>
                    </div>
                    <div>
                      <dt className="text-[0.65rem] uppercase text-ink-2">Days</dt>
                      <dd className="mt-0.5 font-semibold text-ink">10 to 14</dd>
                    </div>
                  </dl>
                  <div className="flex items-center justify-between gap-2 border border-[var(--rule)] bg-[var(--stage)] px-2.5 py-2 font-mono text-[0.68rem] uppercase text-ink-2">
                    <span>FULL SUN · MOIST LOAM</span>
                    <span className="text-ink">LOT 26-B</span>
                  </div>
                </div>
              }
              back={
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase tracking-[0.05em]">
                    <span>SOWING CALENDAR</span>
                    <span>REVERSE FACE</span>
                  </div>
                  <p className="text-base font-semibold tracking-[-0.015em]">
                    First cut when leaves reach deep blue-green.
                  </p>
                  <p className="t-small opacity-90">
                    Sow indoors after late frost in damp loam. Transplant once seedlings hold four
                    true leaves. Keep soil evenly moist through July; a second leaf harvest follows
                    six weeks after the first cut.
                  </p>
                  <p className="fold-seam pt-2.5 font-mono text-[0.7rem] opacity-85">
                    State stays synced with the external Flip seed packet control.
                  </p>
                </div>
              }
            />
          </div>
        </div>

        <div className="leaf lg:col-span-12">
          <ReferenceDrawer spec={cardSpec} speed={speed} />
        </div>
      </section>
    </>
  );
}
