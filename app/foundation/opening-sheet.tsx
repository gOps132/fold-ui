"use client";

import * as React from "react";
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

export type OpeningSheetProps = {
  speed: number;
};

type DesktopRigRefs = {
  rig: HTMLDivElement | null;
  p00: HTMLDivElement | null;
  p20: HTMLDivElement | null;
  p11: HTMLDivElement | null;
  p01: HTMLDivElement | null;
  p21: HTMLDivElement | null;
  coverStack: HTMLDivElement | null;
  shade00: HTMLDivElement | null;
  shade20: HTMLDivElement | null;
  shade11: HTMLDivElement | null;
  shade01: HTMLDivElement | null;
  shade21: HTMLDivElement | null;
};

type MobileRigRefs = {
  rig: HTMLDivElement | null;
  p1: HTMLDivElement | null;
  p2: HTMLDivElement | null;
  p3: HTMLDivElement | null;
  coverStack: HTMLDivElement | null;
  shade1: HTMLDivElement | null;
  shade2: HTMLDivElement | null;
  shade3: HTMLDivElement | null;
};

function CornerMarkers({ prefix }: { prefix: string }) {
  return (
    <>
      <span
        data-opening-corner={`${prefix}-tl`}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-0 w-0"
      />
      <span
        data-opening-corner={`${prefix}-tr`}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 h-0 w-0"
      />
      <span
        data-opening-corner={`${prefix}-bl`}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-0 w-0"
      />
      <span
        data-opening-corner={`${prefix}-br`}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-0 w-0"
      />
    </>
  );
}

type DyedBackFaceProps = {
  rotateAxis: "x" | "y";
  isCover?: boolean;
  coverStackRef?: (el: HTMLDivElement | null) => void;
};

function DyedBackFace({ rotateAxis, isCover, coverStackRef }: DyedBackFaceProps) {
  const rot = rotateAxis === "x" ? "rotateX(180deg)" : "rotateY(180deg)";
  return (
    <div
      data-panel-face="dye"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        transform: `${rot} translateZ(0.03px)`,
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        backgroundColor: "var(--block-1)",
        backgroundImage: "var(--kozo), var(--washi)",
        color: "var(--on-block-1)",
        boxShadow:
          "inset 0 0 0 1px color-mix(in srgb, var(--on-block-1) 18%, transparent)",
      }}
    >
      {/* Subtle physical crease embossing on the dyed exterior */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(112deg, transparent 42%, rgb(0 0 0 / 0.16) 49.5%, rgb(255 255 255 / 0.12) 50%, transparent 58%)",
        }}
      />

      {isCover && (
        <>
          {/* Thick folded paper stack edge visible when the packet is closed */}
          <div
            ref={coverStackRef}
            className="pointer-events-none absolute inset-0"
            style={{
              boxShadow:
                "3px 3px 0 0 var(--sheet), 4px 4px 0 0 var(--rule-strong), 7px 7px 0 0 var(--sheet), 8px 8px 0 0 var(--rule-strong), 11px 11px 0 0 var(--sheet), 12px 12px 0 0 var(--rule-strong)",
            }}
          />
          {/* Turned top-right corner revealing the paper underside */}
          <span
            className="pointer-events-none absolute top-0 right-0 h-8 w-8 sm:h-10 sm:w-10"
            style={{
              background:
                "linear-gradient(45deg, var(--sheet) 49%, var(--stage) 51%)",
              boxShadow: "-1px 1px 0 color-mix(in srgb, var(--on-block-1) 30%, transparent)",
            }}
          />
          {/* Quiet vermilion/accent band marking the folded spine */}
          <span
            className="pointer-events-none absolute bottom-5 left-5 h-1.5 w-12 sm:bottom-6 sm:left-6"
            style={{ backgroundColor: "var(--accent)" }}
          />
        </>
      )}
    </div>
  );
}

type PaperTileFaceProps = {
  col: number;
  row: number;
  cols: number;
  rows: number;
  shadeRef?: (el: HTMLDivElement | null) => void;
  children: React.ReactNode;
};

function PaperTileFace({
  col,
  row,
  cols,
  rows,
  shadeRef,
  children,
}: PaperTileFaceProps) {
  return (
    <div
      data-panel-face="paper"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[var(--sheet)]"
      style={{
        transform: "translateZ(0.03px)",
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        boxShadow:
          "inset 0 0 0 1px color-mix(in srgb, var(--rule) 55%, transparent)",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: `${-row * 100}%`,
          left: `${-col * 100}%`,
          width: `${cols * 100}%`,
          height: `${rows * 100}%`,
        }}
      >
        {children}
      </div>
      {shadeRef && (
        <div
          ref={shadeRef}
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: 0,
            backgroundColor: "rgb(var(--fold-crease) / 0.32)",
          }}
        />
      )}
    </div>
  );
}

type StaticSurfaceProps = {
  heroNote: string;
  heroError?: string;
  heroStamped: boolean;
  heroNavSection: string;
};

/**
 * Pixel-identical non-interactive visual mirror of the flat interface tiled
 * onto the unfolding paper panels so the handoff at p = 1 has zero jump.
 */
function StaticSheetMirror({
  heroNote,
  heroError,
  heroStamped,
  heroNavSection,
}: StaticSurfaceProps) {
  return (
    <div className="flex h-full w-full flex-col border border-[var(--rule-strong)] bg-[var(--sheet)] text-[var(--ink)]">
      {/* Mirror of FoldNav bar */}
      <div className="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--rule)] bg-[var(--nav)] px-5 sm:px-7">
        <span className="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.02em]">
          <span className="inline-block h-3 w-3 bg-[var(--fold-accent)]" />
          <span>Kamo Press</span>
        </span>
        <div className="hidden items-center gap-6 text-sm text-ink-2 sm:flex">
          <span>Masthead</span>
          <span>Cards</span>
          <span>Fields</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden border border-[var(--ink)] px-3.5 py-1.5 text-sm font-medium text-ink sm:inline-flex">
            {heroNavSection}
          </span>
          <span className="border border-[var(--ink)] px-3.5 py-1.5 text-sm font-medium text-ink">
            Fold packet
          </span>
        </div>
      </div>

      {/* Mirror of 2-column working interface body */}
      <div className="grid flex-1 md:grid-cols-12">
        <div className="flex flex-col justify-center border-b border-[var(--rule)] bg-[var(--stage)] p-5 md:col-span-7 md:border-r md:border-b-0 md:p-7">
          <div className="fold-sheet border border-[var(--fold-rule)] p-5 sm:p-6">
            <div className="space-y-3">
              <p className="text-sm text-ink-2">Echizen kozo · 78 gsm</p>
              <p className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                Two faces on one uncut stock
              </p>
              <p className="text-base text-ink-2">
                Drag sideways or press Turn over to read the dyed reverse face.
              </p>
            </div>
            <div className="fold-seam mt-6 flex items-center justify-between pt-3 text-sm">
              <span className="text-ink-2">Drag sheet or turn</span>
              <span className="inline-flex min-h-11 items-center border border-[var(--fold-rule-strong)] px-3.5 font-medium text-ink">
                Turn over
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 bg-[var(--sheet)] p-5 md:col-span-5 md:p-7">
          <div className="space-y-2">
            <p className="text-lg font-semibold tracking-[-0.02em] text-ink">
              Stamp an edition slip
            </p>
            <p className="text-sm text-ink-2">
              Submit empty to unfold the contrasting error slip below the field.
            </p>
          </div>
          <div className="space-y-3">
            <div>
              <span className="block text-base font-medium text-ink">Edition code *</span>
              <div className="mt-1.5 flex min-h-11 items-center border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 text-sm text-ink-2">
                {heroNote || "K-04"}
              </div>
              {heroError && (
                <div className="mt-1 bg-[var(--fold-accent)] px-3 py-2 text-sm text-[var(--fold-accent-ink)]">
                  {heroError}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex min-h-11 items-center bg-[var(--fold-accent)] px-5 text-sm font-medium text-[var(--fold-accent-ink)]">
                Stamp proof
              </span>
              {heroStamped && (
                <span className="text-sm font-medium text-[var(--fold-accent)]">
                  Stamped {heroNote.trim()}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Full-first-screen opening:
 * At rest, one compact, thick folded paper packet in the strongest Wada dye sits
 * centred on a large quiet ground beneath "One sheet. Nine components." at display
 * scale. Scrolling (native scroll, zero hijacking), dragging, or activating the
 * packet unfolds it panel by panel via true nested hinged DOM panels (3x2 on
 * desktop, 1x4 on phone) until one flat sheet fills the frame and reveals a live
 * four-component interface (FoldNav, FoldCard, FoldField, FoldButton).
 */
export function OpeningSheet({ speed }: OpeningSheetProps) {
  const reduced = useReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const sheetStageRef = React.useRef<HTMLDivElement>(null);
  const liveLayerRef = React.useRef<HTMLDivElement>(null);
  const rigWrapperRef = React.useRef<HTMLDivElement>(null);
  const packetButtonRef = React.useRef<HTMLButtonElement>(null);
  const reducedPacketRef = React.useRef<HTMLDivElement>(null);

  const desktopRef = React.useRef<DesktopRigRefs>({
    rig: null,
    p00: null,
    p20: null,
    p11: null,
    p01: null,
    p21: null,
    coverStack: null,
    shade00: null,
    shade20: null,
    shade11: null,
    shade01: null,
    shade21: null,
  });

  const mobileRef = React.useRef<MobileRigRefs>({
    rig: null,
    p1: null,
    p2: null,
    p3: null,
    coverStack: null,
    shade1: null,
    shade2: null,
    shade3: null,
  });

  const [isFlat, setIsFlat] = React.useState(false);
  const isFlatRef = React.useRef(false);

  // Live state for the embedded real components once flat
  const [heroNote, setHeroNote] = React.useState("");
  const [heroError, setHeroError] = React.useState<string | undefined>(undefined);
  const [heroStamped, setHeroStamped] = React.useState(false);
  const [heroNavSection, setHeroNavSection] = React.useState("Specimen");

  const paintAll = React.useCallback((rawP: number, isReduced: boolean) => {
    const p = clamp01(rawP);

    if (sheetStageRef.current) {
      sheetStageRef.current.dataset.foldProgress = p.toFixed(3);
    }

    const flatNow = isReduced ? p >= 0.5 : p >= 0.992;
    if (flatNow !== isFlatRef.current) {
      isFlatRef.current = flatNow;
      setIsFlat(flatNow);
    }

    // Reduced-motion mode: clean cross-fade between closed dyed packet and flat interface.
    if (isReduced) {
      if (rigWrapperRef.current) {
        rigWrapperRef.current.style.display = "none";
      }
      if (reducedPacketRef.current) {
        reducedPacketRef.current.style.display = "flex";
        reducedPacketRef.current.style.opacity = (1 - p).toFixed(3);
        reducedPacketRef.current.style.visibility = p >= 0.99 ? "hidden" : "visible";
      }
      if (liveLayerRef.current) {
        liveLayerRef.current.style.opacity = p.toFixed(3);
        liveLayerRef.current.style.visibility = p <= 0.01 ? "hidden" : "visible";
        liveLayerRef.current.style.pointerEvents = p >= 0.5 ? "auto" : "none";
      }
      if (packetButtonRef.current) {
        packetButtonRef.current.style.pointerEvents = p < 0.5 ? "auto" : "none";
        packetButtonRef.current.style.visibility = p < 0.5 ? "visible" : "hidden";
      }
      return;
    }

    if (reducedPacketRef.current) {
      reducedPacketRef.current.style.display = "none";
    }

    // Desktop 3x2 rigid-origami pocket-map kinematics:
    // Phase 1 (0.00 -> 0.14): Bottom row P(1,1) carrying P(0,1) & P(2,1) opens down (+180 -> 0 deg).
    //   Once f1 === 0, the horizontal crease is flat so left and right wings can unfold freely with 0 tearing.
    // Phase 2 (0.14 -> 0.48): Right wing P(2,0) & P(2,1) swings open right (-180 -> 0 deg).
    // Phase 3 (0.30 -> 0.92): Left wing P(0,0) & P(0,1) swings open left (+180 -> 0 deg).
    const f1 = 1 - clamp01(p / 0.14);
    const f2 = 1 - clamp01((p - 0.14) / 0.34);
    const f3 = 1 - clamp01((p - 0.3) / 0.62);

    const d = desktopRef.current;
    if (d.rig) {
      d.rig.style.transform = `translateY(${(25 * f1).toFixed(3)}%)`;
    }
    if (d.p11) {
      const aX = 180 * f1;
      const z11 = 0.8 * f1;
      d.p11.style.transform = `translateZ(${z11.toFixed(3)}px) rotateX(${aX.toFixed(2)}deg)`;
    }
    if (d.p20) {
      const aYR = -180 * f2;
      const z2 = 0.3 * f2;
      d.p20.style.transform = `translateZ(${z2.toFixed(3)}px) rotateY(${aYR.toFixed(2)}deg)`;
    }
    if (d.p21) {
      const aYR = -180 * f2;
      const z2 = 0.3 * f2;
      d.p21.style.transform = `translateZ(${z2.toFixed(3)}px) rotateY(${aYR.toFixed(2)}deg)`;
    }
    if (d.p00) {
      const aYL = 180 * f3;
      const z0 = 0.15 * f3;
      d.p00.style.transform = `translateZ(${z0.toFixed(3)}px) rotateY(${aYL.toFixed(2)}deg)`;
    }
    if (d.p01) {
      const aYL = 180 * f3;
      const z0 = 0.15 * f3;
      d.p01.style.transform = `translateZ(${z0.toFixed(3)}px) rotateY(${aYL.toFixed(2)}deg)`;
    }
    if (d.coverStack) {
      d.coverStack.style.opacity = clamp01((f1 - 0.82) / 0.18).toFixed(3);
    }

    const s1 = (Math.sin(f1 * Math.PI) * 0.65).toFixed(3);
    const s2 = (Math.sin(f2 * Math.PI) * 0.65).toFixed(3);
    const s3 = (Math.sin(f3 * Math.PI) * 0.65).toFixed(3);
    if (d.shade11) d.shade11.style.opacity = s1;
    if (d.shade20) d.shade20.style.opacity = s2;
    if (d.shade21) d.shade21.style.opacity = s2;
    if (d.shade00) d.shade00.style.opacity = s3;
    if (d.shade01) d.shade01.style.opacity = s3;

    // Phone 1x4 concertina fold kinematics: P0 -> P1 -> P2 -> P3
    // Phase 1 (0.00 -> 0.34): P3 opens down (+180 -> 0 deg)
    // Phase 2 (0.33 -> 0.67): P2 opens (-180 -> 0 deg)
    // Phase 3 (0.66 -> 0.98): P1 opens down (+180 -> 0 deg)
    const mf3 = 1 - clamp01(p / 0.34);
    const mf2 = 1 - clamp01((p - 0.33) / 0.34);
    const mf1 = 1 - clamp01((p - 0.66) / 0.32);

    const m = mobileRef.current;
    if (m.rig) {
      // Closed 1x1 packet is 25% tall at top: 0; shift down 37.5% -> 0% to centre cleanly.
      m.rig.style.transform = `translateY(${(37.5 * mf1).toFixed(3)}%)`;
    }
    if (m.p1) {
      m.p1.style.transform = `translateZ(${(0.25 * mf1).toFixed(3)}px) rotateX(${(180 * mf1).toFixed(2)}deg)`;
    }
    if (m.p2) {
      m.p2.style.transform = `translateZ(${(-0.25 * mf2).toFixed(3)}px) rotateX(${(-180 * mf2).toFixed(2)}deg)`;
    }
    if (m.p3) {
      m.p3.style.transform = `translateZ(${(0.25 * mf3).toFixed(3)}px) rotateX(${(180 * mf3).toFixed(2)}deg)`;
    }
    if (m.coverStack) {
      m.coverStack.style.opacity = clamp01((mf3 - 0.82) / 0.18).toFixed(3);
    }
    if (m.shade1) m.shade1.style.opacity = (Math.sin(mf1 * Math.PI) * 0.6).toFixed(3);
    if (m.shade2) m.shade2.style.opacity = (Math.sin(mf2 * Math.PI) * 0.6).toFixed(3);
    if (m.shade3) m.shade3.style.opacity = (Math.sin(mf3 * Math.PI) * 0.6).toFixed(3);

    // Seamless flat handoff: swap to live interactive DOM at p >= 0.992 with 0 px jump.
    if (rigWrapperRef.current) {
      rigWrapperRef.current.style.display = "block";
      rigWrapperRef.current.style.visibility = flatNow ? "hidden" : "visible";
    }
    if (liveLayerRef.current) {
      liveLayerRef.current.style.visibility = flatNow ? "visible" : "hidden";
      liveLayerRef.current.style.opacity = flatNow ? "1" : "0";
      liveLayerRef.current.style.pointerEvents = flatNow ? "auto" : "none";
    }
    if (packetButtonRef.current) {
      const closedInteractive = p < 0.15;
      packetButtonRef.current.style.pointerEvents = closedInteractive ? "auto" : "none";
      packetButtonRef.current.style.visibility = closedInteractive ? "visible" : "hidden";
    }
  }, []);

  const motion = useFoldMotion({
    initial: 0,
    speed,
    spring: { damping: 1, response: 0.48 },
    elementRef: sheetStageRef,
    onFrame: paintAll,
  });

  React.useLayoutEffect(() => {
    paintAll(motion.get(), reduced);
  }, [motion, paintAll, reduced]);

  // 1:1 native scroll binding on desktop/tablet (zero scroll hijacking).
  React.useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const readScroll = (): number | null => {
      const rect = track.getBoundingClientRect();
      const stickyHeight = window.innerHeight - 64;
      const travel = rect.height - stickyHeight;
      if (travel < 120) return null;
      return clamp01((64 - rect.top) / travel);
    };

    let lastScrollVal: number | null = readScroll();

    const updateFromScroll = () => {
      const s = readScroll();
      if (s === null) return;
      if (lastScrollVal !== null && Math.abs(s - lastScrollVal) < 0.001) return;
      lastScrollVal = s;
      motion.seek(s);
    };

    return watchScroll(track, updateFromScroll);
  }, [motion]);

  // 1:1 horizontal pointer drag on the opening stage.
  React.useEffect(() => {
    const el = sheetStageRef.current;
    if (!el) return;
    return motion.bindDrag(el, {
      axis: "x",
      span: () => Math.max(180, el.clientWidth * 0.38),
    });
  }, [motion]);

  const handleUnfold = () => {
    motion.to(1);
  };

  const handleRefold = () => {
    motion.to(0);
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

  const staticMirror = (
    <StaticSheetMirror
      heroNote={heroNote}
      heroError={heroError}
      heroStamped={heroStamped}
      heroNavSection={heroNavSection}
    />
  );

  return (
    <section
      ref={trackRef}
      id="top"
      aria-labelledby="opening-title"
      className="relative md:min-h-[210svh]"
    >
      <div className="md:sticky md:top-16 md:flex md:min-h-[calc(100svh-4rem)] md:flex-col">
        <div className="frame flex-1">
          <div className="leaf flex min-h-[calc(100svh-4rem)] flex-col justify-between gap-6 bg-[var(--stage)] px-5 py-7 sm:px-8 sm:py-8 lg:px-12 lg:py-9">
            {/* Editorial top: monumental display headline, one sentence, install command */}
            <div className="grid gap-5">
              <h1
                id="opening-title"
                className="font-semibold tracking-[-0.045em] text-[var(--ink)]"
                style={{
                  fontSize: "clamp(2.85rem, 6.9vw, 7.25rem)",
                  lineHeight: 0.94,
                }}
              >
                One sheet.
                <br />
                Nine components.
              </h1>

              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <p className="max-w-[40ch] text-base leading-snug text-ink-2 sm:text-lg">
                  Plain HTML on two-sided paper that folds along real creases.
                </p>
                <div className="w-full lg:w-auto">
                  <Command
                    command={`npx shadcn@latest add ${REGISTRY_BASE}/fold-foundation.json`}
                    className="[&_code]:text-sm lg:[&_code]:whitespace-nowrap"
                  />
                </div>
              </div>
            </div>

            {/* Quiet central stage hosting the folded packet -> flat live interface */}
            <div className="flex flex-1 items-center justify-center pt-5 pb-2 sm:pt-7 sm:pb-4">
              <div
                ref={sheetStageRef}
                data-testid="opening-sheet"
                data-fold-progress="0.000"
                className="relative mx-auto w-full max-w-[70rem] touch-pan-y select-none sm:select-text"
              >
                {/* Shared bounding frame: 3x2 on md+, 1x4 on mobile */}
                <div className="relative h-[34rem] w-full md:h-[26.5rem] lg:h-[28.5rem]">
                  {/* 3D HINGED PANEL RIGS */}
                  <div
                    ref={rigWrapperRef}
                    data-opening-rig="true"
                    className="absolute inset-0"
                  >
                    {/* DESKTOP / TABLET: 3 across x 2 down true nested hinged pocket map */}
                    <div
                      data-opening-grid="3x2"
                      className="hidden h-full w-full md:block"
                      style={{ perspective: "3600px", perspectiveOrigin: "50% 50%" }}
                    >
                      <div
                        ref={(el) => {
                          desktopRef.current.rig = el;
                        }}
                        className="relative h-full w-full"
                        style={{
                          transformStyle: "preserve-3d",
                          transform: "translateY(25%)",
                        }}
                      >
                        {/* ANCHOR PANEL P(1,0): top-center cell */}
                        <div
                          data-opening-panel="p10"
                          className="absolute top-0 left-1/3 h-1/2 w-1/3"
                          style={{ transformStyle: "preserve-3d" }}
                        >
                          <CornerMarkers prefix="p10" />
                          <PaperTileFace col={1} row={0} cols={3} rows={2}>
                            {staticMirror}
                          </PaperTileFace>
                          <DyedBackFace rotateAxis="x" />

                          {/* CHILD P(0,0): top-left wing hinged on right edge of P(0,0) = left edge of P(1,0) */}
                          <div
                            ref={(el) => {
                              desktopRef.current.p00 = el;
                            }}
                            data-opening-panel="p00"
                            className="absolute top-0 right-full h-full w-full"
                            style={{
                              transformStyle: "preserve-3d",
                              transformOrigin: "100% 50%",
                              transform: "translateZ(0.15px) rotateY(180deg)",
                            }}
                          >
                            <CornerMarkers prefix="p00" />
                            <PaperTileFace
                              col={0}
                              row={0}
                              cols={3}
                              rows={2}
                              shadeRef={(el) => {
                                desktopRef.current.shade00 = el;
                              }}
                            >
                              {staticMirror}
                            </PaperTileFace>
                            <DyedBackFace rotateAxis="y" />
                          </div>

                          {/* CHILD P(2,0): top-right wing hinged on left edge of P(2,0) = right edge of P(1,0) */}
                          <div
                            ref={(el) => {
                              desktopRef.current.p20 = el;
                            }}
                            data-opening-panel="p20"
                            className="absolute top-0 left-full h-full w-full"
                            style={{
                              transformStyle: "preserve-3d",
                              transformOrigin: "0% 50%",
                              transform: "translateZ(0.3px) rotateY(-180deg)",
                            }}
                          >
                            <CornerMarkers prefix="p20" />
                            <PaperTileFace
                              col={2}
                              row={0}
                              cols={3}
                              rows={2}
                              shadeRef={(el) => {
                                desktopRef.current.shade20 = el;
                              }}
                            >
                              {staticMirror}
                            </PaperTileFace>
                            <DyedBackFace rotateAxis="y" />
                          </div>

                          {/* CHILD P(1,1): bottom-center panel hinged on top edge = bottom edge of P(1,0) */}
                          <div
                            ref={(el) => {
                              desktopRef.current.p11 = el;
                            }}
                            data-opening-panel="p11"
                            className="absolute top-full left-0 h-full w-full"
                            style={{
                              transformStyle: "preserve-3d",
                              transformOrigin: "50% 0%",
                              transform: "translateZ(0.8px) rotateX(180deg)",
                            }}
                          >
                            <CornerMarkers prefix="p11" />
                            <PaperTileFace
                              col={1}
                              row={1}
                              cols={3}
                              rows={2}
                              shadeRef={(el) => {
                                desktopRef.current.shade11 = el;
                              }}
                            >
                              {staticMirror}
                            </PaperTileFace>
                            <DyedBackFace
                              rotateAxis="x"
                              isCover
                              coverStackRef={(el) => {
                                desktopRef.current.coverStack = el;
                              }}
                            />

                            {/* GRANDCHILD P(0,1): bottom-left wing child of P(1,1) */}
                            <div
                              ref={(el) => {
                                desktopRef.current.p01 = el;
                              }}
                              data-opening-panel="p01"
                              className="absolute top-0 right-full h-full w-full"
                              style={{
                                transformStyle: "preserve-3d",
                                transformOrigin: "100% 50%",
                                transform: "translateZ(0.15px) rotateY(180deg)",
                              }}
                            >
                              <CornerMarkers prefix="p01" />
                              <PaperTileFace
                                col={0}
                                row={1}
                                cols={3}
                                rows={2}
                                shadeRef={(el) => {
                                  desktopRef.current.shade01 = el;
                                }}
                              >
                                {staticMirror}
                              </PaperTileFace>
                              <DyedBackFace rotateAxis="y" />
                            </div>

                            {/* GRANDCHILD P(2,1): bottom-right wing child of P(1,1) */}
                            <div
                              ref={(el) => {
                                desktopRef.current.p21 = el;
                              }}
                              data-opening-panel="p21"
                              className="absolute top-0 left-full h-full w-full"
                              style={{
                                transformStyle: "preserve-3d",
                                transformOrigin: "0% 50%",
                                transform: "translateZ(0.3px) rotateY(-180deg)",
                              }}
                            >
                              <CornerMarkers prefix="p21" />
                              <PaperTileFace
                                col={2}
                                row={1}
                                cols={3}
                                rows={2}
                                shadeRef={(el) => {
                                  desktopRef.current.shade21 = el;
                                }}
                              >
                                {staticMirror}
                              </PaperTileFace>
                              <DyedBackFace rotateAxis="y" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* PHONE: 1 across x 4 down nested hinged concertina packet */}
                    <div
                      data-opening-grid="1x4"
                      className="block h-full w-full md:hidden"
                      style={{ perspective: "1800px", perspectiveOrigin: "50% 50%" }}
                    >
                      <div
                        ref={(el) => {
                          mobileRef.current.rig = el;
                        }}
                        className="relative h-full w-full"
                        style={{
                          transformStyle: "preserve-3d",
                          transform: "translateY(37.5%)",
                        }}
                      >
                        {/* P0 anchor (top quarter) */}
                        <div
                          data-opening-panel="m0"
                          className="absolute top-0 left-0 h-1/4 w-full"
                          style={{ transformStyle: "preserve-3d" }}
                        >
                          <CornerMarkers prefix="m0" />
                          <PaperTileFace col={0} row={0} cols={1} rows={4}>
                            {staticMirror}
                          </PaperTileFace>
                          <DyedBackFace rotateAxis="x" />

                          {/* P1 hinged on bottom edge of P0 */}
                          <div
                            ref={(el) => {
                              mobileRef.current.p1 = el;
                            }}
                            data-opening-panel="m1"
                            className="absolute top-full left-0 h-full w-full"
                            style={{
                              transformStyle: "preserve-3d",
                              transformOrigin: "50% 0%",
                              transform: "translateZ(0.25px) rotateX(180deg)",
                            }}
                          >
                            <CornerMarkers prefix="m1" />
                            <PaperTileFace
                              col={0}
                              row={1}
                              cols={1}
                              rows={4}
                              shadeRef={(el) => {
                                mobileRef.current.shade1 = el;
                              }}
                            >
                              {staticMirror}
                            </PaperTileFace>
                            <DyedBackFace rotateAxis="x" />

                            {/* P2 hinged on bottom edge of P1 */}
                            <div
                              ref={(el) => {
                                mobileRef.current.p2 = el;
                              }}
                              data-opening-panel="m2"
                              className="absolute top-full left-0 h-full w-full"
                              style={{
                                transformStyle: "preserve-3d",
                                transformOrigin: "50% 0%",
                                transform: "translateZ(-0.25px) rotateX(-180deg)",
                              }}
                            >
                              <CornerMarkers prefix="m2" />
                              <PaperTileFace
                                col={0}
                                row={2}
                                cols={1}
                                rows={4}
                                shadeRef={(el) => {
                                  mobileRef.current.shade2 = el;
                                }}
                              >
                                {staticMirror}
                              </PaperTileFace>
                              <DyedBackFace rotateAxis="x" />

                              {/* P3 hinged on bottom edge of P2 (top cover when folded) */}
                              <div
                                ref={(el) => {
                                  mobileRef.current.p3 = el;
                                }}
                                data-opening-panel="m3"
                                className="absolute top-full left-0 h-full w-full"
                                style={{
                                  transformStyle: "preserve-3d",
                                  transformOrigin: "50% 0%",
                                  transform: "translateZ(0.25px) rotateX(180deg)",
                                }}
                              >
                                <CornerMarkers prefix="m3" />
                                <PaperTileFace
                                  col={0}
                                  row={3}
                                  cols={1}
                                  rows={4}
                                  shadeRef={(el) => {
                                    mobileRef.current.shade3 = el;
                                  }}
                                >
                                  {staticMirror}
                                </PaperTileFace>
                                <DyedBackFace
                                  rotateAxis="x"
                                  isCover
                                  coverStackRef={(el) => {
                                    mobileRef.current.coverStack = el;
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Reduced-motion closed packet (cross-fades cleanly without 3D transforms) */}
                  <div
                    ref={reducedPacketRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden items-center justify-center"
                  >
                    <div
                      className="relative h-1/2 w-full max-w-[23rem] md:w-1/3 md:max-w-none"
                      style={{
                        backgroundColor: "var(--block-1)",
                        backgroundImage: "var(--kozo), var(--washi)",
                        boxShadow:
                          "3px 3px 0 0 var(--sheet), 4px 4px 0 0 var(--rule-strong), 7px 7px 0 0 var(--sheet), 8px 8px 0 0 var(--rule-strong)",
                      }}
                    >
                      <span
                        className="absolute top-0 right-0 h-8 w-8"
                        style={{
                          background:
                            "linear-gradient(45deg, var(--fold-back) 50%, var(--stage) 50%)",
                        }}
                      />
                    </div>
                  </div>

                  {/* Invisible accessible button aligned exactly over the closed packet */}
                  <button
                    ref={packetButtonRef}
                    type="button"
                    onClick={handleUnfold}
                    aria-label="Unfold paper packet into live interface"
                    data-testid="opening-packet-trigger"
                    className="absolute top-[37.5%] left-0 z-20 h-1/4 w-full cursor-pointer bg-transparent md:top-1/4 md:left-1/3 md:h-1/2 md:w-1/3"
                  />

                  {/* FLAT LIVE INTERACTIVE INTERFACE (inert until sheet is flat) */}
                  <div
                    ref={liveLayerRef}
                    data-opening-live="true"
                    aria-hidden={!isFlat || undefined}
                    inert={!isFlat || undefined}
                    className="absolute inset-0 z-10 flex flex-col border border-[var(--rule-strong)] bg-[var(--sheet)]"
                    style={{
                      visibility: "hidden",
                      opacity: 0,
                      pointerEvents: "none",
                    }}
                  >
                    <FoldNav
                      sticky={false}
                      speed={speed}
                      containerClassName="px-5 sm:px-7"
                      brand={
                        <span className="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.02em]">
                          <span
                            className="inline-block h-3 w-3 bg-[var(--fold-accent)]"
                            aria-hidden="true"
                          />
                          <span>Kamo Press</span>
                        </span>
                      }
                      items={[
                        { href: "#fold-nav", label: "Masthead" },
                        { href: "#fold-card", label: "Cards" },
                        { href: "#fold-field", label: "Fields" },
                      ]}
                      drawerLabel={heroNavSection}
                      drawerContent={
                        <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
                          <p>
                            Active folio: <strong>{heroNavSection}</strong>.
                          </p>
                          <div className="flex gap-2">
                            {["Specimen", "Bindery", "Archive"].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setHeroNavSection(s)}
                                className="border border-current px-3 py-1.5 text-sm font-medium hover:opacity-80"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>
                      }
                      utility={
                        <FoldButton
                          variant="secondary"
                          size="sm"
                          onClick={handleRefold}
                          data-testid="opening-fold-toggle"
                        >
                          Fold packet
                        </FoldButton>
                      }
                      className="border-b border-[var(--rule)]"
                    />

                    <div className="grid flex-1 md:grid-cols-12">
                      <div className="flex flex-col justify-center border-b border-[var(--rule)] bg-[var(--stage)] p-5 md:col-span-7 md:border-r md:border-b-0 md:p-7">
                        <FoldCard
                          title="Echizen kozo sheet"
                          frontTone="surface"
                          backTone="cypress"
                          speed={speed}
                          front={
                            <div className="space-y-3">
                              <p className="text-sm text-ink-2">Echizen kozo · 78 gsm</p>
                              <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                                Two faces on one uncut stock
                              </h2>
                              <p className="text-base text-ink-2">
                                Drag sideways or press Turn over to read the dyed reverse face.
                              </p>
                            </div>
                          }
                          back={
                            <div className="space-y-3">
                              <p className="text-sm opacity-85">Dyed reverse stock</p>
                              <h2 className="text-2xl font-semibold tracking-[-0.025em]">
                                Front face stays inert
                              </h2>
                              <p className="text-base opacity-90">
                                Keyboard focus stays on this visible side while the front is turned
                                away.
                              </p>
                            </div>
                          }
                        />
                      </div>

                      <Sheet
                        tone="surface"
                        className="flex flex-col justify-between gap-4 p-5 md:col-span-5 md:p-7"
                      >
                        <div className="space-y-2">
                          <p className="text-lg font-semibold tracking-[-0.02em] text-ink">
                            Stamp an edition slip
                          </p>
                          <p className="text-sm text-ink-2">
                            Submit empty to unfold the contrasting error slip below the field.
                          </p>
                        </div>

                        <form onSubmit={handleHeroSubmit} noValidate className="space-y-3">
                          <FoldField
                            label="Edition code"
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

                          <div className="flex flex-wrap items-center justify-between gap-3">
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
                                className="text-sm font-medium text-[var(--fold-accent)]"
                              >
                                Stamped {heroNote.trim()}
                              </span>
                            )}
                          </div>
                        </form>
                      </Sheet>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
