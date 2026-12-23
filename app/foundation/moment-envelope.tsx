"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { Face } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  useFoldMotion,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, t: number) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};

export type MomentEnvelopeProps = {
  grain: number;
  speed: number;
};

/** Shared visual layers for the paper envelope (resting trigger & live portal). */
function EnvelopeBackWall() {
  return (
    <div
      aria-hidden="true"
      className="h-full w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-back)]"
      style={{ backgroundImage: "var(--washi)" }}
    />
  );
}

function EnvelopePocketFront() {
  return (
    <div aria-hidden="true" className="relative h-full w-full">
      {/* Left diagonal side fold */}
      <div
        className="absolute inset-0 bg-[var(--fold-surface)]"
        style={{
          clipPath: "polygon(0 0, 52% 52%, 0 100%)",
          backgroundImage: "var(--washi)",
        }}
      />
      {/* Right diagonal side fold */}
      <div
        className="absolute inset-0 bg-[var(--fold-surface)]"
        style={{
          clipPath: "polygon(100% 0, 48% 52%, 100% 100%)",
          backgroundImage: "var(--washi)",
        }}
      />
      {/* Bottom trapezoid pocket */}
      <div
        className="absolute inset-0 bg-[var(--fold-stage)]"
        style={{
          clipPath: "polygon(0 100%, 42% 45%, 58% 45%, 100% 100%)",
          backgroundImage: "var(--washi)",
        }}
      />
      {/* Crisp crease lines defining the folded pocket seams */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <polyline
          points="0,0 50,51 100,0"
          fill="none"
          stroke="var(--fold-rule-strong)"
          strokeWidth="0.6"
          strokeOpacity="0.45"
        />
        <polyline
          points="0,100 42,45 58,45 100,100"
          fill="none"
          stroke="var(--fold-rule-strong)"
          strokeWidth="0.7"
          strokeOpacity="0.65"
        />
        {/* Left, bottom, and right pocket perimeter — open along the top mouth */}
        <polyline
          points="0.3,0 0.3,99.7 99.7,99.7 99.7,0"
          fill="none"
          stroke="var(--fold-rule-strong)"
          strokeWidth="0.8"
        />
      </svg>
    </div>
  );
}

function EnvelopeTopFlap({ flapDeg }: { flapDeg: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ perspective: "1100px" }}
      className="h-full w-full"
    >
      <div
        style={{
          transformOrigin: "50% 0%",
          transformStyle: "preserve-3d",
          transform: `rotateX(${flapDeg.toFixed(2)}deg)`,
        }}
        className="relative h-full w-full"
      >
        <Face side="front" className="absolute inset-0">
          <div
            className="h-full w-full bg-[var(--fold-surface)]"
            style={{
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              backgroundImage: "var(--washi)",
            }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <polyline
              points="0,0 50,99 100,0"
              fill="none"
              stroke="var(--fold-rule-strong)"
              strokeWidth="0.85"
              strokeOpacity="0.75"
            />
          </svg>
          {/* Paper seal square at the flap tip */}
          <span className="absolute bottom-[10%] left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center border border-[var(--fold-rule-strong)] bg-[var(--fold-accent)] text-sm font-semibold text-[var(--fold-accent-ink)]">
            越
          </span>
        </Face>

        <Face side="back" className="absolute inset-0">
          <div
            className="h-full w-full bg-[var(--fold-back)]"
            style={{
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              backgroundImage: "var(--washi)",
            }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <polyline
              points="0,0 50,99 100,0"
              fill="none"
              stroke="var(--fold-rule-strong)"
              strokeWidth="0.85"
              strokeOpacity="0.55"
            />
          </svg>
        </Face>
      </div>
    </div>
  );
}

/**
 * Moment 3: Press anywhere on the paper envelope to open its flap, slide the
 * tri-folded letter out of the pocket behind the pocket front and in front of
 * the dyed flap, and unfold it panel by panel into a real FoldDialog modal
 * letter at reading size. The exact same letter DOM remains mounted from start
 * to finish with zero jump, zero scale(), and full Escape-halfway reversal.
 */
export function MomentEnvelope({ grain, speed }: MomentEnvelopeProps) {
  const [open, setOpen] = React.useState(false);
  const [present, setPresent] = React.useState(false);
  const reduced = useReducedMotion();

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const topPanelRef = React.useRef<HTMLDivElement>(null);
  const middlePanelRef = React.useRef<HTMLDivElement>(null);
  const bottomPanelRef = React.useRef<HTMLDivElement>(null);

  const [viewport, setViewport] = React.useState({ width: 1280, height: 800 });
  const [panelHeights, setPanelHeights] = React.useState({
    top: 148,
    middle: 176,
    bottom: 132,
  });

  React.useEffect(() => {
    const sync = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  // Measure actual rendered panel heights once mounted so centering and
  // tucked-pocket placement stay exact across fonts and viewports.
  React.useLayoutEffect(() => {
    if (!present) return;
    const t = topPanelRef.current?.offsetHeight;
    const m = middlePanelRef.current?.offsetHeight;
    const b = bottomPanelRef.current?.offsetHeight;
    if (t && m && b) {
      setPanelHeights((prev) =>
        prev.top === t && prev.middle === m && prev.bottom === b
          ? prev
          : { top: t, middle: m, bottom: b },
      );
    }
  }, [present, viewport.width]);

  const [progress, setProgress] = React.useState(0);

  const handleSettle = React.useCallback(
    (p: number) => {
      if (p <= 0.002 && !open) {
        setPresent(false);
      }
    },
    [open],
  );

  const motion = useFoldMotion({
    initial: 0,
    spring: { damping: 1, response: 0.84 },
    speed,
    onFrame: (val) => setProgress(val),
    onSettle: handleSettle,
  });

  React.useEffect(() => {
    if (reduced) {
      if (!open && present) {
        const timer = window.setTimeout(() => setPresent(false), 190);
        return () => window.clearTimeout(timer);
      }
      return;
    }
    if (open) {
      motion.to(1);
    } else if (present) {
      motion.to(0);
    }
  }, [open, present, reduced, motion]);

  const handleOpenChange = React.useCallback((next: boolean) => {
    if (next) setPresent(true);
    setOpen(next);
  }, []);

  const sealScene = React.useMemo(
    () => ({
      shading: 0.45,
      shadow: 0.25,
      grain: Math.min(0.14, grain * 0.12),
      damping: 1,
      response: 0.55,
    }),
    [grain],
  );

  // Continuous choreography phases driven by single interruptible progress p in [0, 1]
  const p = reduced ? (open ? 1 : 0) : progress;
  const flapT = smooth(0.0, 0.28, p);
  const emergeT = smooth(0.2, 0.46, p);
  const centerT = smooth(0.46, 0.76, p);
  const bottomUnfold = smooth(0.52, 0.88, p);
  const topUnfold = smooth(0.62, 1.0, p);

  const flapDeg = reduced ? 180 : 180 * flapT;
  const flapBehindLetter = flapDeg >= 90;
  const isFlatSettled = reduced ? open : p >= 0.992;
  const letterClearedPocket = reduced ? true : p >= 0.46;

  // C-fold crease angles: top folds down in front (-178deg), bottom folds up in front (+178deg)
  const topAngle = isFlatSettled ? 0 : 178 * (1 - topUnfold);
  const bottomAngle = isFlatSettled ? 0 : 178 * (1 - bottomUnfold);
  const topShade = Math.sin((topAngle * Math.PI) / 180) * 0.24;
  const bottomShade = Math.sin((bottomAngle * Math.PI) / 180) * 0.24;

  return (
    <section
      aria-labelledby="moment-envelope-heading"
      data-testid="envelope-stage"
      data-envelope-progress={p.toFixed(3)}
      data-envelope-reduced={reduced ? "true" : "false"}
      className="leaf leaf-3 px-4 py-10 sm:px-8 sm:py-16"
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 text-center">
        <h2 id="moment-envelope-heading" className="t-title">
          Open the envelope.
        </h2>

        {/* Pressing anywhere on the envelope opens it; no separate button inside */}
        <div className="flex w-full justify-center">
          <button
            ref={triggerRef}
            type="button"
            data-testid="envelope-trigger"
            aria-label="Open letter from Echizen"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => handleOpenChange(true)}
            className={cn(
              "group relative block h-[256px] w-[min(34rem,calc(100vw-2.5rem))] cursor-pointer select-none text-left transition-opacity duration-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fold-accent)] sm:h-[268px]",
              present ? "opacity-0" : "opacity-100",
            )}
          >
            <div className="absolute inset-0 z-10">
              <EnvelopeBackWall />
            </div>
            <div className="pointer-events-none absolute inset-0 z-[35]">
              <EnvelopePocketFront />
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[45] h-[58%]">
              <EnvelopeTopFlap flapDeg={0} />
            </div>
          </button>
        </div>
      </div>

      <FoldDialog
        open={open}
        present={present}
        onOpenChange={handleOpenChange}
        origin="trigger"
        originRef={triggerRef}
        initialFocusRef={closeBtnRef}
        title="A note from Echizen"
        speed={speed}
        grain={grain}
        backdropClassName={cn(
          "transition-colors duration-200",
          open ? "bg-black/55" : "bg-black/0",
        )}
      >
        {({ close, originRect, dialogProps }) => {
          if (!present) return null;

          const isMobile = viewport.width < 640;
          const fallbackW = Math.min(544, viewport.width - 40);
          const fallbackH = isMobile ? 256 : 268;
          const envLeft = originRect?.left ?? (viewport.width - fallbackW) / 2;
          const envTop = originRect?.top ?? (viewport.height - fallbackH) / 2;
          const envW = originRect?.width ?? fallbackW;
          const envH = originRect?.height ?? fallbackH;

          const letterW = Math.min(envW - 24, viewport.width - 24);
          const { top: topH, middle: middleH, bottom: bottomH } = panelHeights;
          const totalLetterH = topH + middleH + bottomH;

          // Ensure enough headroom above the envelope so the folded letter
          // stays inside the viewport as it clears the pocket lip.
          const neededHeadroom = Math.max(0, middleH + 24 - envTop);
          const maxShift = Math.max(0, viewport.height - (envTop + envH) - 16);
          const envShiftY = Math.min(neededHeadroom, maxShift) * emergeT;

          const activeEnvTop = envTop + envShiftY;
          const envCenterX = envLeft + envW / 2;

          // Track the middle panel's Y coordinate across the whole arc:
          // tucked cleanly inside the pocket -> emerged above pocket lip -> centered full letter
          const tuckedOffset = Math.max(18, Math.min(envH - middleH - 18, (envH - middleH) / 2 + 8));
          const tuckedMiddleTop = activeEnvTop + tuckedOffset;
          const emergedMiddleTop = activeEnvTop - middleH - 12;
          const centeredSheetTop = Math.max(
            16,
            (viewport.height - Math.min(totalLetterH, viewport.height - 32)) / 2,
          );
          const centeredMiddleTop = centeredSheetTop + topH;

          const liveMiddleTop = reduced
            ? centeredMiddleTop
            : emergedMiddleTop * emergeT +
              tuckedMiddleTop * (1 - emergeT) +
              (centeredMiddleTop - emergedMiddleTop) * centerT;

          // Because topPanel sits directly above middlePanel in normal flex flow,
          // placing the outer sheet at `liveMiddleTop - topH` anchors middlePanel
          // at exact `liveMiddleTop` with zero jump when settling flat.
          const sheetTop = liveMiddleTop - topH;

          const targetCenterX = viewport.width / 2;
          const sheetLeft =
            (reduced
              ? targetCenterX
              : envCenterX + (targetCenterX - envCenterX) * centerT) -
            letterW / 2;

          // Keep the folded letter clipped strictly above the envelope bottom
          // seam while tucked inside the pocket, while allowing free upward exit.
          const envBottom = activeEnvTop + envH - 2;
          const sheetBottom = sheetTop + totalLetterH;
          const pocketBottomClip = Math.max(0, sheetBottom - envBottom);

          return (
            <>
              {/* Layer A (z-10): Opaque envelope back wall & dyed interior */}
              <div
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(activeEnvTop)}px`,
                  width: `${Math.round(envW)}px`,
                  height: `${Math.round(envH)}px`,
                  zIndex: 10,
                }}
                className="pointer-events-none"
              >
                <EnvelopeBackWall />
              </div>

              {/* Layer B (z-45 closing/closed -> z-12 once open past 90 deg) */}
              <div
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(activeEnvTop)}px`,
                  width: `${Math.round(envW)}px`,
                  height: `${Math.round(envH * 0.58)}px`,
                  zIndex: flapBehindLetter ? 12 : 45,
                }}
                className="pointer-events-none"
              >
                <EnvelopeTopFlap flapDeg={flapDeg} />
              </div>

              {/* Layer C (z-25 inside pocket -> z-48 once clear): THE SAME LETTER THROUGHOUT */}
              <div
                {...dialogProps}
                style={{
                  position: "fixed",
                  left: `${Math.round(sheetLeft)}px`,
                  top: `${Math.round(sheetTop)}px`,
                  width: `${Math.round(letterW)}px`,
                  zIndex: letterClearedPocket ? 48 : 25,
                  perspective: isFlatSettled ? undefined : "1300px",
                  maxHeight: isFlatSettled ? "calc(100dvh - 2rem)" : undefined,
                  overflowY: isFlatSettled ? "auto" : "visible",
                  clipPath:
                    !letterClearedPocket && !reduced
                      ? `inset(-120vh -24px ${Math.ceil(pocketBottomClip)}px -24px)`
                      : undefined,
                  opacity: reduced ? (open ? 1 : 0) : 1,
                  transition: reduced ? "opacity 180ms ease" : undefined,
                }}
                className={cn(
                  "flex flex-col text-left",
                  isFlatSettled
                    ? "fold-overlay-scroll pointer-events-auto border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)]"
                    : "pointer-events-none",
                )}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {/* Top panel: folds down in front of middle panel (-178deg -> 0deg) */}
                <div
                  ref={topPanelRef}
                  style={
                    isFlatSettled
                      ? undefined
                      : {
                          transformOrigin: "50% 100%",
                          transformStyle: "preserve-3d",
                          transform: `translateZ(1px) rotateX(${(-topAngle).toFixed(2)}deg)`,
                        }
                  }
                  className={cn(
                    "relative z-30 w-full",
                    isFlatSettled ? "pointer-events-auto" : undefined,
                  )}
                >
                  <Face
                    side="front"
                    className={cn(
                      "w-full border-b border-[var(--fold-rule)] bg-[var(--fold-surface)] text-[var(--fold-ink)]",
                      !isFlatSettled &&
                        "border-x border-t border-[var(--fold-rule-strong)]",
                      isMobile ? "px-4 py-3" : "px-6 py-4",
                    )}
                    style={{ backgroundImage: "var(--washi)" }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--fold-ink-muted)]">
                          Echizen, Fukui · Late November
                        </p>
                        <h3 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[var(--fold-ink)]">
                          Dear friend,
                        </h3>
                      </div>

                      <button
                        ref={closeBtnRef}
                        type="button"
                        data-testid="envelope-close-btn"
                        aria-label="Close letter"
                        onClick={close}
                        className="press pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] text-[var(--fold-ink)] hover:bg-[var(--fold-accent)] hover:text-[var(--fold-accent-ink)]"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--fold-ink)] sm:text-base">
                      The creek behind the workshop ran cold enough this morning
                      to rinse the steamed kozo bark without softening the
                      fibres.
                    </p>
                    {!isFlatSettled && topShade > 0.01 && (
                      <div
                        aria-hidden="true"
                        style={{ opacity: topShade }}
                        className="pointer-events-none absolute inset-0 bg-black"
                      />
                    )}
                  </Face>
                  {!isFlatSettled && (
                    <Face
                      side="back"
                      className="absolute inset-0 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)]"
                      style={{ backgroundImage: "var(--washi)" }}
                    />
                  )}
                </div>

                {/* Middle panel: core folded panel that slides directly out of pocket */}
                <div
                  ref={middlePanelRef}
                  className={cn(
                    "relative z-20 w-full border-b border-[var(--fold-rule)] bg-[var(--fold-surface)] text-sm leading-relaxed text-[var(--fold-ink)] sm:text-base",
                    !isFlatSettled && "border border-[var(--fold-rule-strong)]",
                    isMobile ? "px-4 py-3.5" : "px-6 py-4",
                  )}
                  style={{ backgroundImage: "var(--washi)" }}
                >
                    <p>
                      We beat the kozo pulp by hand on cedar planks until each
                      strand separated cleanly, then dipped the bamboo screen
                      with tororo-aoi root.
                    </p>
                    <p className="mt-2">
                      This sheet dried overnight on pine facing east. Fold along
                      the grain and it keeps the line; fold across and it pushes
                      back before settling flat.
                    </p>
                </div>

                {/* Bottom panel: folds in front of middle panel (+178deg -> 0deg) */}
                <div
                  ref={bottomPanelRef}
                  style={
                    isFlatSettled
                      ? undefined
                      : {
                          transformOrigin: "50% 0%",
                          transformStyle: "preserve-3d",
                          transform: `translateZ(0.5px) rotateX(${bottomAngle.toFixed(2)}deg)`,
                        }
                  }
                  className="relative z-30 w-full"
                >
                  <Face
                    side="front"
                    className={cn(
                      "flex w-full items-end justify-between gap-4 bg-[var(--fold-surface)] text-[var(--fold-ink)]",
                      !isFlatSettled &&
                        "border-x border-b border-[var(--fold-rule-strong)]",
                      isMobile ? "px-4 py-3" : "px-6 py-4",
                    )}
                    style={{ backgroundImage: "var(--washi)" }}
                  >
                    <div className="min-w-0 text-sm text-[var(--fold-ink)] sm:text-base">
                      <p className="text-[var(--fold-ink-muted)]">
                        With warm hands from the vat,
                      </p>
                      <p className="mt-1 font-semibold tracking-[-0.01em]">
                        Kenji Sato
                      </p>
                      <p className="text-sm text-[var(--fold-ink-muted)]">
                        Otake Paper Mill
                      </p>
                    </div>

                    <div className="pointer-events-auto shrink-0">
                      <OrigamiText
                        text="🌸"
                        caption={null}
                        themed
                        scene={sealScene}
                        label="Folded cherry blossom seal"
                        canvasClassName="block h-14 w-14 cursor-grab touch-pan-y select-none sm:h-16 sm:w-16"
                      />
                    </div>
                    {!isFlatSettled && bottomShade > 0.01 && (
                      <div
                        aria-hidden="true"
                        style={{ opacity: bottomShade }}
                        className="pointer-events-none absolute inset-0 bg-black"
                      />
                    )}
                  </Face>
                  {!isFlatSettled && (
                    <Face
                      side="back"
                      className="absolute inset-0 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)]"
                      style={{ backgroundImage: "var(--washi)" }}
                    />
                  )}
                </div>
              </div>

              {/* Layer D (z-35): Opaque envelope front pocket (in front of emerging letter z-25, behind cleared letter z-48) */}
              <div
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(activeEnvTop)}px`,
                  width: `${Math.round(envW)}px`,
                  height: `${Math.round(envH)}px`,
                  zIndex: 35,
                }}
                className="pointer-events-none"
              >
                <EnvelopePocketFront />
              </div>
            </>
          );
        }}
      </FoldDialog>
    </section>
  );
}
