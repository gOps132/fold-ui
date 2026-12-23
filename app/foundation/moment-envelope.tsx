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

const PAPER_TEXTURE = "var(--kozo), var(--washi)";

/** Opaque dyed interior wall of the envelope using tone-on-tone paper edges. */
function EnvelopeBackWall() {
  return (
    <div
      aria-hidden="true"
      className="h-full w-full border border-[var(--fold-rule)] bg-[var(--fold-back)]"
      style={{
        backgroundImage: PAPER_TEXTURE,
        boxShadow: "var(--edge)",
      }}
    />
  );
}

/**
 * Folded paper pocket front: tonal paper layers, washi & kozo fibres,
 * delicate valley shadow and lit ridge crease lines — zero heavy black outlines.
 */
function EnvelopePocketFront() {
  return (
    <div aria-hidden="true" className="relative h-full w-full">
      {/* Left side fold: gently catching top-left light */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: "polygon(0 0, 52% 52%, 0 100%)",
          backgroundColor: "color-mix(in srgb, var(--sheet) 97%, var(--ink) 3%)",
          backgroundImage: PAPER_TEXTURE,
        }}
      />
      {/* Right side fold: slightly turned away from top-left light */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: "polygon(100% 0, 48% 52%, 100% 100%)",
          backgroundColor: "color-mix(in srgb, var(--sheet) 93%, var(--ink) 7%)",
          backgroundImage: PAPER_TEXTURE,
        }}
      />
      {/* Bottom trapezoid pocket folded cleanly over both side wings */}
      <div
        className="absolute inset-0 bg-[var(--stage)]"
        style={{
          clipPath: "polygon(0 100%, 42% 46%, 58% 46%, 100% 100%)",
          backgroundImage: PAPER_TEXTURE,
        }}
      />
      {/* Hairline tone-on-tone paper creases & lit ridges (no thick dark stroke) */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        {/* Subtle side-wing crease lines */}
        <polyline
          points="0,0 50,51 100,0"
          fill="none"
          stroke="var(--fold-rule)"
          strokeWidth="0.45"
          strokeOpacity="0.65"
        />
        {/* Bottom pocket overlap: lit upper ridge + delicate valley seam */}
        <polyline
          points="0,99.5 42,45.5 58,45.5 100,99.5"
          fill="none"
          stroke="rgb(var(--lit) / 0.5)"
          strokeWidth="0.45"
        />
        <polyline
          points="0,100 42,46.2 58,46.2 100,100"
          fill="none"
          stroke="var(--fold-rule)"
          strokeWidth="0.45"
          strokeOpacity="0.75"
        />
        {/* Crisp tone-on-tone paper edge on left, bottom, and right (open mouth on top) */}
        <polyline
          points="0.25,0 0.25,99.75 99.75,99.75 99.75,0"
          fill="none"
          stroke="var(--fold-rule)"
          strokeWidth="0.5"
          strokeOpacity="0.85"
        />
      </svg>
    </div>
  );
}

function EnvelopeTopFlap({
  flapDeg,
  reduced = false,
}: {
  flapDeg: number;
  reduced?: boolean;
}) {
  // Under reduced motion, <Face side="back"> hides itself because there is no
  // surrounding <Crease mode="turn">. Render the opened dyed flap pointing up
  // directly above the hinge so the open envelope is unmistakably visible.
  if (reduced && flapDeg >= 90) {
    return (
      <div aria-hidden="true" className="relative h-full w-full">
        <div
          data-testid="envelope-flap-leaf"
          data-flap-open="true"
          style={{
            position: "absolute",
            inset: 0,
            transformOrigin: "50% 0%",
            transform: "scaleY(-1)",
          }}
          className="h-full w-full"
        >
          <div
            className="h-full w-full bg-[var(--fold-back)]"
            style={{
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              backgroundImage: PAPER_TEXTURE,
            }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <polyline
              points="0,0 50,99.4 100,0"
              fill="none"
              stroke="var(--fold-rule)"
              strokeWidth="0.55"
              strokeOpacity="0.7"
            />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      style={{ perspective: "1100px" }}
      className="h-full w-full"
    >
      <div
        data-testid="envelope-flap-leaf"
        data-flap-open={flapDeg >= 170 ? "true" : "false"}
        style={{
          transformOrigin: "50% 0%",
          transformStyle: "preserve-3d",
          transform: `rotateX(${flapDeg.toFixed(2)}deg)`,
        }}
        className="relative h-full w-full"
      >
        <Face side="front" className="absolute inset-0">
          <div
            className="h-full w-full bg-[var(--sheet)]"
            style={{
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              backgroundImage: PAPER_TEXTURE,
            }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            {/* Top hinge crease */}
            <line
              x1="0"
              y1="0.4"
              x2="100"
              y2="0.4"
              stroke="var(--fold-rule)"
              strokeWidth="0.55"
              strokeOpacity="0.75"
            />
            {/* Flap cut edges with gentle lit highlight inside */}
            <polyline
              points="0.4,0 50,98.6 99.6,0"
              fill="none"
              stroke="rgb(var(--lit) / 0.45)"
              strokeWidth="0.5"
            />
            <polyline
              points="0,0 50,99.4 100,0"
              fill="none"
              stroke="var(--fold-rule)"
              strokeWidth="0.5"
              strokeOpacity="0.8"
            />
          </svg>
          {/* Quiet vermilion paper chop seal at the flap tip */}
          <span
            className="absolute bottom-[10%] left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center border border-[var(--fold-rule)] bg-[var(--fold-accent)] text-xs font-semibold text-[var(--fold-accent-ink)]"
            style={{ boxShadow: "var(--edge)" }}
          >
            越
          </span>
        </Face>

        <Face side="back" className="absolute inset-0">
          <div
            className="h-full w-full bg-[var(--fold-back)]"
            style={{
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              backgroundImage: PAPER_TEXTURE,
            }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <polyline
              points="0,0 50,99.4 100,0"
              fill="none"
              stroke="var(--fold-rule)"
              strokeWidth="0.5"
              strokeOpacity="0.6"
            />
          </svg>
        </Face>
      </div>
    </div>
  );
}

/**
 * Moment 3: Press anywhere on the paper envelope to swing open its flap, slide
 * the folded letter out behind the pocket front and in front of the dyed flap,
 * and unfold it panel by panel into a larger reading-size FoldDialog letter.
 * Generous clearance above the envelope ensures the opened flap never overlaps
 * the section heading. Under reduced motion, the envelope stays visibly open
 * with its dyed flap raised above the faded-in letter.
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
    top: 152,
    middle: 168,
    bottom: 128,
  });

  React.useEffect(() => {
    const sync = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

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

  const p = reduced ? (open ? 1 : 0) : progress;
  const flapT = smooth(0.0, 0.28, p);
  const emergeT = smooth(0.2, 0.46, p);
  const centerT = smooth(0.46, 0.78, p);
  const bottomUnfold = smooth(0.52, 0.88, p);
  const topUnfold = smooth(0.62, 1.0, p);

  const flapDeg = reduced ? 180 : 180 * flapT;
  const flapBehindLetter = flapDeg >= 90;
  const isFlatSettled = reduced ? open : p >= 0.992;
  const letterClearedPocket = reduced ? true : p >= 0.46;

  const topAngle = isFlatSettled ? 0 : 178 * (1 - topUnfold);
  const bottomAngle = isFlatSettled ? 0 : 178 * (1 - bottomUnfold);
  const topShade = Math.sin((topAngle * Math.PI) / 180) * 0.22;
  const bottomShade = Math.sin((bottomAngle * Math.PI) / 180) * 0.22;

  return (
    <section
      aria-labelledby="moment-envelope-heading"
      data-testid="envelope-stage"
      data-envelope-progress={p.toFixed(3)}
      data-envelope-reduced={reduced ? "true" : "false"}
      className="leaf leaf-3 px-4 py-8 sm:px-8 sm:py-12"
    >
      <div className="mx-auto flex max-w-5xl flex-col">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="moment-envelope-heading" className="t-title">
            Open the envelope.
          </h2>
          <p className="text-sm font-medium opacity-85">
            Press anywhere on the paper
          </p>
        </div>

        {/* Generous top headroom ensures the 180deg opened flap never covers the heading */}
        <div className="flex w-full justify-center pb-6 pt-36 sm:pb-8 sm:pt-44">
          <button
            ref={triggerRef}
            type="button"
            data-testid="envelope-trigger"
            aria-label="Open letter from Echizen"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => handleOpenChange(true)}
            className={cn(
              "group relative block h-[212px] w-[min(25rem,calc(100vw-3rem))] cursor-pointer select-none text-left transition-opacity duration-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fold-accent)] sm:h-[224px] sm:w-[26rem]",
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
          open ? "bg-black/48" : "bg-black/0",
        )}
      >
        {({ close, originRect, dialogProps }) => {
          if (!present) return null;

          const isMobile = viewport.width < 640;
          const fallbackW = Math.min(416, viewport.width - 48);
          const fallbackH = isMobile ? 212 : 224;
          const envLeft = originRect?.left ?? (viewport.width - fallbackW) / 2;
          const envTop = originRect?.top ?? (viewport.height - fallbackH) / 2;
          const envW = originRect?.width ?? fallbackW;
          const envH = originRect?.height ?? fallbackH;

          // Letter begins tucked inside the pocket width, then smoothly opens
          // wider than the envelope so the unfolded letter is clearly larger
          // and commands the visitor's focus.
          const pocketLetterW = Math.min(envW - 22, viewport.width - 28);
          const readingLetterW = Math.min(640, viewport.width - 28);
          const letterW = reduced
            ? readingLetterW
            : pocketLetterW + (readingLetterW - pocketLetterW) * centerT;

          const { top: topH, middle: middleH, bottom: bottomH } = panelHeights;
          const totalLetterH = topH + middleH + bottomH;

          const neededHeadroom = Math.max(0, middleH + 24 - envTop);
          const maxShift = Math.max(0, viewport.height - (envTop + envH) - 16);
          const envShiftY = reduced ? 0 : Math.min(neededHeadroom, maxShift) * emergeT;

          const activeEnvTop = envTop + envShiftY;
          const envCenterX = envLeft + envW / 2;

          const tuckedOffset = Math.max(
            14,
            Math.min(envH - middleH - 14, (envH - middleH) / 2 + 6),
          );
          const tuckedMiddleTop = activeEnvTop + tuckedOffset;
          const emergedMiddleTop = activeEnvTop - middleH - 10;

          const centeredSheetTop = Math.max(
            16,
            (viewport.height - Math.min(totalLetterH, viewport.height - 32)) / 2,
          );

          // Under reduced motion, show the envelope visibly open with its dyed
          // flap pointing upward ~95-110px above the faded-in letter while
          // keeping clear of the section heading.
          const flapH = Math.round(envH * 0.58);
          const clampedLetterH = Math.min(totalLetterH, viewport.height - 32);
          const reducedEnvelopeTop = Math.max(
            flapH + 88,
            Math.min(
              viewport.height - envH - 24,
              Math.round(centeredSheetTop + 122),
            ),
          );
          const finalEnvTop = reduced ? reducedEnvelopeTop : activeEnvTop;
          const finalSheetTop = reduced
            ? Math.min(
                viewport.height - clampedLetterH - 16,
                Math.max(centeredSheetTop + 76, reducedEnvelopeTop - 22),
              )
            : (() => {
                const centeredMiddleTop = centeredSheetTop + topH;
                const liveMiddleTop =
                  emergedMiddleTop * emergeT +
                  tuckedMiddleTop * (1 - emergeT) +
                  (centeredMiddleTop - emergedMiddleTop) * centerT;
                return liveMiddleTop - topH;
              })();

          const targetCenterX = viewport.width / 2;
          const sheetLeft =
            (reduced
              ? targetCenterX
              : envCenterX + (targetCenterX - envCenterX) * centerT) -
            letterW / 2;

          const envBottom = finalEnvTop + envH - 2;
          const sheetBottom = finalSheetTop + totalLetterH;
          const pocketBottomClip = Math.max(0, sheetBottom - envBottom);

          return (
            <>
              {/* Layer A (z-10): Opaque envelope back wall & dyed interior */}
              <div
                data-testid="envelope-portal-back"
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(finalEnvTop)}px`,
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
                data-testid="envelope-portal-flap"
                data-flap-deg={Math.round(flapDeg)}
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(finalEnvTop)}px`,
                  width: `${Math.round(envW)}px`,
                  height: `${Math.round(envH * 0.58)}px`,
                  zIndex: flapBehindLetter ? 12 : 45,
                }}
                className="pointer-events-none"
              >
                <EnvelopeTopFlap flapDeg={flapDeg} reduced={reduced} />
              </div>

              {/* Layer C (z-25 inside pocket -> z-48 once clear): THE SAME LETTER THROUGHOUT */}
              <div
                {...dialogProps}
                style={{
                  position: "fixed",
                  left: `${Math.round(sheetLeft)}px`,
                  top: `${Math.round(finalSheetTop)}px`,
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
                  boxShadow: isFlatSettled ? "var(--edge)" : undefined,
                }}
                className={cn(
                  "flex flex-col text-left",
                  isFlatSettled
                    ? "fold-overlay-scroll pointer-events-auto border border-[var(--fold-rule)] bg-[var(--fold-surface)]"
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
                        "border-x border-t border-[var(--fold-rule)]",
                      isMobile ? "px-4 py-3.5" : "px-7 py-5",
                    )}
                    style={{ backgroundImage: PAPER_TEXTURE }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--fold-ink-muted)]">
                          Echizen, Fukui · Late November
                        </p>
                        <h3 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[var(--fold-ink)] sm:text-2xl">
                          Dear friend,
                        </h3>
                      </div>

                      <button
                        ref={closeBtnRef}
                        type="button"
                        data-testid="envelope-close-btn"
                        aria-label="Close letter"
                        onClick={close}
                        className="press pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--fold-rule)] bg-[var(--fold-stage)] text-[var(--fold-ink)] hover:border-[var(--fold-accent)] hover:bg-[var(--fold-accent)] hover:text-[var(--fold-accent-ink)]"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--fold-ink)] sm:text-base">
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
                      className="absolute inset-0 border border-[var(--fold-rule)] bg-[var(--fold-stage)]"
                      style={{ backgroundImage: PAPER_TEXTURE }}
                    />
                  )}
                </div>

                {/* Middle panel: core folded panel that slides directly out of pocket */}
                <div
                  ref={middlePanelRef}
                  className={cn(
                    "relative z-20 w-full border-b border-[var(--fold-rule)] bg-[var(--fold-surface)] text-sm leading-relaxed text-[var(--fold-ink)] sm:text-base",
                    !isFlatSettled && "border border-[var(--fold-rule)]",
                    isMobile ? "px-4 py-3.5" : "px-7 py-5",
                  )}
                  style={{ backgroundImage: PAPER_TEXTURE }}
                >
                  <p>
                    We beat the kozo pulp by hand on cedar planks until each
                    strand separated cleanly, then dipped the bamboo screen with
                    tororo-aoi root.
                  </p>
                  <p className="mt-2.5">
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
                        "border-x border-b border-[var(--fold-rule)]",
                      isMobile ? "px-4 py-3.5" : "px-7 py-5",
                    )}
                    style={{ backgroundImage: PAPER_TEXTURE }}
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
                      className="absolute inset-0 border border-[var(--fold-rule)] bg-[var(--fold-stage)]"
                      style={{ backgroundImage: PAPER_TEXTURE }}
                    />
                  )}
                </div>
              </div>

              {/* Layer D (z-35): Opaque envelope front pocket */}
              <div
                data-testid="envelope-portal-front"
                style={{
                  position: "fixed",
                  left: `${Math.round(envLeft)}px`,
                  top: `${Math.round(finalEnvTop)}px`,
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
