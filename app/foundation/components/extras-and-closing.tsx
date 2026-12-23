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
import {
  ReferencePanel,
  ReferenceToggle,
  useReferenceDrawer,
} from "./reference-drawer";

const LazyOrigamiCanvas = dynamic(() => import("./lazy-origami-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center bg-[var(--stage)] text-sm text-ink-2">
      Loading uncut-sheet canvas...
    </div>
  ),
});

export type ExtrasAndClosingProps = {
  speed: number;
  grain: number;
};

/**
 * Bottom half of /foundation:
 * 1. Engineering band: #primitives (--stage) + #origami-figure (--sheet, lazy-loaded).
 * 2. Closing scene (#closing on leaf-1): one cohesive working page combining real
 *    foundation components, followed by a contrasting --stage footer linking to /concept.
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

  const primitivesRef = useReferenceDrawer(primitivesSpec.id);
  const origamiRef = useReferenceDrawer(origamiSpec.id);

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
      {/* ENGINEERING BAND: Primitives (--stage) + Optional OrigamiFigure (--sheet) */}
      <div className="frame lg:grid-cols-12">
        {/* Left 6 cols: #primitives */}
        <section
          id="primitives"
          aria-labelledby="primitives-title"
          className="leaf flex min-w-0 flex-col justify-between gap-6 bg-[var(--stage)] px-5 py-8 scroll-mt-20 sm:px-8 sm:py-10 lg:col-span-6 lg:px-10 lg:py-12"
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[38ch] space-y-2">
                <h2
                  id="primitives-title"
                  className="font-semibold tracking-[-0.03em] text-ink"
                  style={{ fontSize: "clamp(1.65rem, 2.8vw, 2.25rem)", lineHeight: 1.08 }}
                >
                  {primitivesSpec.name}
                </h2>
                <p className="text-base text-ink-2">{primitivesSpec.summary}</p>
              </div>
              <ReferenceToggle
                specId={primitivesSpec.id}
                open={primitivesRef.open}
                panelId={primitivesRef.panelId}
                onToggle={primitivesRef.toggle}
              />
            </div>

            <div data-demo-box="primitives" className="grid min-w-0 gap-4">
              <div className="flex flex-wrap gap-2.5">
                <FoldButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setHingeOpen((v) => !v)}
                  data-testid="primitive-hinge-toggle"
                  className="text-sm"
                >
                  {hingeOpen ? "Close hinge" : "Open hinge"}
                </FoldButton>
                <FoldButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setTurnBack((v) => !v)}
                  data-testid="primitive-turn-toggle"
                  className="text-sm"
                >
                  Turn leaf ({turnBack ? "back" : "front"})
                </FoldButton>
              </div>

              <Crease mode="hinge" edge="top" open={hingeOpen} speed={speed}>
                <Sheet tone="celadon" className="border border-[var(--rule)] p-4 text-sm">
                  Hinged leaf with layout-coupled foreshortening.
                </Sheet>
              </Crease>

              <Crease
                mode="turn"
                axis="y"
                flipped={turnBack}
                onFlippedChange={setTurnBack}
                speed={speed}
                className="min-h-[6.5rem]"
              >
                <Face side="front">
                  <Sheet tone="surface" className="border border-[var(--rule)] p-4 text-sm">
                    <strong className="block text-base text-ink">Face A</strong>
                    Drag sideways or press Turn leaf above.
                  </Sheet>
                </Face>
                <Face side="back">
                  <Sheet tone="ochre" className="border border-[var(--rule)] p-4 text-sm">
                    <strong className="block text-base">Face B</strong>
                    Reverse face takes focus while the front stays behind the crease.
                  </Sheet>
                </Face>
              </Crease>
            </div>
          </div>

          <ReferencePanel
            spec={primitivesSpec}
            open={primitivesRef.open}
            hashId={primitivesRef.hashId}
            panelId={primitivesRef.panelId}
            anchorRef={primitivesRef.anchorRef}
            onOpen={() => primitivesRef.setOpen(true)}
            speed={speed}
          />
        </section>

        {/* Right 6 cols: #origami-figure (lazy-loaded on click) */}
        <section
          id="origami-figure"
          aria-labelledby="origami-figure-title"
          className="leaf flex min-w-0 flex-col justify-between gap-6 px-5 py-8 scroll-mt-20 sm:px-8 sm:py-10 lg:col-span-6 lg:px-10 lg:py-12"
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[38ch] space-y-2">
                <h2
                  id="origami-figure-title"
                  className="font-semibold tracking-[-0.03em] text-ink"
                  style={{ fontSize: "clamp(1.65rem, 2.8vw, 2.25rem)", lineHeight: 1.08 }}
                >
                  {origamiSpec.name}
                </h2>
                <p className="text-base text-ink-2">{origamiSpec.summary}</p>
              </div>
              <ReferenceToggle
                specId={origamiSpec.id}
                open={origamiRef.open}
                panelId={origamiRef.panelId}
                onToggle={origamiRef.toggle}
              />
            </div>

            <div data-demo-box="origami-figure" className="grid min-w-0 gap-3">
              {loadSolver ? (
                <LazyOrigamiCanvas grain={grain} />
              ) : (
                <div className="flex min-h-[15rem] flex-col items-center justify-between gap-5 bg-[var(--stage)] p-6 text-center sm:min-h-[18rem] sm:p-8">
                  <p className="text-sm text-ink-2">Uncut-sheet solver loads only on request.</p>
                  <svg
                    viewBox="0 0 180 120"
                    className="h-28 w-44"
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
                      strokeWidth="1.4"
                    />
                    <line
                      x1="30"
                      y1="50"
                      x2="150"
                      y2="50"
                      stroke="var(--rule-strong)"
                      strokeOpacity="0.6"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <FoldButton
                    variant="ink"
                    size="sm"
                    onClick={() => setLoadSolver(true)}
                    data-testid="load-origami-solver"
                    className="text-sm"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Load uncut-sheet canvas</span>
                  </FoldButton>
                </div>
              )}
            </div>
          </div>

          <ReferencePanel
            spec={origamiSpec}
            open={origamiRef.open}
            hashId={origamiRef.hashId}
            panelId={origamiRef.panelId}
            anchorRef={origamiRef.anchorRef}
            onOpen={() => origamiRef.setOpen(true)}
            speed={speed}
          />
        </section>
      </div>

      {/* CLOSING SCENE: Full-frame dyed block housing one cohesive working mini-page */}
      <section id="closing" aria-labelledby="closing-title" className="frame scroll-mt-20">
        <div className="leaf leaf-1 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[54ch] space-y-2">
              <h2
                id="closing-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                Kamo Paper Mill
              </h2>
              <p className="text-base opacity-85 sm:text-lg">
                Six components working together on one sheet, built from the same registry files.
              </p>
            </div>
            <Link
              href="/concept"
              data-testid="closing-concept-link"
              className="press inline-flex min-h-11 items-center gap-2 border border-current px-5 text-sm font-medium transition-opacity hover:opacity-85"
            >
              <span>Open full /concept site</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Complete working mini-page inside one sharp frame */}
          <Sheet
            tone="stage"
            data-demo-box="closing-composite"
            className="min-w-0"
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
                { href: "#closing", label: "Swatches" },
                { href: "/concept", label: "Orihon Folio" },
                { href: "/sdk", label: "Origami SDK" },
              ]}
              drawerLabel="Mill Hours"
              drawerContent={
                <p className="text-base">
                  Open Tuesday to Saturday, 09:00 to 17:00. Sample quires ship folded in heavy kraft
                  sleeves every Friday afternoon.
                </p>
              }
            />

            <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-12 lg:p-8">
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
                            <div className="space-y-2.5">
                              <p className="text-sm text-ink-2">Folio A · 6 sheets</p>
                              <p className="text-xl font-semibold tracking-[-0.02em] text-ink">
                                Unbleached Kozo and Mist Dye
                              </p>
                              <p className="text-sm text-ink-2">
                                Turn this specimen over to inspect weight and grain direction.
                              </p>
                            </div>
                          }
                          back={
                            <div className="space-y-2.5">
                              <p className="text-sm opacity-85">Reverse specification</p>
                              <p className="text-base">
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
                            <div className="space-y-2.5">
                              <p className="text-sm text-ink-2">Folio B · 4 sheets</p>
                              <p className="text-xl font-semibold tracking-[-0.02em] text-ink">
                                Cedar-Dried Kurotani Board
                              </p>
                              <p className="text-sm text-ink-2">
                                Heavy 140 gsm cover stock scored cleanly for menus and tickets.
                              </p>
                            </div>
                          }
                          back={
                            <div className="space-y-2.5">
                              <p className="text-sm opacity-85">Reverse specification</p>
                              <p className="text-base">
                                Air-dried outdoors on planed cedar planks with visible laid lines on
                                the reverse face.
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
                className="flex min-w-0 flex-col justify-between gap-5 border border-[var(--fold-rule)] bg-[var(--fold-surface)] p-5 text-[var(--fold-ink)] sm:p-6 lg:col-span-5"
              >
                <div className="space-y-1.5">
                  <p className="text-sm text-[var(--fold-ink-muted)]">
                    Edition {activeEdition === "autumn" ? "A · Autumn Swatch" : "B · Winter Heavy"}
                  </p>
                  <p className="text-xl font-semibold tracking-[-0.02em] text-[var(--fold-ink)]">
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
                      className="min-h-12 w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3.5 text-base text-[var(--fold-ink)]"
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
              tone="surface"
              speed={speed}
              footerHint="Press Escape to return to the sample desk"
            >
              <p className="text-base text-ink-2">
                Edition{" "}
                <strong>
                  {activeEdition === "autumn" ? "A (Autumn Swatch)" : "B (Winter Heavy)"}
                </strong>{" "}
                queued for <code>{sampleEmail.trim()}</code>. Nothing was transmitted over the
                network.
              </p>
            </FoldDialog>
          </Sheet>
        </div>

        {/* Footer on contrasting --stage ground */}
        <footer className="leaf flex flex-wrap items-center justify-between gap-4 bg-[var(--stage)] px-5 py-6 sm:px-8 lg:px-14">
          <p className="text-base font-medium text-ink">
            Explore the full editorial site built on these components.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-sm font-medium">
            <Link
              href="/concept"
              className="inline-flex min-h-10 items-center border border-[var(--rule-strong)] bg-[var(--sheet)] px-4 text-ink hover:border-[var(--ink)]"
            >
              /concept example
            </Link>
            <Link
              href="/sdk"
              className="inline-flex min-h-10 items-center border border-[var(--rule)] px-4 text-ink-2 hover:border-[var(--rule-strong)] hover:text-ink"
            >
              /sdk origami engine
            </Link>
            <Link
              href="/llms.txt"
              className="inline-flex min-h-10 items-center border border-[var(--rule)] px-4 text-ink-2 hover:border-[var(--rule-strong)] hover:text-ink"
            >
              /llms.txt
            </Link>
          </div>
        </footer>
      </section>
    </>
  );
}
