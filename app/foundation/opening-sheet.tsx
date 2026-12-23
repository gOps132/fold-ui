"use client";

import * as React from "react";
import { ArrowDown, MoveHorizontal, RotateCw } from "lucide-react";
import { Command } from "@/components/landing/copy";
import { watchScroll } from "@/registry/fold-ui/lib/fold-ui/origami/scroll";
import { clamp01 } from "@/registry/fold-ui/lib/fold-ui/paper";
import { useFoldMotion, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { REGISTRY_BASE } from "./data";

type PanelRefs = {
  leaf: HTMLDivElement | null;
  front: HTMLDivElement | null;
  back: HTMLDivElement | null;
  shade: HTMLDivElement | null;
};

type PanelWindow = {
  axis: "x" | "y";
  dir: 1 | -1;
  start: number;
  end: number;
};

const PANELS: readonly PanelWindow[] = [
  { axis: "x", dir: -1, start: 0.0, end: 0.46 }, // Panel 0: top masthead crease -> FoldNav
  { axis: "y", dir: 1, start: 0.14, end: 0.78 }, // Panel 1: left valley crease -> FoldCard
  { axis: "y", dir: -1, start: 0.34, end: 1.0 }, // Panel 2: right crease -> FoldField + FoldButton
];

function paintPanel(
  refs: PanelRefs,
  spec: PanelWindow,
  globalP: number,
  reduced: boolean,
) {
  const { leaf, front, back, shade } = refs;
  if (!leaf || !front || !back) return;

  const lp = clamp01((globalP - spec.start) / (spec.end - spec.start));
  const backRot = spec.axis === "x" ? "rotateX(180deg)" : "rotateY(180deg)";

  if (reduced) {
    leaf.style.transform = "";
    leaf.style.willChange = "";
    front.style.transform = "";
    back.style.transform = "";
    front.style.visibility = lp >= 0.99 ? "hidden" : "visible";
    back.style.visibility = lp <= 0.01 ? "hidden" : "visible";
    front.style.opacity = (1 - lp).toFixed(3);
    back.style.opacity = lp.toFixed(3);
    front.style.pointerEvents = lp >= 0.5 ? "none" : "auto";
    back.style.pointerEvents = lp >= 0.5 ? "auto" : "none";
    if (shade) shade.style.opacity = "0";
    return;
  }

  front.style.opacity = "";
  back.style.opacity = "";

  if (lp <= 0.002) {
    // Completely flat uncut sheet (front face): strip transforms for crisp type.
    leaf.style.transform = "";
    leaf.style.willChange = "";
    front.style.visibility = "visible";
    front.style.transform = "";
    front.style.pointerEvents = "auto";
    back.style.visibility = "hidden";
    back.style.transform = backRot;
    back.style.pointerEvents = "none";
    if (shade) shade.style.opacity = "0";
    return;
  }

  if (lp >= 0.998) {
    // Completely flat folded interface (back face): strip transforms so nested
    // FoldCard and controls work with zero 3D ancestor flattening.
    leaf.style.transform = "";
    leaf.style.willChange = "";
    front.style.visibility = "hidden";
    front.style.transform = "";
    front.style.pointerEvents = "none";
    back.style.visibility = "visible";
    back.style.transform = "";
    back.style.pointerEvents = "auto";
    if (shade) shade.style.opacity = "0";
    return;
  }

  const angle = lp * 180 * spec.dir;
  const overBack = lp >= 0.5;
  leaf.style.transform =
    spec.axis === "x"
      ? `rotateX(${angle.toFixed(2)}deg)`
      : `rotateY(${angle.toFixed(2)}deg)`;
  leaf.style.willChange = "transform";
  front.style.visibility = overBack ? "hidden" : "visible";
  front.style.transform = "";
  front.style.pointerEvents = "none";
  back.style.visibility = overBack ? "visible" : "hidden";
  back.style.transform = backRot;
  back.style.pointerEvents = "none";

  if (shade) {
    const edgeFactor = Math.sin(lp * Math.PI);
    shade.style.opacity = (edgeFactor * 0.34).toFixed(3);
  }
}

export type OpeningSheetProps = {
  speed: number;
};

/**
 * Full-first-screen opening: one large flat washi sheet with its crease pattern
 * visible. Scrolling (native scroll, zero hijacking) or dragging folds it along
 * those creases into a live, usable interface made of real FoldNav, FoldCard,
 * FoldField, and FoldButton components.
 */
export function OpeningSheet({ speed }: OpeningSheetProps) {
  const reduced = useReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const sheetStageRef = React.useRef<HTMLDivElement>(null);
  const meterFillRef = React.useRef<HTMLDivElement>(null);
  const readoutRef = React.useRef<HTMLSpanElement>(null);

  const panelRefs = React.useRef<[PanelRefs, PanelRefs, PanelRefs]>([
    { leaf: null, front: null, back: null, shade: null },
    { leaf: null, front: null, back: null, shade: null },
    { leaf: null, front: null, back: null, shade: null },
  ]);

  const [panelActive, setPanelActive] = React.useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const panelActiveRef = React.useRef<[boolean, boolean, boolean]>([false, false, false]);
  const [foldedToggle, setFoldedToggle] = React.useState(false);

  // Live state for the embedded real components once folded
  const [heroNote, setHeroNote] = React.useState("");
  const [heroError, setHeroError] = React.useState<string | undefined>(undefined);
  const [heroStamped, setHeroStamped] = React.useState(false);
  const [heroNavSection, setHeroNavSection] = React.useState("Specimen");

  const paintAll = React.useCallback((p: number, isReduced: boolean) => {
    const clamped = clamp01(p);
    let activeChanged = false;
    const nextActive: [boolean, boolean, boolean] = [...panelActiveRef.current];

    for (let i = 0; i < PANELS.length; i++) {
      const spec = PANELS[i];
      paintPanel(panelRefs.current[i], spec, clamped, isReduced);
      const lp = clamp01((clamped - spec.start) / (spec.end - spec.start));
      const isBack = lp >= 0.5;
      if (isBack !== nextActive[i]) {
        nextActive[i] = isBack;
        activeChanged = true;
      }
    }

    if (activeChanged) {
      panelActiveRef.current = nextActive;
      setPanelActive(nextActive);
    }

    if (meterFillRef.current) {
      meterFillRef.current.style.transform = `scaleX(${clamped.toFixed(4)})`;
    }

    if (readoutRef.current) {
      const deg = Math.round(clamped * 180);
      readoutRef.current.textContent =
        deg <= 2
          ? "0 deg flat sheet"
          : deg >= 178
            ? "180 deg live interface"
            : `${deg} deg folding along creases`;
    }

    if (sheetStageRef.current) {
      sheetStageRef.current.dataset.foldProgress = clamped.toFixed(3);
    }
  }, []);

  const motion = useFoldMotion({
    initial: 0,
    speed,
    spring: { damping: 1, response: 0.44 },
    elementRef: sheetStageRef,
    onFrame: paintAll,
  });

  // Initial paint on mount and when reduced-motion preference flips.
  React.useLayoutEffect(() => {
    paintAll(motion.get(), reduced);
  }, [motion, paintAll, reduced]);

  // 1:1 native scroll binding on desktop/tablet tracks (zero scroll hijacking).
  React.useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const readScroll = (): number | null => {
      const rect = track.getBoundingClientRect();
      const stickyHeight = window.innerHeight - 64;
      const travel = rect.height - stickyHeight;
      if (travel < 80) return null; // Mobile has no scroll track spacer; use drag or button.
      return clamp01((64 - rect.top) / travel);
    };

    // Seed initial scroll position synchronously so ResizeObserver fires after
    // a manual button click/drag never snap the sheet back to scroll=0.
    let lastScrollVal: number | null = readScroll();

    const updateFromScroll = () => {
      const s = readScroll();
      if (s === null) return;
      if (lastScrollVal !== null && Math.abs(s - lastScrollVal) < 0.002) return;
      lastScrollVal = s;
      motion.seek(s);
      setFoldedToggle(s >= 0.5);
    };

    const stopWatch = watchScroll(track, updateFromScroll);
    return stopWatch;
  }, [motion]);

  // 1:1 horizontal pointer drag directly on the sheet stage.
  React.useEffect(() => {
    const el = sheetStageRef.current;
    if (!el) return;
    return motion.bindDrag(el, {
      axis: "x",
      span: () => Math.max(180, el.clientWidth * 0.42),
      onCommit: (target) => {
        setFoldedToggle(target === 1);
      },
    });
  }, [motion]);

  const toggleFold = () => {
    const next = motion.get() < 0.5;
    setFoldedToggle(next);
    motion.to(next ? 1 : 0);
  };

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = heroNote.trim();
    if (!cleaned) {
      setHeroError("Enter an edition code such as K-04 to stamp this slip.");
      setHeroStamped(false);
      return;
    }
    setHeroError(undefined);
    setHeroStamped(true);
  };

  const allFolded = panelActive[0] && panelActive[1] && panelActive[2];

  return (
    <section
      ref={trackRef}
      id="top"
      aria-labelledby="opening-title"
      className="relative md:min-h-[155svh]"
    >
      <div className="md:sticky md:top-16 md:flex md:min-h-[calc(100svh-4rem)] md:flex-col md:justify-center md:py-3">
        <div className="frame">
          {/* Editorial header band: short headline, one sentence, install command */}
          <div className="frame lg:grid-cols-12">
            <div className="leaf leaf-1 fold-corner flex flex-col justify-between gap-2 p-4 sm:gap-3 sm:py-5 lg:col-span-7">
              <p className="pr-8 font-mono text-[0.68rem] uppercase tracking-[0.06em] opacity-80 sm:text-[0.72rem]">
                Fold Foundation · Plain CSS 3D
              </p>
              <h1
                id="opening-title"
                className="font-semibold tracking-[-0.04em] text-balance"
                style={{ fontSize: "clamp(1.85rem, 1.3rem + 2.8vw, 3.75rem)", lineHeight: 0.98 }}
              >
                One sheet. Nine components.
              </h1>
            </div>

            <div className="leaf grid min-w-0 content-between gap-2.5 p-4 sm:gap-3 sm:py-5 lg:col-span-5">
              <p className="text-sm leading-snug text-ink-2 sm:text-[0.98rem]">
                Plain HTML on two-sided paper that folds along creases, with no canvas solver.
              </p>
              <Command command={`npx shadcn@latest add ${REGISTRY_BASE}/fold-foundation.json`} />
            </div>
          </div>

          {/* Primary stage: One large uncut washi sheet folding into a live 4-component UI */}
          <div className="leaf bg-[var(--stage)] p-3 sm:p-5">
            <div
              ref={sheetStageRef}
              data-testid="opening-sheet"
              data-fold-progress="0.000"
              className="relative mx-auto flex w-full flex-col-reverse gap-3 touch-pan-y select-none sm:select-text md:flex-col"
            >
              {/* The single uncut rectangular sheet partitioned by visible creases */}
              <div className="grid border border-[var(--rule-strong)] bg-[var(--paper)]">
                {/* PANEL 0: Top horizontal crease H1 -> unfolds real FoldNav */}
                <div
                  className="relative border-b border-[var(--rule-strong)]"
                  style={{ perspective: "1200px" }}
                >
                  <div
                    ref={(el) => {
                      panelRefs.current[0].leaf = el;
                    }}
                    className="grid w-full"
                    style={{ transformStyle: "preserve-3d", transformOrigin: "50% 50%" }}
                  >
                    {/* Front: flat sheet top margin with crease pattern marks */}
                    <div
                      ref={(el) => {
                        panelRefs.current[0].front = el;
                      }}
                      data-opening-face="front"
                      aria-hidden={panelActive[0] || undefined}
                      inert={panelActive[0] || undefined}
                      className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                    >
                      <Sheet
                        tone="surface"
                        className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:min-h-16 sm:px-6 sm:py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="inline-block h-3 w-3 shrink-0 border border-[var(--rule-strong)] bg-[var(--fold-back)]" aria-hidden="true" />
                          <span className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink sm:text-[0.72rem]">
                            H1 · Horizontal valley crease
                          </span>
                        </div>
                        <span className="hidden font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2 sm:inline">
                          Sheet 00 · 78 gsm uncut kozo
                        </span>
                      </Sheet>
                    </div>

                    {/* Back: live embedded FoldNav */}
                    <div
                      ref={(el) => {
                        panelRefs.current[0].back = el;
                      }}
                      data-opening-face="back"
                      aria-hidden={!panelActive[0] || undefined}
                      inert={!panelActive[0] || undefined}
                      className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                    >
                      <FoldNav
                        sticky={false}
                        speed={speed}
                        containerClassName="px-4 sm:px-6"
                        brand={
                          <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-[-0.02em]">
                            <span className="inline-block h-2.5 w-2.5 bg-[var(--fold-accent)]" aria-hidden="true" />
                            <span>KAMO PRESS</span>
                          </span>
                        }
                        items={[
                          { href: "#fold-nav", label: "Masthead", code: "01" },
                          { href: "#fold-card", label: "Cards", code: "02" },
                          { href: "#fold-field", label: "Fields", code: "07" },
                        ]}
                        drawerLabel="Sheets"
                        drawerContent={
                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                            <p>
                              Active folio: <strong>{heroNavSection}</strong>. This bar is a real
                              FoldNav folded out of the top crease.
                            </p>
                            <div className="flex gap-2">
                              {["Specimen", "Bindery", "Archive"].map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setHeroNavSection(s)}
                                  className="border border-current px-2.5 py-1 font-mono text-[0.7rem] uppercase hover:opacity-80"
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                          </div>
                        }
                        className="border-b-0"
                      />
                    </div>

                    <div
                      ref={(el) => {
                        panelRefs.current[0].shade = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none col-start-1 row-start-1 z-20"
                      style={{
                        opacity: 0,
                        background:
                          "linear-gradient(to bottom, rgb(var(--fold-crease) / 0.5), transparent)",
                      }}
                    />
                  </div>
                </div>

                {/* LOWER HALF: Vertical valley crease V1 joining Panel 1 (left) & Panel 2 (right) */}
                <div className="grid md:grid-cols-12">
                  {/* PANEL 1: Left 7 cols -> unfolds real FoldCard */}
                  <div
                    className="relative border-b border-[var(--rule-strong)] md:col-span-7 md:border-b-0 md:border-r"
                    style={{ perspective: "1300px" }}
                  >
                    <div
                      ref={(el) => {
                        panelRefs.current[1].leaf = el;
                      }}
                      data-opening-panel="1"
                      className="grid h-full w-full"
                      style={{ transformStyle: "preserve-3d", transformOrigin: "50% 50%" }}
                    >
                      {/* Front: Uncut sheet left blueprint with visible valley & mountain creases */}
                      <div
                        ref={(el) => {
                          panelRefs.current[1].front = el;
                        }}
                        data-opening-face="front"
                        aria-hidden={panelActive[1] || undefined}
                        inert={panelActive[1] || undefined}
                        className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                      >
                        <Sheet
                          tone="surface"
                          className="relative flex min-h-[6.5rem] flex-col justify-between overflow-hidden p-3.5 sm:min-h-[16.5rem] sm:p-6 lg:min-h-[18.5rem] lg:p-7"
                        >
                          {/* Architectural crease diagram drawn onto the flat sheet */}
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 600 320"
                            preserveAspectRatio="none"
                            className="pointer-events-none absolute inset-0 h-full w-full"
                          >
                            {/* Solid valley folds dividing quadrants cleanly */}
                            <line
                              x1="0"
                              y1="168"
                              x2="600"
                              y2="168"
                              stroke="var(--rule)"
                              strokeWidth="1"
                            />
                            <line
                              x1="390"
                              y1="0"
                              x2="390"
                              y2="320"
                              stroke="var(--rule)"
                              strokeWidth="1"
                            />
                            {/* Dashed mountain crease in lower-right drafting quadrant */}
                            <line
                              x1="390"
                              y1="168"
                              x2="600"
                              y2="320"
                              stroke="var(--rule-strong)"
                              strokeOpacity="0.55"
                              strokeWidth="1"
                              strokeDasharray="6 6"
                            />
                            <line
                              x1="390"
                              y1="0"
                              x2="600"
                              y2="168"
                              stroke="var(--accent)"
                              strokeOpacity="0.65"
                              strokeWidth="1"
                              strokeDasharray="4 4"
                            />
                            {/* Corner registration crosshairs */}
                            <path
                              d="M16 26 V14 H28 M584 294 V306 H572"
                              fill="none"
                              stroke="var(--ink)"
                              strokeOpacity="0.4"
                              strokeWidth="1"
                            />
                          </svg>

                          <div className="relative z-10 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink-2 sm:text-[0.7rem]">
                                V1 · Valley fold · 180 deg turn
                              </p>
                              <p className="mt-1 max-w-[16ch] text-base font-semibold tracking-[-0.02em] text-ink sm:max-w-none sm:text-xl">
                                Two faces on one uncut stock
                              </p>
                            </div>
                            <span className="shrink-0 whitespace-nowrap border border-[var(--rule)] bg-[var(--stage)] px-2 py-0.5 font-mono text-[0.66rem] text-ink">
                              FACE A
                            </span>
                          </div>

                          <div className="relative z-10 mt-3 flex flex-wrap items-end justify-between gap-3 sm:mt-6">
                            <div className="hidden grid-cols-2 gap-x-5 gap-y-0.5 font-mono text-[0.66rem] text-ink-2 sm:grid sm:gap-x-6 sm:text-[0.7rem]">
                              <span>SOLID LINE</span>
                              <span className="text-ink">VALLEY CREASE</span>
                              <span>DASHED LINE</span>
                              <span className="text-ink">MOUNTAIN TURN</span>
                            </div>
                            <span className="font-mono text-xs text-ink-2 sm:hidden">
                              SOLID VALLEY · DASHED MOUNTAIN
                            </span>
                            <span className="font-mono text-2xl font-semibold tracking-[-0.04em] text-[var(--rule-strong)] sm:text-4xl">
                              00
                            </span>
                          </div>
                        </Sheet>
                      </div>

                      {/* Back: Real interactive FoldCard */}
                      <div
                        ref={(el) => {
                          panelRefs.current[1].back = el;
                        }}
                        data-opening-face="back"
                        aria-hidden={!panelActive[1] || undefined}
                        inert={!panelActive[1] || undefined}
                        className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                      >
                        <div className="flex h-full flex-col justify-center bg-[var(--stage)] p-4 sm:p-6">
                          <FoldCard
                            title="Opening paper specimen"
                            frontTone="surface"
                            backTone="celadon"
                            speed={speed}
                            front={
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase text-ink-2">
                                  <span>Real FoldCard</span>
                                  <span>Lot 14 · 78 gsm</span>
                                </div>
                                <h2 className="text-lg font-semibold tracking-[-0.02em]">
                                  Echizen kozo, front face
                                </h2>
                                <p className="t-small text-ink-2">
                                  Now that the opening sheet is folded, this card is live. Drag it
                                  sideways or press Turn over to read the reverse stock.
                                </p>
                              </div>
                            }
                            back={
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase">
                                  <span>Reverse stock</span>
                                  <span>Inert front</span>
                                </div>
                                <h2 className="text-lg font-semibold tracking-[-0.02em]">
                                  Front face is now inert
                                </h2>
                                <p className="t-small opacity-90">
                                  Tab focus stays on this visible side while the front face is
                                  hidden behind the crease.
                                </p>
                              </div>
                            }
                          />
                        </div>
                      </div>

                      <div
                        ref={(el) => {
                          panelRefs.current[1].shade = el;
                        }}
                        aria-hidden="true"
                        className="pointer-events-none col-start-1 row-start-1 z-20"
                        style={{
                          opacity: 0,
                          background:
                            "linear-gradient(to left, rgb(var(--fold-crease) / 0.55), transparent 65%)",
                        }}
                      />
                    </div>
                  </div>

                  {/* PANEL 2: Right 5 cols -> unfolds real FoldField + FoldButton */}
                  <div className="relative md:col-span-5" style={{ perspective: "1300px" }}>
                    <div
                      ref={(el) => {
                        panelRefs.current[2].leaf = el;
                      }}
                      data-opening-panel="2"
                      className="grid h-full w-full"
                      style={{ transformStyle: "preserve-3d", transformOrigin: "50% 50%" }}
                    >
                      {/* Front: Uncut sheet right half with turned dog-ear preview */}
                      <div
                        ref={(el) => {
                          panelRefs.current[2].front = el;
                        }}
                        data-opening-face="front"
                        aria-hidden={panelActive[2] || undefined}
                        inert={panelActive[2] || undefined}
                        className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                      >
                        <Sheet
                          tone="surface"
                          className="fold-corner relative flex min-h-[6.5rem] flex-col justify-between overflow-hidden p-3.5 sm:min-h-[16.5rem] sm:p-6 lg:min-h-[18.5rem] lg:p-7"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 420 320"
                            preserveAspectRatio="none"
                            className="pointer-events-none absolute inset-0 h-full w-full"
                          >
                            <line
                              x1="0"
                              y1="168"
                              x2="420"
                              y2="168"
                              stroke="var(--rule)"
                              strokeWidth="1"
                            />
                            <line
                              x1="0"
                              y1="320"
                              x2="420"
                              y2="168"
                              stroke="var(--rule-strong)"
                              strokeOpacity="0.45"
                              strokeWidth="1"
                              strokeDasharray="6 6"
                            />
                            <rect
                              x="24"
                              y="188"
                              width="372"
                              height="108"
                              fill="none"
                              stroke="var(--rule)"
                              strokeWidth="1"
                            />
                          </svg>

                          <div className="relative z-10 pr-10">
                            <p className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink-2 sm:text-[0.7rem]">
                              V2 · Right leaf + folded edge
                            </p>
                            <p className="mt-1 text-sm font-semibold tracking-[-0.015em] text-ink sm:text-base">
                              Scroll or drag sideways to fold this sheet into working controls.
                            </p>
                          </div>

                          <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5 font-mono text-[0.68rem] text-ink-2 sm:mt-6 sm:pt-3 sm:text-[0.7rem]">
                            <span className="inline-flex items-center gap-1.5 text-ink">
                              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Drag 1:1</span>
                            </span>
                            <span className="hidden items-center gap-1 md:inline-flex">
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>or scroll</span>
                            </span>
                          </div>
                        </Sheet>
                      </div>

                      {/* Back: Real interactive FoldField + FoldButton */}
                      <div
                        ref={(el) => {
                          panelRefs.current[2].back = el;
                        }}
                        data-opening-face="back"
                        aria-hidden={!panelActive[2] || undefined}
                        inert={!panelActive[2] || undefined}
                        className="col-start-1 row-start-1 grid min-w-0 [backface-visibility:hidden]"
                      >
                        <Sheet
                          tone="surface"
                          className="flex h-full flex-col justify-between gap-4 p-4 sm:p-6"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                              <span>Real FoldField + FoldButton</span>
                              <span>Lot K-04</span>
                            </div>
                            <p className="text-sm font-semibold text-ink">
                              Try submitting empty to unfold the folded-back error edge.
                            </p>
                            <div className="border-y border-[var(--rule)] py-2 font-mono text-[0.68rem] uppercase tracking-[0.05em] text-ink-2">
                              Stock: 78 gsm unbleached kozo · Deckle edge
                            </div>
                          </div>

                          <form onSubmit={handleHeroSubmit} noValidate className="space-y-3">
                            <FoldField
                              label="Edition code"
                              hint="e.g. K-04"
                              required
                              error={heroError}
                              speed={speed}
                            >
                              {(aria) => (
                                <input
                                  {...aria}
                                  type="text"
                                  value={heroNote}
                                  onChange={(e) => {
                                    setHeroNote(e.target.value);
                                    if (heroError && e.target.value.trim()) setHeroError(undefined);
                                    if (heroStamped) setHeroStamped(false);
                                  }}
                                  placeholder="K-04"
                                  data-testid="opening-field-input"
                                  className="min-h-11 w-full border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 text-sm text-[var(--fold-ink)]"
                                />
                              )}
                            </FoldField>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <FoldButton
                                type="submit"
                                variant="primary"
                                size="sm"
                                data-testid="opening-stamp-btn"
                              >
                                Stamp proof
                              </FoldButton>
                              {heroStamped && (
                                <span
                                  role="status"
                                  data-testid="opening-stamped-status"
                                  className="font-mono text-xs font-medium text-[var(--fold-accent)]"
                                >
                                  Stamped: {heroNote.trim()}
                                </span>
                              )}
                            </div>
                          </form>
                        </Sheet>
                      </div>

                      <div
                        ref={(el) => {
                          panelRefs.current[2].shade = el;
                        }}
                        aria-hidden="true"
                        className="pointer-events-none col-start-1 row-start-1 z-20"
                        style={{
                          opacity: 0,
                          background:
                            "linear-gradient(to right, rgb(var(--fold-crease) / 0.55), transparent 65%)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Progress & direct fold toggle strip (top on mobile for first-screen reach, bottom on desktop) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                  <div
                    aria-hidden="true"
                    className="hidden h-1.5 w-24 shrink-0 overflow-hidden border border-[var(--rule)] bg-[var(--sheet)] sm:block sm:w-36"
                  >
                    <div
                      ref={meterFillRef}
                      className="h-full w-full origin-left bg-[var(--accent)]"
                      style={{ transform: "scaleX(0)" }}
                    />
                  </div>
                  <span
                    ref={readoutRef}
                    data-testid="opening-readout"
                    className="truncate font-mono text-[0.7rem] uppercase tracking-[0.04em] text-ink-2 sm:text-[0.72rem]"
                  >
                    0 deg flat sheet
                  </span>
                </div>

                <FoldButton
                  variant={allFolded || foldedToggle ? "secondary" : "primary"}
                  size="sm"
                  onClick={toggleFold}
                  aria-pressed={allFolded || foldedToggle}
                  data-testid="opening-fold-toggle"
                  className="text-xs"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{allFolded || foldedToggle ? "Unfold flat sheet" : "Fold into interface"}</span>
                </FoldButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
