"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { Crease, Face, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { COMPONENT_SPECS } from "./data";
import { ReferenceDrawer } from "./reference-drawer";

const LazyOrigamiCanvas = dynamic(() => import("./lazy-origami-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center border border-[var(--rule)] bg-[var(--sheet)] font-mono text-xs text-ink-2">
      Loading uncut-sheet solver...
    </div>
  ),
});

export type ExtrasAndClosingProps = {
  speed: number;
  grain: number;
};

/**
 * Bottom half of /foundation:
 * 1. Engineering band: #primitives (Sheet, Crease, Face) + #origami-figure (lazy-loaded, zero solver on first load).
 * 2. Closing scene (#closing): one cohesive miniature working page combining real FoldNav, FoldTabs,
 *    FoldCard, FoldField, FoldButton, and FoldDialog, linking cleanly to /concept and /llms.txt.
 */
export function ExtrasAndClosing({ speed, grain }: ExtrasAndClosingProps) {
  const [hingeOpen, setHingeOpen] = React.useState(false);
  const [turnBack, setTurnBack] = React.useState(false);
  const [loadSolver, setLoadSolver] = React.useState(false);

  // Closing scene mini-page state
  const [sampleEmail, setSampleEmail] = React.useState("");
  const [sampleError, setSampleError] = React.useState<string | undefined>(undefined);
  const [sampleReceiptOpen, setSampleReceiptOpen] = React.useState(false);
  const [activeEdition, setActiveEdition] = React.useState("autumn");

  const primitivesSpec = COMPONENT_SPECS.primitives;
  const origamiSpec = COMPONENT_SPECS["origami-figure"];

  const handleSampleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sampleEmail.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setSampleError("Enter an email address to receive the sample swatch manifest.");
      return;
    }
    setSampleError(undefined);
    setSampleReceiptOpen(true);
  };

  return (
    <>
      {/* ENGINEERING BAND: Primitives + Optional OrigamiFigure (lazy-loaded) */}
      <div className="frame lg:grid-cols-12">
        {/* Left 6 cols: #primitives */}
        <section
          id="primitives"
          aria-labelledby="primitives-title"
          className="leaf flex min-w-0 flex-col justify-between gap-4 p-4 scroll-mt-20 sm:gap-5 sm:p-[var(--pad)] lg:col-span-6"
        >
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                {primitivesSpec.number} · {primitivesSpec.verb}
              </p>
              <h2 id="primitives-title" className="t-title mt-1">
                {primitivesSpec.name}
              </h2>
              <p className="mt-2 text-ink-2">{primitivesSpec.summary}</p>
            </div>

            <div
              data-demo-box="primitives"
              className="grid min-w-0 gap-4 border border-[var(--rule-strong)] bg-[var(--stage)] p-4"
            >
              <div className="flex flex-wrap gap-2">
                <FoldButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setHingeOpen((v) => !v)}
                  data-testid="primitive-hinge-toggle"
                  className="text-xs"
                >
                  {hingeOpen ? "Close hinge" : "Open hinge"}
                </FoldButton>
                <FoldButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setTurnBack((v) => !v)}
                  data-testid="primitive-turn-toggle"
                  className="text-xs"
                >
                  Turn leaf ({turnBack ? "back" : "front"})
                </FoldButton>
              </div>

              <Crease mode="hinge" edge="top" open={hingeOpen} speed={speed}>
                <Sheet tone="celadon" className="border border-[var(--rule)] p-3 t-small">
                  Raw <code>&lt;Crease mode=&quot;hinge&quot;&gt;</code> with layout-coupled
                  foreshortening.
                </Sheet>
              </Crease>

              <Crease
                mode="turn"
                axis="y"
                flipped={turnBack}
                onFlippedChange={setTurnBack}
                speed={speed}
                className="min-h-[5.5rem]"
              >
                <Face side="front">
                  <Sheet tone="surface" className="border border-[var(--rule)] p-3.5 t-small">
                    <strong className="block text-ink">Face A</strong>
                    Drag sideways or press Turn leaf above.
                  </Sheet>
                </Face>
                <Face side="back">
                  <Sheet tone="ochre" className="border border-[var(--rule)] p-3.5 t-small">
                    <strong className="block">Face B</strong>
                    Front face is now inert behind the vertical crease.
                  </Sheet>
                </Face>
              </Crease>
            </div>
          </div>

          <ReferenceDrawer spec={primitivesSpec} speed={speed} />
        </section>

        {/* Right 6 cols: #origami-figure (zero solver on initial load) */}
        <section
          id="origami-figure"
          aria-labelledby="origami-figure-title"
          className="leaf flex min-w-0 flex-col justify-between gap-4 p-4 scroll-mt-20 sm:gap-5 sm:p-[var(--pad)] lg:col-span-6"
        >
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                {origamiSpec.number} · {origamiSpec.verb}
              </p>
              <h2 id="origami-figure-title" className="t-title mt-1">
                {origamiSpec.name}
              </h2>
              <p className="mt-2 text-ink-2">{origamiSpec.summary}</p>
            </div>

            <div
              data-demo-box="origami-figure"
              className="grid min-w-0 gap-3 border border-[var(--rule-strong)] bg-[var(--stage)] p-4"
            >
              {loadSolver ? (
                <LazyOrigamiCanvas grain={grain} />
              ) : (
                <div className="flex min-h-[11.5rem] flex-col items-center justify-between gap-3 border border-[var(--rule)] bg-[var(--sheet)] p-4 text-center sm:min-h-[16rem] sm:gap-4 sm:p-5">
                  <p className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink-2">
                    Solver deferred · 0 KB loaded on first paint
                  </p>
                  <svg
                    viewBox="0 0 180 120"
                    className="h-20 w-32 sm:h-28 sm:w-44"
                    aria-hidden="true"
                  >
                    <polygon
                      points="90,8 108,46 150,50 118,78 128,114 90,94 52,114 62,78 30,50 72,46"
                      fill="var(--fold-back)"
                      stroke="var(--rule-strong)"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="90"
                      y1="8"
                      x2="90"
                      y2="94"
                      stroke="var(--accent)"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="30"
                      y1="50"
                      x2="150"
                      y2="50"
                      stroke="var(--rule-strong)"
                      strokeOpacity="0.6"
                      strokeWidth="1"
                    />
                  </svg>
                  <FoldButton
                    variant="ink"
                    size="sm"
                    onClick={() => setLoadSolver(true)}
                    data-testid="load-origami-solver"
                    className="text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Load uncut-sheet canvas</span>
                  </FoldButton>
                </div>
              )}
            </div>
          </div>

          <ReferenceDrawer spec={origamiSpec} speed={speed} />
        </section>
      </div>

      {/* CLOSING SCENE: One cohesive miniature working page combining components + link to /concept */}
      <section id="closing" aria-labelledby="closing-title" className="frame scroll-mt-20">
        <div className="leaf grid min-w-0 gap-4 p-4 sm:gap-5 sm:p-[var(--pad)]">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div className="max-w-[58ch]">
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                Together on one sheet
              </p>
              <h2 id="closing-title" className="t-title mt-1">
                Kamo Paper Mill · Sample Desk
              </h2>
              <p className="mt-2 text-ink-2">
                Six real foundation components composed inside one page frame: navigation bar,
                leporello tabs, reversible specimen card, dispatch field, corner-fold button, and
                confirmation letter dialog.
              </p>
            </div>
            <Link
              href="/concept"
              data-testid="closing-concept-link"
              className="press inline-flex min-h-10 items-center gap-2 border border-[var(--rule-strong)] bg-[var(--block-1)] px-4 text-xs font-medium text-[var(--on-block-1)] transition-opacity hover:opacity-90"
            >
              <span>Open full /concept site</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Complete working mini-page inside one sharp architectural frame */}
          <div
            data-demo-box="closing-composite"
            className="min-w-0 border border-[var(--rule-strong)] bg-[var(--paper)]"
          >
            <FoldNav
              sticky={false}
              speed={speed}
              containerClassName="px-4 sm:px-6"
              brand={
                <span className="inline-flex items-center gap-2 font-semibold tracking-[-0.02em]">
                  <Layers className="h-4 w-4 text-[var(--fold-accent)]" aria-hidden="true" />
                  <span>KAMO PAPER MILL</span>
                </span>
              }
              items={[
                { href: "#closing", label: "Swatches", code: "01" },
                { href: "/concept", label: "Orihon Folio", code: "02" },
                { href: "/sdk", label: "Origami SDK", code: "03" },
              ]}
              drawerLabel="Mill Hours"
              drawerContent={
                <p className="t-small">
                  Open Tuesday to Saturday, 09:00 to 17:00. Sample quires ship folded in heavy kraft
                  sleeves every Friday afternoon.
                </p>
              }
            />

            <div className="grid gap-3.5 p-3 sm:gap-5 sm:p-6 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <FoldTabs
                  label="Sample desk editions"
                  value={activeEdition}
                  onValueChange={setActiveEdition}
                  tone="surface"
                  speed={speed}
                  items={[
                    {
                      id: "autumn",
                      code: "A",
                      label: "Autumn Swatch",
                      panel: (
                        <FoldCard
                          title="Autumn Swatch Card"
                          frontTone="surface"
                          backTone="celadon"
                          speed={speed}
                          front={
                            <div className="space-y-2">
                              <p className="font-mono text-[0.68rem] uppercase text-ink-2">
                                Folio A · 6 sheets
                              </p>
                              <p className="text-lg font-semibold tracking-[-0.02em]">
                                Unbleached Kozo & Mist Dye
                              </p>
                              <p className="t-small text-ink-2">
                                Turn this specimen over to inspect weight and grain direction.
                              </p>
                            </div>
                          }
                          back={
                            <div className="space-y-2">
                              <p className="font-mono text-[0.68rem] uppercase">
                                Spec Sheet · Reverse
                              </p>
                              <p className="t-small">
                                78 gsm long-grain sheets trimmed to 148 x 210 mm, neutral pH, ready
                                for letterpress or ink brush.
                              </p>
                            </div>
                          }
                        />
                      ),
                    },
                    {
                      id: "winter",
                      code: "B",
                      label: "Winter Heavy",
                      panel: (
                        <FoldCard
                          title="Winter Heavy Card"
                          frontTone="surface"
                          backTone="ochre"
                          speed={speed}
                          front={
                            <div className="space-y-2">
                              <p className="font-mono text-[0.68rem] uppercase text-ink-2">
                                Folio B · 4 sheets
                              </p>
                              <p className="text-lg font-semibold tracking-[-0.02em]">
                                Cedar-Dried Kurotani Board
                              </p>
                              <p className="t-small text-ink-2">
                                Heavy 140 gsm cover stock scored cleanly for menus and tickets.
                              </p>
                            </div>
                          }
                          back={
                            <div className="space-y-2">
                              <p className="font-mono text-[0.68rem] uppercase">
                                Spec Sheet · Reverse
                              </p>
                              <p className="t-small">
                                Air-dried outdoors on planed cedar planks; visible horizontal laid
                                lines on the reverse face.
                              </p>
                            </div>
                          }
                        />
                      ),
                    },
                  ]}
                />
              </div>

              <form
                onSubmit={handleSampleRequest}
                noValidate
                className="flex min-w-0 flex-col justify-between gap-4 border border-[var(--rule)] bg-[var(--sheet)] p-4 sm:p-5 lg:col-span-5"
              >
                <div className="space-y-2">
                  <p className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink-2">
                    Direct sample desk · Edition {activeEdition === "autumn" ? "A" : "B"}
                  </p>
                  <p className="text-base font-semibold text-ink">
                    Send swatch manifest to your studio
                  </p>
                </div>

                <FoldField
                  label="Studio email"
                  required
                  error={sampleError}
                  speed={speed}
                >
                  {(aria) => (
                    <input
                      {...aria}
                      type="email"
                      value={sampleEmail}
                      onChange={(e) => {
                        setSampleEmail(e.target.value);
                        if (sampleError && e.target.value.includes("@")) {
                          setSampleError(undefined);
                        }
                      }}
                      placeholder="studio@example.org"
                      data-testid="closing-email-input"
                      className="min-h-11 w-full border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 text-sm text-[var(--fold-ink)]"
                    />
                  )}
                </FoldField>

                <FoldButton
                  type="submit"
                  variant="primary"
                  data-testid="closing-submit-btn"
                  className="w-full justify-center"
                >
                  Prepare sample letter
                </FoldButton>
              </form>
            </div>

            <FoldDialog
              open={sampleReceiptOpen}
              onOpenChange={setSampleReceiptOpen}
              title="Swatch manifest prepared"
              kicker="Kamo Paper Mill · Closing Scene"
              tone="surface"
              speed={speed}
              footerHint="Escape returns focus to the Prepare sample letter button"
            >
              <p className="t-small text-ink-2">
                Edition <strong>{activeEdition === "autumn" ? "A (Autumn Swatch)" : "B (Winter Heavy)"}</strong>{" "}
                queued for <code>{sampleEmail.trim()}</code>. Nothing was transmitted over the
                network; this page is a local interactive showcase.
              </p>
            </FoldDialog>
          </div>
        </div>

        {/* Footer navigation band linking cleanly to /concept and /llms.txt */}
        <footer className="leaf leaf-1 flex flex-wrap items-center justify-between gap-4 py-5">
          <div>
            <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] opacity-75">
              Continue exploring
            </p>
            <p className="mt-1 text-base font-semibold">
              See the full Orihon editorial site built on these exact components.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
            <Link
              href="/concept"
              className="border border-current px-3.5 py-2 hover:opacity-80"
            >
              /concept example
            </Link>
            <Link
              href="/sdk"
              className="border border-current/45 px-3.5 py-2 hover:border-current"
            >
              /sdk origami engine
            </Link>
            <Link
              href="/llms.txt"
              className="border border-current/45 px-3.5 py-2 hover:border-current"
            >
              /llms.txt
            </Link>
          </div>
        </footer>
      </section>
    </>
  );
}
