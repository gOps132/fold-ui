"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { AccordionInstrument } from "@/components/accordion-instrument";
import { ArchiveInteractiveCard } from "@/components/archive-card";
import { CodeBlock } from "@/components/code-block";
import { CascadingFoldExample } from "@/components/creative-examples";
import { OrigamiReveal } from "@/components/origami-reveal";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import {
  ScrollFoldFlap,
  ScrollFoldStack,
} from "@/registry/fold-ui/scroll-fold-stack/scroll-fold-stack";
import { ViewportUnfold } from "@/registry/fold-ui/viewport-unfold/viewport-unfold";

type SurfacePreset = "chalk" | "matcha" | "carbon" | "cyanotype";

const REGISTRY_BASE = "https://fold-ui.cedrake.dev/r";
const GITHUB_URL = "https://github.com/gOps132/fold-ui";

const SURFACES: {
  id: SurfacePreset;
  label: string;
  creaseRgb: string;
  radiusLabel: string;
}[] = [
  { id: "chalk", label: "Chalk", creaseRgb: "14 20 58", radiusLabel: "6px" },
  { id: "matcha", label: "Matcha", creaseRgb: "20 42 28", radiusLabel: "3px" },
  { id: "carbon", label: "Carbon", creaseRgb: "0 0 0", radiusLabel: "4px" },
  {
    id: "cyanotype",
    label: "Cyanotype",
    creaseRgb: "6 16 36",
    radiusLabel: "0px",
  },
];

/* Bespoke architectural hairline SVG marks */
function FoldMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={cn("size-4", className)}
    >
      <path
        d="M2.5 4.5H17.5V9.5H2.5V4.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M2.5 9.5L4.5 15.5H15.5L17.5 9.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M6 12.5H14"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="1.5 1.5"
      />
    </svg>
  );
}

function HingeChevron({
  open,
  className,
}: {
  open: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn(
        "size-3.5 transition-transform duration-200",
        open && "rotate-180",
        className
      )}
    >
      <path
        d="M3.5 6L8 10.5L12.5 6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
    </svg>
  );
}

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("size-4", className)}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function TicketBarcode({ className }: { className?: string }) {
  const widths = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2];
  let x = 0;
  return (
    <svg
      viewBox="0 0 112 28"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-7 w-28", className)}
    >
      {widths.map((w, i) => {
        const rect = <rect key={i} x={x} y={0} width={w * 2} height={28} />;
        x += w * 2 + 2;
        return rect;
      })}
    </svg>
  );
}

/* Live side-elevation diagram that bends in 1:1 sync with the draggable fold */
function DragHingeDiagram({
  progress,
  className,
}: {
  progress: number;
  className?: string;
}) {
  const clamped = Math.max(-0.08, Math.min(1.05, progress));
  const rad = (clamped * 88 * Math.PI) / 180;
  const arm = 22;
  const x2 = 22 + Math.cos(rad) * arm;
  const y2 = 4 + Math.sin(rad) * arm;

  return (
    <svg
      viewBox="0 0 50 30"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-12", className)}
    >
      <line
        x1="2"
        y1="4"
        x2="22"
        y2="4"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line
        x1="22"
        y1="4"
        x2={x2.toFixed(1)}
        y2={y2.toFixed(1)}
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="22" cy="4" r="2.2" fill="currentColor" />
    </svg>
  );
}

/* Emil Kowalski clip-path duplicated-layer segmented switcher:
   sweeps color seamlessly across labels without awkward crossfades. */
function ClipPathTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const count = options.length;
  const leftPct = (activeIndex / count) * 100;
  const rightPct = ((count - activeIndex - 1) / count) * 100;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-grid rounded-[var(--radius)] border border-border bg-card p-0.5 font-mono text-xs",
        className
      )}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Base layer */}
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          onClick={() => onChange(opt.id)}
          className="pressable relative z-10 px-3 py-1.5 text-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-signal"
        >
          {opt.label}
        </button>
      ))}

      {/* Duplicated active layer clipped via inset() */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0.5 z-20 grid rounded-[calc(var(--radius)-1px)] bg-primary text-primary-foreground"
        style={{
          gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
          clipPath: `inset(0 ${rightPct}% 0 ${leftPct}%)`,
          transition: "clip-path 240ms var(--ease-out)",
        }}
      >
        {options.map((opt) => (
          <span
            key={opt.id}
            className="flex items-center justify-center px-3 py-1.5 text-center"
          >
            {opt.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* Signature Interactive Hero Component:
   Real pointer-captured drag-to-fold sheet with boundary damping & velocity flick */
function DraggableHeroFold({
  creaseColor,
  surface,
  onSelectSurface,
}: {
  creaseColor: string;
  surface: SurfacePreset;
  onSelectSurface: (s: SurfacePreset) => void;
}) {
  const [progress, setProgress] = React.useState(0); // 0 = open flat, 1 = folded shut
  const [isDragging, setIsDragging] = React.useState(false);
  const dragRef = React.useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    startProgress: number;
    lastDeltaY: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startTime: 0,
    startProgress: 0,
    lastDeltaY: 0,
  });

  const DRAG_DISTANCE = 175;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) return; // Multi-touch protection
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      startProgress: progress,
      lastDeltaY: 0,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) {
      return;
    }
    const deltaY = dragRef.current.startY - e.clientY; // Upward drag closes
    dragRef.current.lastDeltaY = deltaY;
    const raw = dragRef.current.startProgress + deltaY / DRAG_DISTANCE;

    // Boundary damping past 0 and 1
    let damped = raw;
    if (raw < 0) {
      damped = raw * 0.16;
    } else if (raw > 1) {
      damped = 1 + (raw - 1) * 0.14;
    }
    setProgress(Math.max(-0.08, Math.min(1.06, damped)));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) {
      return;
    }
    const elapsed = Math.max(1, performance.now() - dragRef.current.startTime);
    const deltaY = dragRef.current.lastDeltaY;
    const velocity = Math.abs(deltaY) / elapsed;

    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    setIsDragging(false);

    // Click toggle if barely moved
    if (Math.abs(deltaY) < 6) {
      setProgress((prev) => (prev > 0.5 ? 0 : 1));
      return;
    }

    // Momentum flick threshold (Emil's 0.11 px/ms rule)
    if (velocity > 0.11) {
      setProgress(deltaY > 0 ? 1 : 0);
      return;
    }

    setProgress(progress > 0.42 ? 1 : 0);
  };

  const clamped = Math.max(0, Math.min(1, progress));
  const angleDeg = -(progress * 88);
  const creaseOpacity = Math.max(0, Math.min(1, progress)) * 0.36;
  const isClosed = !isDragging && progress >= 0.95;

  return (
    <div className="flex flex-1 flex-col justify-between gap-6 bg-signal p-6 text-signal-foreground sm:p-10">
      {/* Top telemetry bar */}
      <div className="flex items-center justify-between border-b border-signal-foreground/25 pb-3 font-mono text-xs">
        <div className="flex items-center gap-3">
          <DragHingeDiagram progress={progress} />
          <span className="tabular-nums">
            {Math.round(clamped * 88)}° HINGE
          </span>
        </div>
        <button
          type="button"
          onClick={() => setProgress((p) => (p > 0.5 ? 0 : 1))}
          className="pressable border border-signal-foreground/35 px-2.5 py-1 text-[11px] uppercase tracking-wider transition-colors hover:bg-signal-foreground/15"
        >
          {isClosed ? "Unfold" : "Fold shut"}
        </button>
      </div>

      {/* Physical draggable 3D sheet */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-4">
        <div className="flex flex-col text-foreground">
          {/* Fixed top hinge bar */}
          <div className="relative z-20 flex items-center justify-between rounded-t-[var(--radius)] border border-border bg-card px-4 py-3 text-xs font-mono">
            <span className="font-medium text-foreground">
              DRAGGABLE 3D SHEET
            </span>
            <span className="text-muted-foreground tabular-nums">
              {isDragging ? "DRAGGING" : isClosed ? "FOLDED" : "FLAT"}
            </span>
          </div>

          {/* 3D Hinged Flap */}
          <div style={{ perspective: "1100px" }} className="relative w-full">
            <div
              className="relative w-full origin-top overflow-hidden rounded-b-[var(--radius)] border-x border-b border-border bg-card [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform motion-reduce:!transform-none"
              style={{
                transform: `rotateX(${angleDeg.toFixed(2)}deg)`,
                transition: isDragging
                  ? "none"
                  : "transform 340ms var(--ease-out)",
              }}
            >
              <div className="flex flex-col gap-5 p-5">
                <div className="flex flex-col gap-1.5">
                  <p className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                    Grab the bottom edge and drag upward, or flick to snap.
                  </p>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Pointer capture tracks your drag past the hinge with soft
                    boundary damping and dynamic top-edge crease lighting.
                  </p>
                </div>

                {/* Live material switcher directly on the folding sheet */}
                <div className="grid grid-cols-2 border border-border font-mono text-[11px] sm:grid-cols-4">
                  {SURFACES.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectSurface(item.id)}
                      className={cn(
                        "pressable py-2 transition-colors sm:py-1.5",
                        idx % 2 === 1 && "border-l border-border",
                        idx >= 2 && "border-t border-border sm:border-t-0",
                        idx > 0 && "sm:border-l sm:border-border",
                        surface === item.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-background text-foreground hover:bg-accent"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic crease shadow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 motion-reduce:hidden"
                style={{
                  background: `linear-gradient(to bottom, rgb(${creaseColor} / ${creaseOpacity.toFixed(3)}) 0%, rgb(${creaseColor} / ${(creaseOpacity * 0.3).toFixed(3)}) 55%, transparent 100%)`,
                }}
              />
            </div>
          </div>

          {/* Tactile Drag Handle */}
          <div
            role="button"
            tabIndex={0}
            aria-label={
              isClosed
                ? "Unfold interactive sheet"
                : "Drag upward or click to fold sheet"
            }
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setProgress((p) => (p > 0.5 ? 0 : 1));
              }
            }}
            className="mt-3 flex touch-none select-none items-center justify-between rounded-[var(--radius)] border border-signal-foreground/30 bg-signal-foreground/10 px-4 py-2.5 font-mono text-xs text-signal-foreground transition-colors hover:bg-signal-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal-foreground cursor-grab active:cursor-grabbing"
          >
            <span>
              {isClosed
                ? "DRAG DOWN OR CLICK TO UNFOLD"
                : "DRAG UP TO FOLD (OR FLICK)"}
            </span>
            <span aria-hidden="true" className="tracking-widest opacity-80">
              :::
            </span>
          </div>
        </div>
      </div>

      {/* Bottom coordinate bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-signal-foreground/80 sm:text-[11px]">
        <span>POINTER CAPTURE + VELOCITY FLICK</span>
        <span>ROTATEX(0° → -88°)</span>
      </div>
    </div>
  );
}

const CODE_SNIPPETS = {
  foldDrawer: `import { useState } from "react"
import { FoldDrawer } from "@/components/ui/fold-drawer"

export function ExhibitionPass() {
  const [open, setOpen] = useState(true)
  const [barcodeOpen, setBarcodeOpen] = useState(false)

  return (
    <div className="w-full max-w-lg">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between border bg-card px-5 py-3.5 text-sm font-medium"
      >
        <span>PASS #048: Spatial Print Biennale</span>
        <span>{open ? "Fold stub" : "Unfold pass"}</span>
      </button>

      <FoldDrawer
        open={open}
        angle={-86}
        duration={340}
        perspective={1200}
        creaseOpacity={0.28}
        flapClassName="overflow-hidden border-x border-b bg-card"
      >
        <div className="p-5">
          <button onClick={() => setBarcodeOpen((v) => !v)}>
            Gate barcode &amp; check-in
          </button>

          {/* Nested FoldDrawer hinges inside its parent */}
          <FoldDrawer open={barcodeOpen} angle={-78} duration={280}>
            <div className="pt-3 text-xs text-muted-foreground">
              Hall East 04, Row C, Seat 12
            </div>
          </FoldDrawer>
        </div>
      </FoldDrawer>
    </div>
  )
}`,
  scrollFoldStack: `import { useEffect, useRef, useState } from "react"
import { FoldDrawer } from "@/components/ui/fold-drawer"
import {
  ScrollFoldStack,
  ScrollFoldFlap,
} from "@/components/ui/scroll-fold-stack"

function ArchiveBox({
  title,
  summary,
  scrollRef,
}: {
  title: string
  summary: string
  scrollRef: React.RefObject<HTMLDivElement | null>
}) {
  const boxRef = useRef<HTMLElement>(null)
  const [revealed, setRevealed] = useState(false)
  const [hovered, setHovered] = useState(false)

  // Slowly fold each box as it scrolls into view; hover resets to read
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => setRevealed(Boolean(entry?.isIntersecting)),
      { root: scrollRef.current, threshold: 0.45 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [scrollRef])

  const active = hovered ? false : revealed

  return (
    <article
      ref={boxRef}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="border-t border-border bg-card p-5"
      style={{
        transformOrigin: "top center",
        transform: active
          ? "perspective(650px) rotateX(-34deg)"
          : "perspective(650px) rotateX(0deg)",
        transition: "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <h3 className="text-base font-semibold">{title}</h3>
      <FoldDrawer open={!active} angle={-84} duration={280}>
        <p className="mt-2 text-sm text-muted-foreground">{summary}</p>
      </FoldDrawer>
    </article>
  )
}

export function ArchiveHeader() {
  const scrollRef = useRef<HTMLDivElement>(null)

  return (
    <div ref={scrollRef} className="h-[470px] overflow-x-hidden overflow-y-auto">
      <ScrollFoldStack
        order="bottom-up"
        scrollContainerRef={scrollRef}
        reserveHeight
      >
        <div className="border-b bg-card px-5 py-3.5 text-sm font-semibold">
          Design Archive
        </div>

        <ScrollFoldFlap scrollRange={80} flapClassName="border-b bg-card">
          <div className="px-5 py-2.5 text-xs">Category filters</div>
        </ScrollFoldFlap>

        <ScrollFoldFlap scrollRange={80} flapClassName="border-b bg-muted/60">
          <div className="px-5 py-2 text-xs">3 sequential flaps · 240px range</div>
        </ScrollFoldFlap>

        <ScrollFoldFlap scrollRange={80} flapClassName="border-b bg-card">
          <div className="px-5 py-3.5 text-sm">Collection overview</div>
        </ScrollFoldFlap>
      </ScrollFoldStack>

      <div className="grid min-h-[720px] content-start sm:grid-cols-2 lg:grid-cols-4">
        <ArchiveBox
          title="Perspective Height Projection"
          summary="Exact 3D projected bounds keep lower surfaces flush."
          scrollRef={scrollRef}
        />
        {/* ...repeat for remaining archive boxes */}
      </div>
    </div>
  )
}`,
  viewportUnfold: `import { ViewportUnfold } from "@/components/ui/viewport-unfold"

export function TurningSheet() {
  return (
    <ViewportUnfold
      angle={76}
      perspective={1400}
      creaseOpacity={0.3}
      sheetClassName="border bg-card p-6"
    >
      <h3 className="text-xl font-semibold">Ready for production</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Unfolds smoothly from 76° to 0° as it enters the viewport.
      </p>
    </ViewportUnfold>
  )
}`,
  cascadingFold: `import { useState } from "react"
import { FoldDrawer } from "@/components/ui/fold-drawer"

export function CascadingMap() {
  const [panels, setPanels] = useState([true, true, true, true])

  const cascade = (open: boolean) => {
    const order = open ? [0, 1, 2, 3] : [3, 2, 1, 0]
    order.forEach((idx, step) => {
      setTimeout(() => {
        setPanels((prev) => prev.map((v, i) => (i === idx ? open : v)))
      }, step * 115)
    })
  }

  return (
    <div className="flex flex-col">
      {panels.map((open, i) => (
        <FoldDrawer key={i} open={open} angle={-86} duration={320}>
          <div className="border-x border-b bg-card p-4">Panel {i + 1}</div>
        </FoldDrawer>
      ))}
    </div>
  )
}`,
  accordionInstrument: `import { useState } from "react"
import { FoldDrawer } from "@/components/ui/fold-drawer"

export function AccordionBellows() {
  const [openPleats, setOpenPleats] = useState(6)

  return (
    <div className="inline-flex h-[480px] items-stretch">
      {/* Left 24-button Stradella bass + 10 horizontal FoldDrawer pleats + right 25-key keyboard */}
      {Array.from({ length: 10 }).map((_, i) => (
        <FoldDrawer
          key={i}
          orientation="horizontal"
          origin="left"
          open={i < openPleats}
          angle={87}
          duration={210 + i * 16}
          perspective={1000}
          creaseOpacity={0.44}
        >
          <div className="h-full w-8 border-y border-r bg-card" />
        </FoldDrawer>
      ))}
    </div>
  )
}`,
};

const AGENT_PROMPTS = {
  full: `Install fold-ui in this project via the shadcn registry:

npx shadcn@latest add ${REGISTRY_BASE}/fold-ui.json

This adds three zero-dependency 3D folding primitives to components/ui/:
- FoldDrawer (vertical rotateX or horizontal rotateY hinged drawers/panels)
- ScrollFoldStack + ScrollFoldFlap (sequential scroll-linked origami headers)
- ViewportUnfold (3D turning-page reveal on viewport entry)

Integration rules:
1. Keep the trigger and <FoldDrawer> as sibling hinged surfaces. Put borders, background, and rounded corners on flapClassName (never wrap both inside a single 2D overflow-hidden card).
2. For sticky <ScrollFoldStack> headers, pass reserveHeight and place bottom borders on each <ScrollFoldFlap flapClassName="..."> so borders tilt with the 3D flap.
3. Match our existing Tailwind/shadcn theme tokens (bg-card, border-border) and set creaseColor to an RGB triplet (e.g. "0 0 0") that fits our surface.`,
  drawer: `Install FoldDrawer from the fold-ui shadcn registry:

npx shadcn@latest add ${REGISTRY_BASE}/fold-drawer.json

Use <FoldDrawer> for collapsible drawers, accordions, or sidebars:
- Vertical fold (default): orientation="vertical", origin="top" | "bottom", angle={-86}
- Horizontal fold (vertical crease): orientation="horizontal", origin="left" | "right", angle={86}
- Apply surface styles (border, background, shadow, rounded corners) to flapClassName so the entire card surface hinges in 3D without 2D clipping.`,
  scroll: `Install ScrollFoldStack from the fold-ui shadcn registry:

npx shadcn@latest add ${REGISTRY_BASE}/scroll-fold-stack.json

Build a sticky folding header with <ScrollFoldStack order="bottom-up" reserveHeight>:
- Keep the top pinned bar as a normal child (always visible).
- Wrap each collapsible banner or filter row in <ScrollFoldFlap scrollRange={90} flapClassName="border-b border-border bg-card">.
- Never put border-b on the outer ScrollFoldFlap className; put it on flapClassName so the edge rotates with the 3D flap.`,
} as const;

type ArchiveCategory = "All" | "Motion" | "Layout" | "Typography" | "Surfaces";

const ARCHIVE_ITEMS: {
  id: string;
  title: string;
  category: Exclude<ArchiveCategory, "All">;
  meta: string;
  summary: string;
}[] = [
  {
    id: "01",
    title: "Perspective Height Projection",
    category: "Motion",
    meta: "cos(θ) · P",
    summary:
      "Exact 3D projected bounds keep lower surfaces flush without clipping tilted edges.",
  },
  {
    id: "02",
    title: "Zero-Jitter Sticky Spacer",
    category: "Layout",
    meta: "ResizeObserver",
    summary:
      "Zero-height sticky wrapper paired with a constant spacer prevents scroll-anchoring loops.",
  },
  {
    id: "03",
    title: "Directional Crease Shading",
    category: "Surfaces",
    meta: "Dynamic alpha",
    summary:
      "Top-edge shadow gradient deepens proportionally with fold angle across all four surfaces.",
  },
  {
    id: "04",
    title: "Optical Grotesque Pairing",
    category: "Typography",
    meta: "Bricolage + Azeret",
    summary:
      "Expressive display grotesque paired with geometric monospace telemetry.",
  },
  {
    id: "05",
    title: "Reduced Motion Parity",
    category: "Motion",
    meta: "a11y native",
    summary:
      "Honors prefers-reduced-motion across every primitive while keeping full state clarity.",
  },
  {
    id: "06",
    title: "Committed Color Worlds",
    category: "Surfaces",
    meta: "OKLCH tokens",
    summary:
      "Theme-neutral CSS variables adapt from Klein Cobalt to Matcha, Carbon, or Cyanotype.",
  },
  {
    id: "07",
    title: "Auto-Height Grid Collapse",
    category: "Layout",
    meta: "0fr → 1fr",
    summary:
      "Smoothly collapses arbitrary dynamic content with zero hardcoded max-height limits.",
  },
  {
    id: "08",
    title: "Single rAF Scroll Spine",
    category: "Motion",
    meta: "Passive listeners",
    summary:
      "All scroll-linked hinges throttle to animation frames for sustained 60fps scrubbing.",
  },
  {
    id: "09",
    title: "Horizontal RotateY Bellows",
    category: "Motion",
    meta: "grid-cols 0fr",
    summary:
      "Vertical crease folding unlocks sidebars, gatefold cards, and breathing accordion pleats.",
  },
  {
    id: "10",
    title: "Boundary-Damped Gestures",
    category: "Motion",
    meta: "Pointer capture",
    summary:
      "Dragging past 0° or 88° applies soft resistance instead of hitting a rigid stop.",
  },
  {
    id: "11",
    title: "Clip-Path Tab Sweeps",
    category: "Layout",
    meta: "inset() layer",
    summary:
      "Duplicated inverted tab layers clip seamlessly across labels without awkward crossfades.",
  },
  {
    id: "12",
    title: "Overflow-X Clipping",
    category: "Layout",
    meta: "Sticky-safe",
    summary:
      "Clips forward +Z 3D projection edges horizontally without breaking position: sticky.",
  },
  {
    id: "13",
    title: "Tabular Telemetry Numerals",
    category: "Typography",
    meta: "tabular-nums",
    summary:
      "Live fold angles and air-pressure readouts stay locked in place while scrubbing.",
  },
  {
    id: "14",
    title: "Optical Scale Contrast",
    category: "Typography",
    meta: "clamp() fluid",
    summary:
      "Oversized display headlines contrast sharply against compact monospace drafting specs.",
  },
  {
    id: "15",
    title: "Cyanotype Zero-Radius Grid",
    category: "Surfaces",
    meta: "0px architectural",
    summary:
      "Prussian blueprint surfaces pair razor-sharp corners with chalk-white hairline rules.",
  },
  {
    id: "16",
    title: "Matcha Grain & Pine Ink",
    category: "Surfaces",
    meta: "SVG feTurbulence",
    summary:
      "Subtle fractal noise texture gives pale celadon stationery tactile depth under crease light.",
  },
];

const PASS_SESSIONS = [
  { id: "keynote", time: "10:00", title: "Paper & Perspective" },
  { id: "origami", time: "13:30", title: "Kinetic Interfaces" },
  { id: "spatial", time: "16:00", title: "Physical UI Systems" },
] as const;

function useCopyText() {
  const [copied, setCopied] = React.useState(false);

  const copy = React.useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  return { copied, copy };
}

function CliLine({
  command,
  label,
  className,
}: {
  command: string;
  label?: string;
  className?: string;
}) {
  const { copied, copy } = useCopyText();

  return (
    <button
      type="button"
      onClick={() => copy(command)}
      title={command}
      className={cn(
        "pressable group inline-flex max-w-full items-center justify-between gap-3 rounded-[var(--radius)] border border-border bg-card px-3.5 py-2.5 font-mono text-xs text-foreground hover:border-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-signal",
        className
      )}
    >
      <span className="truncate">
        <span className="mr-1.5 text-muted-foreground select-none">$</span>
        {label ?? command}
      </span>
      <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-muted-foreground transition-colors group-hover:text-signal">
        {copied ? "Copied ✓" : "Copy"}
      </span>
    </button>
  );
}

export function DemoPlayground() {
  const [surface, setSurface] = React.useState<SurfacePreset>("chalk");

  // Mobile navigation FoldDrawer state
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  // Page-level living masthead fold progress (0..1)
  const [mastheadFold, setMastheadFold] = React.useState(0);

  // Per-section Preview/Code tabs
  const [drawerTab, setDrawerTab] = React.useState<"preview" | "code">(
    "preview"
  );
  const [stackTab, setStackTab] = React.useState<"preview" | "code">("preview");
  const [viewportTab, setViewportTab] = React.useState<"preview" | "code">(
    "preview"
  );
  const [cascadeTab, setCascadeTab] = React.useState<"preview" | "code">(
    "preview"
  );
  const [accordionTab, setAccordionTab] = React.useState<"preview" | "code">(
    "preview"
  );
  const [agentPromptKey, setAgentPromptKey] = React.useState<
    "full" | "drawer" | "scroll"
  >("full");
  const { copied: promptCopied, copy: copyAgentPrompt } = useCopyText();

  // FoldDrawer demo state
  const [drawerOpen, setDrawerOpen] = React.useState(true);
  const [nestedOpen, setNestedOpen] = React.useState(false);
  const [showPhysics, setShowPhysics] = React.useState(false);
  const [drawerAngle, setDrawerAngle] = React.useState(-86);
  const [drawerDuration, setDrawerDuration] = React.useState(340);
  const [drawerPerspective, setDrawerPerspective] = React.useState(1200);
  const [drawerCrease, setDrawerCrease] = React.useState(0.28);
  const [drawerOrigin, setDrawerOrigin] = React.useState<"top" | "bottom">(
    "top"
  );
  const [selectedSession, setSelectedSession] =
    React.useState<string>("origami");

  // ScrollFoldStack demo state
  const stackScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [stackOrder, setStackOrder] = React.useState<"bottom-up" | "top-down">(
    "bottom-up"
  );
  const [stackProgress, setStackProgress] = React.useState(0);
  const [archiveCategory, setArchiveCategory] =
    React.useState<ArchiveCategory>("All");

  // ViewportUnfold demo state
  const viewportScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [viewportFold, setViewportFold] = React.useState(1);

  React.useEffect(() => {
    document.documentElement.dataset.surface = surface;
  }, [surface]);

  const currentSurface =
    SURFACES.find((s) => s.id === surface) ?? SURFACES[0];
  const creaseColor = currentSurface.creaseRgb;

  const resetPhysics = () => {
    setDrawerAngle(-86);
    setDrawerDuration(340);
    setDrawerPerspective(1200);
    setDrawerCrease(0.28);
    setDrawerOrigin("top");
  };

  const visibleArchiveItems =
    archiveCategory === "All"
      ? ARCHIVE_ITEMS
      : ARCHIVE_ITEMS.filter((item) => item.category === archiveCategory);

  const heroInstall = `npx shadcn@latest add ${REGISTRY_BASE}/fold-ui.json`;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-primary focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* LIVING MASTHEAD: Powered by ScrollFoldStack */}
      <ScrollFoldStack
        order="bottom-up"
        reserveHeight
        creaseColor={creaseColor}
        creaseOpacity={0.28}
        onProgressChange={setMastheadFold}
        className="z-40"
      >
        {/* Pinned top rail */}
        <header className="border-b border-border bg-background/95 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 border-x border-border/80 px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-5">
              <a
                href="#"
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-foreground"
              >
                <FoldMark className="shrink-0 text-signal" />
                <span className="text-base font-bold tracking-tight">
                  fold-ui
                </span>
              </a>

              <nav
                aria-label="Components"
                className="hidden items-center gap-4 whitespace-nowrap font-mono text-xs text-muted-foreground lg:flex xl:gap-5"
              >
                <a
                  href="#fold-drawer"
                  className="transition-colors hover:text-foreground"
                >
                  FoldDrawer
                </a>
                <a
                  href="#scroll-fold-stack"
                  className="transition-colors hover:text-foreground"
                >
                  ScrollFoldStack
                </a>
                <a
                  href="#viewport-unfold"
                  className="transition-colors hover:text-foreground"
                >
                  ViewportUnfold
                </a>
                <a
                  href="#creative-examples"
                  className="transition-colors hover:text-foreground"
                >
                  Cascade
                </a>
                <a
                  href="#accordion-instrument"
                  className="transition-colors hover:text-foreground"
                >
                  Accordion
                </a>
                <a
                  href="#agent-prompt"
                  className="transition-colors hover:text-foreground"
                >
                  Agent Prompt
                </a>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="pressable inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <GitHubMark />
                <span className="hidden sm:inline">GitHub</span>
              </a>

              <button
                type="button"
                onClick={() => setMobileNavOpen((o) => !o)}
                aria-expanded={mobileNavOpen}
                aria-label="Toggle navigation menu"
                className="pressable inline-flex items-center gap-1.5 rounded-[var(--radius)] border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-foreground lg:hidden"
              >
                <span>{mobileNavOpen ? "Close" : "Menu"}</span>
                <HingeChevron open={mobileNavOpen} />
              </button>
            </div>
          </div>

          {/* Mobile/Tablet 3D FoldDrawer Navigation */}
          <div className="lg:hidden">
            <FoldDrawer
              open={mobileNavOpen}
              angle={-84}
              duration={280}
              creaseColor={creaseColor}
              creaseOpacity={0.28}
              flapClassName="border-t border-border bg-card"
            >
              <nav
                aria-label="Mobile navigation"
                className="mx-auto grid max-w-6xl grid-cols-2 border-x border-border/80 font-mono text-xs sm:grid-cols-3"
              >
                {[
                  { href: "#fold-drawer", label: "FoldDrawer" },
                  { href: "#scroll-fold-stack", label: "ScrollFoldStack" },
                  { href: "#viewport-unfold", label: "ViewportUnfold" },
                  { href: "#creative-examples", label: "Cascade Map" },
                  { href: "#accordion-instrument", label: "MIDI Accordion" },
                  { href: "#agent-prompt", label: "Agent Prompt" },
                ].map((link, idx) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      "flex items-center justify-between border-b border-border px-4 py-3 text-foreground transition-colors hover:bg-muted",
                      idx % 2 === 1 && "border-l",
                      idx % 3 !== 0 && "sm:border-l",
                      idx % 3 === 0 && "sm:border-l-0"
                    )}
                  >
                    <span>{link.label}</span>
                    <span className="text-signal">→</span>
                  </a>
                ))}
              </nav>
            </FoldDrawer>
          </div>
        </header>

        {/* Masthead Flap 1: Live telemetry & radius */}
        <ScrollFoldFlap
          scrollRange={90}
          flapClassName="border-b border-border bg-card/95 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-x border-border/80 px-4 py-2 font-mono text-[11px] text-muted-foreground sm:px-8 sm:text-xs">
            <div className="flex items-center gap-3 sm:gap-4">
              <span>SHADCN REGISTRY</span>
              <span aria-hidden="true">/</span>
              <span>RADIUS {currentSurface.radiusLabel}</span>
              <span aria-hidden="true" className="hidden sm:inline">
                /
              </span>
              <span className="hidden tabular-nums sm:inline">
                MASTHEAD {Math.round(mastheadFold * 88)}°
              </span>
            </div>
            <span className="hidden truncate text-foreground lg:inline">
              npx shadcn@latest add {REGISTRY_BASE}/fold-ui.json
            </span>
          </div>
        </ScrollFoldFlap>

        {/* Masthead Flap 2: Scroll cue */}
        <ScrollFoldFlap
          scrollRange={85}
          flapClassName="border-b border-border bg-muted/90 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 border-x border-border/80 px-4 py-2 text-xs text-muted-foreground sm:px-8">
            <span className="truncate">
              Scroll to hinge masthead with{" "}
              <span className="font-mono text-foreground">ScrollFoldStack</span>
            </span>
            <span className="hidden shrink-0 font-mono sm:inline">
              3 PRIMITIVES · 0 DEPS
            </span>
          </div>
        </ScrollFoldFlap>
      </ScrollFoldStack>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col border-x border-border/80"
      >
        {/* HERO: Two separate vertical origami panels unfolding top-down */}
        <section
          style={{ perspective: "1600px" }}
          className="grid overflow-x-clip max-sm:grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.02fr_0.98fr]"
        >
          {/* Left Panel (unfolds vertically from top hinge) */}
          <div className="hero-panel-left relative flex flex-col justify-between gap-7 border-b border-border bg-background p-6 sm:gap-10 sm:p-10 lg:border-r lg:border-b-0 lg:p-12">
            <div
              aria-hidden="true"
              className="hero-fold-crease pointer-events-none absolute inset-0 z-30"
              style={{
                background: `linear-gradient(to bottom, rgb(${creaseColor} / 0.28) 0%, rgb(${creaseColor} / 0.08) 45%, transparent 100%)`,
              }}
            />
            <div className="flex flex-col gap-4 sm:gap-6">
              <h1
                aria-label="Fold the surface."
                className="text-[clamp(3rem,calc(25vw-0.75rem),5.75rem)] leading-[0.92] font-bold tracking-[-0.04em] text-foreground sm:text-[clamp(5.75rem,11vw,6.75rem)]"
              >
                {(["Fold the", "surface."] as const).map((line, lineIdx) => {
                  const offset = lineIdx === 0 ? 0 : 8;
                  return (
                    <span key={line} aria-hidden="true" className="block">
                      {Array.from(line).map((char, charIdx) =>
                        char === " " ? (
                          <span key={`${lineIdx}-${charIdx}`}>&nbsp;</span>
                        ) : (
                          <span
                            key={`${lineIdx}-${charIdx}`}
                            className="hero-letter-hit cursor-default"
                          >
                            <span
                              className="hero-letter-unfold"
                              style={{
                                animationDelay: `${300 + (offset + charIdx) * 48}ms`,
                              }}
                            >
                              <span className="hero-letter-glyph">{char}</span>
                            </span>
                          </span>
                        )
                      )}
                    </span>
                  );
                })}
              </h1>

              <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
                Physical 3D hinged primitives for shadcn/ui. Built on pure CSS
                perspective, dynamic crease lighting, and zero runtime
                dependencies.
              </p>
            </div>

            <div className="flex flex-col gap-6">
              <CliLine
                command={heroInstall}
                label="npx shadcn@latest add fold-ui.json"
                className="w-full"
              />

              <div className="grid grid-cols-3 border-t border-border pt-5 text-[11px] sm:text-xs">
                <a
                  href="#fold-drawer"
                  className="group flex flex-col gap-1 pr-2 sm:pr-3"
                >
                  <span className="font-mono text-muted-foreground">01</span>
                  <span className="truncate font-semibold text-foreground transition-colors group-hover:text-signal">
                    FoldDrawer
                  </span>
                </a>
                <a
                  href="#scroll-fold-stack"
                  className="group flex flex-col gap-1 border-l border-border px-2 sm:px-3"
                >
                  <span className="font-mono text-muted-foreground">02</span>
                  <span className="truncate font-semibold text-foreground transition-colors group-hover:text-signal">
                    ScrollFoldStack
                  </span>
                </a>
                <a
                  href="#viewport-unfold"
                  className="group flex flex-col gap-1 border-l border-border pl-2 sm:pl-3"
                >
                  <span className="font-mono text-muted-foreground">03</span>
                  <span className="truncate font-semibold text-foreground transition-colors group-hover:text-signal">
                    ViewportUnfold
                  </span>
                </a>
              </div>
            </div>
          </div>

          {/* Right Panel (unfolds vertically from top hinge, staggered 160ms after left) */}
          <div className="hero-panel-right relative flex flex-col">
            <div
              aria-hidden="true"
              className="hero-fold-crease pointer-events-none absolute inset-0 z-30"
              style={{
                animationDelay: "240ms",
                background: `linear-gradient(to bottom, rgb(${creaseColor} / 0.34) 0%, rgb(${creaseColor} / 0.1) 45%, transparent 100%)`,
              }}
            />
            <DraggableHeroFold
              creaseColor={creaseColor}
              surface={surface}
              onSelectSurface={setSurface}
            />
          </div>
        </section>

        {/* SECTION 01: FoldDrawer (horizontal left-hinged gatefold reveal) */}
        <OrigamiReveal
          id="fold-drawer"
          direction="left"
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="grid border-t border-border lg:grid-cols-[310px_minmax(0,1fr)]">
          <div className="flex flex-col justify-between gap-8 border-b border-border p-6 sm:p-8 lg:border-r lg:border-b-0">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs text-signal">01 / 03</span>
              <h2 className="text-3xl font-bold tracking-tight text-foreground">
                FoldDrawer
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A toggleable 3D hinged sheet that collapses to exact
                auto-height, nests cleanly inside itself, and deepens its crease
                shadow as it closes.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => setShowPhysics((prev) => !prev)}
                aria-expanded={showPhysics}
                className={cn(
                  "pressable flex w-full items-center justify-between rounded-[var(--radius)] border px-3.5 py-2.5 font-mono text-xs",
                  showPhysics
                    ? "border-foreground bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-foreground"
                )}
              >
                <span>PHYSICS LAB</span>
                <span>{showPhysics ? "−" : "+"}</span>
              </button>

              <ClipPathTabs
                ariaLabel="FoldDrawer view"
                value={drawerTab}
                onChange={setDrawerTab}
                options={[
                  { id: "preview", label: "Preview" },
                  { id: "code", label: "Code" },
                ]}
                className="w-full"
              />

              <CliLine
                command={`npx shadcn@latest add ${REGISTRY_BASE}/fold-drawer.json`}
                label="add fold-drawer.json"
                className="w-full"
              />
            </div>
          </div>

          <div className="min-w-0 p-6 sm:p-10">
            {drawerTab === "preview" ? (
              <div className="flex flex-col gap-4">
                <div
                  className={cn(
                    "bg-specimen-stage flex min-h-[390px] justify-center rounded-[var(--radius)] border border-border bg-muted/30 p-6 sm:p-10",
                    drawerOrigin === "bottom" ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "flex w-full max-w-lg",
                      drawerOrigin === "bottom"
                        ? "flex-col-reverse"
                        : "flex-col"
                    )}
                  >
                    {/* Fixed ticket stub (sits at top for top-hinge, bottom for bottom-hinge) */}
                    <button
                      type="button"
                      onClick={() => setDrawerOpen((o) => !o)}
                      aria-expanded={drawerOpen}
                      className={cn(
                        "pressable relative z-10 flex w-full items-center justify-between gap-4 border border-border bg-card px-5 py-4 text-left hover:bg-muted",
                        drawerOrigin === "bottom"
                          ? drawerOpen
                            ? "rounded-b-[var(--radius)] border-t-dashed"
                            : "rounded-[var(--radius)]"
                          : drawerOpen
                            ? "rounded-t-[var(--radius)] border-b-dashed"
                            : "rounded-[var(--radius)]"
                      )}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
                          PASS #048 · ADMIT ONE
                        </span>
                        <span className="text-xl font-bold tracking-tight text-foreground">
                          Spatial Print Biennale
                        </span>
                      </div>
                      <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                        <span>{drawerOpen ? "Fold" : "Unfold"}</span>
                        <HingeChevron open={drawerOpen} />
                      </span>
                    </button>

                    {/* Hinged ticket body */}
                    <FoldDrawer
                      open={drawerOpen}
                      angle={
                        drawerOrigin === "bottom"
                          ? Math.abs(drawerAngle)
                          : drawerAngle
                      }
                      duration={drawerDuration}
                      perspective={drawerPerspective}
                      origin={drawerOrigin}
                      creaseOpacity={drawerCrease}
                      creaseColor={creaseColor}
                      flapClassName={cn(
                        "overflow-hidden border-x border-border bg-card",
                        drawerOrigin === "bottom"
                          ? "rounded-t-[var(--radius)] border-t"
                          : "rounded-b-[var(--radius)] border-b"
                      )}
                    >
                      <div className="flex flex-col gap-5 p-5">
                        <div className="grid grid-cols-3 border border-border font-mono text-xs">
                          <div className="flex flex-col gap-0.5 p-2.5">
                            <span className="text-[10px] text-muted-foreground">
                              DATE
                            </span>
                            <span className="text-foreground">14 NOV</span>
                          </div>
                          <div className="flex flex-col gap-0.5 border-l border-border p-2.5">
                            <span className="text-[10px] text-muted-foreground">
                              HALL
                            </span>
                            <span className="text-foreground">EAST 04</span>
                          </div>
                          <div className="flex flex-col gap-0.5 border-l border-border p-2.5">
                            <span className="text-[10px] text-muted-foreground">
                              SEAT
                            </span>
                            <span className="text-foreground">ROW C · 12</span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                            Select session
                          </span>
                          <div className="flex flex-col border border-border">
                            {PASS_SESSIONS.map((session, i) => {
                              const active = selectedSession === session.id;
                              return (
                                <button
                                  key={session.id}
                                  type="button"
                                  onClick={() => setSelectedSession(session.id)}
                                  aria-pressed={active}
                                  className={cn(
                                    "pressable flex items-center justify-between px-3 py-2 text-left text-xs",
                                    i > 0 && "border-t border-border",
                                    active
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-background text-foreground hover:bg-accent/50"
                                  )}
                                >
                                  <span className="font-medium">
                                    {session.title}
                                  </span>
                                  <span className="font-mono opacity-80">
                                    {session.time}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Nested FoldDrawer: Perforated Gate Barcode */}
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => setNestedOpen((o) => !o)}
                            aria-expanded={nestedOpen}
                            className="pressable flex w-full items-center justify-between border border-dashed border-border bg-muted/40 px-3 py-2 font-mono text-xs text-foreground hover:bg-muted/80"
                          >
                            <span>GATE BARCODE &amp; CHECK-IN</span>
                            <HingeChevron
                              open={nestedOpen}
                              className="text-muted-foreground"
                            />
                          </button>

                          <FoldDrawer
                            open={nestedOpen}
                            angle={-78}
                            duration={280}
                            perspective={1000}
                            creaseOpacity={drawerCrease}
                            creaseColor={creaseColor}
                            flapClassName="overflow-hidden border-x border-b border-dashed border-border bg-background"
                          >
                            <div className="flex items-center justify-between gap-4 p-3.5">
                              <div className="flex flex-col gap-0.5 font-mono text-[11px] text-muted-foreground">
                                <span className="text-foreground">
                                  FOLD-2026-048-C12
                                </span>
                                <span>Scan at East Pavilion entrance</span>
                              </div>
                              <TicketBarcode className="shrink-0 text-foreground" />
                            </div>
                          </FoldDrawer>
                        </div>
                      </div>
                    </FoldDrawer>
                  </div>
                </div>

                {/* Collapsible Physics Lab */}
                <FoldDrawer
                  open={showPhysics}
                  angle={-78}
                  duration={260}
                  creaseOpacity={0.22}
                  creaseColor={creaseColor}
                  flapClassName="overflow-hidden rounded-[var(--radius)] border border-border bg-card"
                >
                  <div className="flex flex-col gap-5 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 font-mono text-xs">
                      <span className="text-muted-foreground">
                        LIVE PHYSICS PARAMETERS
                      </span>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                          {(["top", "bottom"] as const).map((edge) => (
                            <button
                              key={edge}
                              type="button"
                              onClick={() => setDrawerOrigin(edge)}
                              className={cn(
                                "border-b pb-0.5 uppercase transition-colors",
                                drawerOrigin === edge
                                  ? "border-signal text-foreground"
                                  : "border-transparent text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {edge}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={resetPhysics}
                          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        >
                          RESET
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="flex flex-col gap-2.5 font-mono text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">ANGLE</span>
                          <span className="text-foreground tabular-nums">
                            {drawerAngle}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-90}
                          max={-20}
                          value={drawerAngle}
                          onChange={(e) =>
                            setDrawerAngle(Number(e.target.value))
                          }
                          className="fold-slider"
                        />
                      </label>

                      <label className="flex flex-col gap-2.5 font-mono text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            DURATION
                          </span>
                          <span className="text-foreground tabular-nums">
                            {drawerDuration}ms
                          </span>
                        </div>
                        <input
                          type="range"
                          min={150}
                          max={800}
                          step={10}
                          value={drawerDuration}
                          onChange={(e) =>
                            setDrawerDuration(Number(e.target.value))
                          }
                          className="fold-slider"
                        />
                      </label>

                      <label className="flex flex-col gap-2.5 font-mono text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">DEPTH</span>
                          <span className="text-foreground tabular-nums">
                            {drawerPerspective}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={400}
                          max={2000}
                          step={50}
                          value={drawerPerspective}
                          onChange={(e) =>
                            setDrawerPerspective(Number(e.target.value))
                          }
                          className="fold-slider"
                        />
                      </label>

                      <label className="flex flex-col gap-2.5 font-mono text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">CREASE</span>
                          <span className="text-foreground tabular-nums">
                            {Math.round(drawerCrease * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.55}
                          step={0.02}
                          value={drawerCrease}
                          onChange={(e) =>
                            setDrawerCrease(Number(e.target.value))
                          }
                          className="fold-slider"
                        />
                      </label>
                    </div>
                  </div>
                </FoldDrawer>
              </div>
            ) : (
              <CodeBlock
                code={CODE_SNIPPETS.foldDrawer}
                filename="exhibition-pass.tsx"
              />
            )}
          </div>
        </section>
        </OrigamiReveal>

        {/* SECTION 02: ScrollFoldStack (vertical top-down broadsheet fold) */}
        <OrigamiReveal
          id="scroll-fold-stack"
          direction="top"
          angle={-68}
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="flex flex-col gap-6 border-t border-border p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="flex max-w-xl flex-col gap-2">
              <span className="font-mono text-xs text-signal">02 / 03</span>
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                ScrollFoldStack
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Coordinates stacked header flaps to fold sequentially as you
                scroll: the exact primitive driving this page&apos;s masthead
                above.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ClipPathTabs
                ariaLabel="ScrollFoldStack fold order"
                value={stackOrder}
                onChange={setStackOrder}
                options={[
                  { id: "bottom-up", label: "bottom-up" },
                  { id: "top-down", label: "top-down" },
                ]}
              />

              <ClipPathTabs
                ariaLabel="ScrollFoldStack view"
                value={stackTab}
                onChange={setStackTab}
                options={[
                  { id: "preview", label: "Preview" },
                  { id: "code", label: "Code" },
                ]}
              />

              <CliLine
                command={`npx shadcn@latest add ${REGISTRY_BASE}/scroll-fold-stack.json`}
                label="add scroll-fold-stack.json"
              />
            </div>
          </div>

          {stackTab === "preview" ? (
            <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-muted/25">
              <div
                ref={stackScrollRef}
                className="relative h-[470px] overflow-x-hidden overflow-y-auto"
              >
                <ScrollFoldStack
                  order={stackOrder}
                  scrollContainerRef={stackScrollRef}
                  reserveHeight
                  creaseColor={creaseColor}
                  onProgressChange={setStackProgress}
                >
                  {/* Pinned top bar */}
                  <div className="flex items-center justify-between border-b border-border bg-card px-5 py-3.5">
                    <div className="flex items-baseline gap-3">
                      <span className="text-base font-bold tracking-tight text-foreground">
                        Design Archive
                      </span>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {visibleArchiveItems.length} entries
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="text-signal tabular-nums">
                        {Math.round(stackProgress * 100)}% FOLDED
                      </span>
                      <span className="hidden text-muted-foreground sm:inline">
                        SCROLL ↓
                      </span>
                    </div>
                  </div>

                  {/* Flap 1: Interactive category filter bar */}
                  <ScrollFoldFlap
                    scrollRange={80}
                    flapClassName="border-b border-border bg-card"
                  >
                    <div className="flex flex-wrap items-center gap-5 px-5 py-2.5 font-mono text-xs">
                      {(
                        [
                          "All",
                          "Motion",
                          "Layout",
                          "Typography",
                          "Surfaces",
                        ] as const
                      ).map((cat) => {
                        const active = archiveCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setArchiveCategory(cat)}
                            aria-pressed={active}
                            className={cn(
                              "pressable border-b-2 py-0.5 transition-colors",
                              active
                                ? "border-signal text-foreground"
                                : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </ScrollFoldFlap>

                  {/* Flap 2: Metadata & fold-order telemetry strip */}
                  <ScrollFoldFlap
                    scrollRange={80}
                    flapClassName="border-b border-border bg-muted"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2 font-mono text-[11px] text-muted-foreground">
                      <span>3 SEQUENTIAL FLAPS · 240PX TOTAL RANGE</span>
                      <span>
                        ORDER: {stackOrder.toUpperCase()} · RESERVE HEIGHT ON
                      </span>
                    </div>
                  </ScrollFoldFlap>

                  {/* Flap 3: Collection overview */}
                  <ScrollFoldFlap
                    scrollRange={80}
                    flapClassName="border-b border-border bg-card"
                  >
                    <div className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-foreground">
                        Field notes on physical motion, perspective bounds, and
                        tactile interface systems.
                      </p>
                      <span className="shrink-0 font-mono text-xs text-signal">
                        2026 INDEX
                      </span>
                    </div>
                  </ScrollFoldFlap>
                </ScrollFoldStack>

                {/* Breakpoint-free responsive archive grid: each box runs its own description-matched fold on click */}
                <div className="grid min-h-[720px] content-start border-b border-border sm:grid-cols-2 lg:grid-cols-4">
                  {visibleArchiveItems.map((item, i) => (
                    <ArchiveInteractiveCard
                      key={item.id}
                      item={item}
                      index={i}
                      creaseColor={creaseColor}
                      scrollContainerRef={stackScrollRef}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <CodeBlock
              code={CODE_SNIPPETS.scrollFoldStack}
              filename="archive-header.tsx"
            />
          )}
        </section>
        </OrigamiReveal>

        {/* SECTION 03: ViewportUnfold (horizontal right-hinged gatefold reveal) */}
        <OrigamiReveal
          id="viewport-unfold"
          direction="right"
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_310px]">
          <div className="order-2 min-w-0 p-6 sm:p-10 lg:order-1">
            {viewportTab === "preview" ? (
              <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-muted/25">
                <div
                  ref={viewportScrollRef}
                  className="relative h-[430px] overflow-x-hidden overflow-y-auto p-6 sm:p-10"
                >
                  <div className="mx-auto flex max-w-lg flex-col gap-4 pb-24">
                    <h3 className="text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
                      Why physical hinges feel calmer than slide-ins
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Most scroll reveals translate elements upward and fade
                      opacity. A top-hinged fold anchors the leading edge to the
                      document flow so new surfaces settle into place like a
                      turned sheet rather than drifting in from nowhere.
                    </p>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Because rotation and crease shading tie directly to scroll
                      position through a single passive rAF listener, scrubbing
                      stays immediate with zero layout thrashing.
                    </p>
                    <p className="pt-2 font-mono text-xs uppercase tracking-wider text-signal">
                      Scroll inside to unfold both sheets ↓
                    </p>
                  </div>

                  {/* Sheet 01 */}
                  <div className="mx-auto mb-6 max-w-lg">
                    <ViewportUnfold
                      scrollContainerRef={viewportScrollRef}
                      creaseColor={creaseColor}
                      angle={70}
                      sheetClassName="rounded-[var(--radius)] border border-border bg-card p-6"
                    >
                      <blockquote className="flex flex-col gap-3">
                        <p className="text-xl font-medium leading-snug tracking-tight text-foreground">
                          &ldquo;When every surface obeys one physical rule,
                          motion stops feeling like decoration and starts
                          feeling like material.&rdquo;
                        </p>
                        <footer className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                          Sheet 01 · rotateX(70° → 0°)
                        </footer>
                      </blockquote>
                    </ViewportUnfold>
                  </div>

                  {/* Sheet 02 */}
                  <div className="mx-auto max-w-lg pb-6">
                    <ViewportUnfold
                      scrollContainerRef={viewportScrollRef}
                      creaseColor={creaseColor}
                      onFoldChange={setViewportFold}
                      sheetClassName="rounded-[var(--radius)] border border-border bg-card p-6"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
                            Sheet 02
                          </span>
                          <h4 className="text-xl font-bold tracking-tight text-foreground">
                            Drop straight into your registry
                          </h4>
                          <p className="text-sm text-muted-foreground">
                            Works on window scrolling or any nested scroll
                            container ref.
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-foreground tabular-nums">
                          {Math.round((1 - viewportFold) * 100)}% FLAT
                        </span>
                      </div>
                    </ViewportUnfold>
                  </div>
                </div>
              </div>
            ) : (
              <CodeBlock
                code={CODE_SNIPPETS.viewportUnfold}
                filename="turning-sheet.tsx"
              />
            )}
          </div>

          <div className="order-1 flex flex-col justify-between gap-8 border-b border-border p-6 sm:p-8 lg:order-2 lg:border-b-0 lg:border-l">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs text-signal">03 / 03</span>
              <h2 className="text-3xl font-bold tracking-tight text-foreground">
                ViewportUnfold
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Starts hinged away below the viewport and smoothly flattens from
                76° to 0° as it enters view, anchoring new surfaces like turned
                pages.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between border-y border-border py-2.5 font-mono text-xs">
                <span className="text-muted-foreground">SHEET ANGLE</span>
                <span className="text-signal tabular-nums">
                  {Math.round(viewportFold * 76)}° → 0°
                </span>
              </div>

              <ClipPathTabs
                ariaLabel="ViewportUnfold view"
                value={viewportTab}
                onChange={setViewportTab}
                options={[
                  { id: "preview", label: "Preview" },
                  { id: "code", label: "Code" },
                ]}
                className="w-full"
              />

              <CliLine
                command={`npx shadcn@latest add ${REGISTRY_BASE}/viewport-unfold.json`}
                label="add viewport-unfold.json"
                className="w-full"
              />
            </div>
          </div>
        </section>
        </OrigamiReveal>

        {/* SECTION 04: Cascading Pocket Map (bottom-up vertical origami fold) */}
        <OrigamiReveal
          id="creative-examples"
          direction="bottom"
          angle={64}
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="grid border-t border-border lg:grid-cols-[310px_minmax(0,1fr)]">
          <div className="flex flex-col justify-between gap-8 border-b border-border p-6 sm:p-8 lg:border-r lg:border-b-0">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs text-signal">
                COMPOSITION 01
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-foreground">
                Cascading Pocket Map
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Four chained FoldDrawer panels that ripple open top-down and
                collapse in reverse bottom-up order, with adjustable stagger
                timing and a live cross-section schematic.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <ClipPathTabs
                ariaLabel="Cascading fold view"
                value={cascadeTab}
                onChange={setCascadeTab}
                options={[
                  { id: "preview", label: "Preview" },
                  { id: "code", label: "Code" },
                ]}
                className="w-full"
              />
            </div>
          </div>

          <div className="min-w-0 p-6 sm:p-10">
            {cascadeTab === "preview" ? (
              <CascadingFoldExample creaseColor={creaseColor} />
            ) : (
              <CodeBlock
                code={CODE_SNIPPETS.cascadingFold}
                filename="cascading-map.tsx"
              />
            )}
          </div>
        </section>
        </OrigamiReveal>

        {/* SECTION 05: Playable MIDI Accordion (horizontal bellows-axis fold) */}
        <OrigamiReveal
          id="accordion-instrument"
          direction="left"
          angle={-54}
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="flex flex-col gap-6 border-t border-border p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="flex max-w-2xl flex-col gap-2">
              <span className="font-mono text-xs text-signal">
                COMPOSITION 02 · FULL INSTRUMENT
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Playable MIDI Accordion
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                A 25-key chromatic treble keyboard and 24-button Stradella bass
                matrix connected by 10 horizontal FoldDrawer bellows. Pick a
                song, drop in any Standard MIDI (.mid) file, or plug in a USB
                MIDI keyboard.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <ClipPathTabs
                ariaLabel="Accordion instrument view"
                value={accordionTab}
                onChange={setAccordionTab}
                options={[
                  { id: "preview", label: "Instrument" },
                  { id: "code", label: "Code" },
                ]}
              />
            </div>
          </div>

          {accordionTab === "preview" ? (
            <AccordionInstrument creaseColor={creaseColor} />
          ) : (
            <CodeBlock
              code={CODE_SNIPPETS.accordionInstrument}
              filename="accordion-bellows.tsx"
            />
          )}
        </section>
        </OrigamiReveal>

        {/* SECTION 06: Copy-Paste Prompt for AI Coding Agents */}
        <OrigamiReveal
          id="agent-prompt"
          direction="right"
          angle={54}
          creaseColor={creaseColor}
          className="scroll-mt-16"
          sheetClassName="bg-background"
        >
          <section className="grid border-t border-border lg:grid-cols-[310px_minmax(0,1fr)]">
            <div className="flex flex-col justify-between gap-8 border-b border-border p-6 sm:p-8 lg:border-r lg:border-b-0">
              <div className="flex flex-col gap-3">
                <span className="font-mono text-xs text-signal">
                  AI AGENT READY
                </span>
                <h2 className="text-3xl font-bold tracking-tight text-foreground">
                  Prompt your agent
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Copy a ready-to-paste prompt for Claude Code, Cursor, Codex,
                  or Antigravity. Includes the shadcn registry install command
                  and exact 3D hinge layout rules.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <ClipPathTabs
                  ariaLabel="Agent prompt preset"
                  value={agentPromptKey}
                  onChange={setAgentPromptKey}
                  options={[
                    { id: "full", label: "Full" },
                    { id: "drawer", label: "Drawer" },
                    { id: "scroll", label: "Scroll" },
                  ]}
                  className="w-full"
                />

                <button
                  type="button"
                  onClick={() => copyAgentPrompt(AGENT_PROMPTS[agentPromptKey])}
                  className="pressable flex w-full items-center justify-between rounded-[var(--radius)] border border-foreground bg-primary px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-primary-foreground"
                >
                  <span>
                    {promptCopied ? "Prompt copied" : "Copy agent prompt"}
                  </span>
                  <span>{promptCopied ? "✓" : "COPY"}</span>
                </button>
              </div>
            </div>

            <div className="min-w-0 p-6 sm:p-10">
              <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5 font-mono text-xs">
                  <span className="text-muted-foreground">
                    PROMPT ·{" "}
                    {agentPromptKey === "full"
                      ? "FULL REGISTRY SETUP"
                      : agentPromptKey === "drawer"
                        ? "FOLDDRAWER"
                        : "SCROLLFOLDSTACK"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyAgentPrompt(AGENT_PROMPTS[agentPromptKey])
                    }
                    className="uppercase tracking-wider text-muted-foreground transition-colors hover:text-signal"
                  >
                    {promptCopied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <pre className="h-[340px] w-full overflow-auto whitespace-pre-wrap p-5 font-mono text-xs leading-6 text-foreground">
                  {AGENT_PROMPTS[agentPromptKey]}
                </pre>
              </div>
            </div>
          </section>
        </OrigamiReveal>
      </main>

      {/* GRAND FINALE: Committed Color-Drenched Window-Scroll ViewportUnfold Footer */}
      <ViewportUnfold
        creaseColor={creaseColor}
        creaseOpacity={0.36}
        sheetClassName="border-t border-border bg-signal text-signal-foreground"
      >
        <footer className="mx-auto flex max-w-6xl flex-col gap-10 border-x border-signal-foreground/20 px-6 py-16 sm:px-10">
          <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-xs uppercase tracking-[0.14em] opacity-80">
                Unfolded with ViewportUnfold
              </span>
              <p className="text-[clamp(3.25rem,8vw,6.25rem)] leading-[0.88] font-bold tracking-[-0.045em]">
                fold-ui
              </p>
            </div>

            <div className="flex flex-col items-start gap-2 md:items-end">
              <span className="font-mono text-xs uppercase tracking-wider opacity-80">
                Install all three primitives
              </span>
              <CliLine
                command={heroInstall}
                label="npx shadcn@latest add fold-ui.json"
                className="border-signal-foreground/30 bg-signal-foreground/10 text-signal-foreground hover:border-signal-foreground [&>span]:text-signal-foreground"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-signal-foreground/25 pt-6 font-mono text-xs opacity-90 sm:flex-row sm:items-center sm:justify-between">
            <span>SURFACE-AGNOSTIC 3D PRIMITIVES FOR SHADCN/UI</span>
            <div className="flex flex-wrap items-center gap-5">
              <a
                href="/r/fold-drawer.json"
                className="underline-offset-4 hover:underline"
              >
                fold-drawer.json
              </a>
              <a
                href="/r/scroll-fold-stack.json"
                className="underline-offset-4 hover:underline"
              >
                scroll-fold-stack.json
              </a>
              <a
                href="/r/viewport-unfold.json"
                className="underline-offset-4 hover:underline"
              >
                viewport-unfold.json
              </a>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
              >
                <GitHubMark className="size-3.5" />
                <span>GitHub</span>
              </a>
            </div>
          </div>
        </footer>
      </ViewportUnfold>
    </div>
  );
}
