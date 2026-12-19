"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";

export interface ArchiveItem {
  id: string;
  title: string;
  category: "Motion" | "Layout" | "Typography" | "Surfaces";
  meta: string;
  summary: string;
}

export function ArchiveInteractiveCard({
  item,
  index,
  creaseColor,
  scrollContainerRef,
}: {
  item: ArchiveItem;
  index: number;
  creaseColor: string;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}) {
  const cardRef = React.useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [manualOverride, setManualOverride] = React.useState<boolean | null>(
    null
  );
  const [liveDeg, setLiveDeg] = React.useState(0);

  // Slowly activate each card on its own once the user scrolls down to reveal it
  React.useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    const container = scrollContainerRef?.current ?? null;
    let timerId: number | null = null;
    let isVisible = false;

    const scheduleIfScrolled = () => {
      const scrollY = container ? container.scrollTop : window.scrollY;
      if (isVisible && scrollY > 12) {
        if (timerId !== null) window.clearTimeout(timerId);
        timerId = window.setTimeout(
          () => setRevealed(true),
          160 + (index % 4) * 140
        );
      } else if (scrollY <= 4) {
        if (timerId !== null) window.clearTimeout(timerId);
        setRevealed(false);
        setManualOverride(null);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (isVisible) {
          scheduleIfScrolled();
        } else {
          if (timerId !== null) window.clearTimeout(timerId);
          setRevealed(false);
          setManualOverride(null);
        }
      },
      {
        root: container,
        threshold: 0.45,
      }
    );

    observer.observe(el);
    const target: EventTarget = container ?? window;
    target.addEventListener("scroll", scheduleIfScrolled, { passive: true });

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      observer.disconnect();
      target.removeEventListener("scroll", scheduleIfScrolled);
    };
  }, [index, scrollContainerRef]);

  // Hovering resets the card cleanly to its readable description
  const active = hovered
    ? false
    : manualOverride !== null
      ? manualOverride
      : revealed;

  // Card 13: live tabular-nums angle sweep
  React.useEffect(() => {
    if (item.id !== "13") return;
    if (!active) {
      setLiveDeg(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / 680);
      setLiveDeg(Math.round(t * 88));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, item.id]);

  const handleClick = () => {
    setManualOverride((prev) => (prev === null ? !active : !prev));
  };

  const cellBorderClass = cn(
    "relative overflow-x-clip border-t border-border bg-card text-left transition-colors",
    index % 2 === 1 && "sm:border-l",
    index % 4 !== 0 && "lg:border-l"
  );

  // Per-card transform & visual treatment matching its exact description
  const slowEase = "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)";
  const getCardTransform = (): React.CSSProperties => {
    if (!active) {
      return {
        transform: "perspective(700px) rotateX(0deg) rotateY(0deg)",
        transition: "transform 360ms var(--ease-out)",
      };
    }
    switch (item.id) {
      case "01": // Perspective Height Projection
        return {
          transformOrigin: "top center",
          transform: "perspective(460px) rotateX(-52deg)",
          transition: slowEase,
        };
      case "03": // Directional Crease Shading
        return {
          transformOrigin: "top center",
          transform: "perspective(700px) rotateX(-34deg)",
          transition: slowEase,
        };
      case "10": // Boundary-Damped Gestures
        return {
          transformOrigin: "top center",
          transform: "perspective(650px) rotateX(-24deg)",
          transition: slowEase,
        };
      case "12": // Overflow-X Clipping (tilts forward +Z!)
        return {
          transformOrigin: "top center",
          transform: "perspective(480px) rotateX(32deg)",
          transition: slowEase,
        };
      case "13": // Tabular Telemetry Numerals
        return {
          transformOrigin: "top center",
          transform: "perspective(700px) rotateX(-32deg)",
          transition: slowEase,
        };
      case "14": // Optical Scale Contrast
        return {
          transformOrigin: "top center",
          transform: "perspective(700px) rotateX(-18deg)",
          transition: slowEase,
        };
      case "15": // Cyanotype Zero-Radius Grid (hinges vertically)
        return {
          transformOrigin: "left center",
          transform: "perspective(650px) rotateY(32deg)",
          transition: slowEase,
        };
      case "16": // Matcha Grain & Pine Ink (bottom hinge)
        return {
          transformOrigin: "bottom center",
          transform: "perspective(650px) rotateX(44deg)",
          transition: slowEase,
        };
      default:
        return {
          transform: "perspective(700px) rotateX(0deg)",
          transition: slowEase,
        };
    }
  };

  return (
    <article
      ref={cardRef}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className={cellBorderClass}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={active}
        className={cn(
          "group relative flex h-full w-full flex-col justify-between gap-3 p-5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-signal",
          item.id === "05" && active && "bg-muted",
          item.id === "06" && active && "bg-signal text-signal-foreground"
        )}
        style={getCardTransform()}
      >
        {/* Card 03 & 16: Dramatic directional crease shadow overlay */}
        {(item.id === "03" || item.id === "16" || item.id === "01") && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
            style={{
              opacity: active ? 1 : 0,
              background:
                item.id === "16"
                  ? `linear-gradient(to top, rgb(${creaseColor} / 0.42) 0%, transparent 70%)`
                  : `linear-gradient(to bottom, rgb(${creaseColor} / ${item.id === "03" ? "0.48" : "0.32"}) 0%, transparent 72%)`,
            }}
          />
        )}

        {/* Card 11: Clip-path inverted sweep layer */}
        {item.id === "11" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between bg-primary p-5 text-primary-foreground"
            style={{
              clipPath: active
                ? "inset(0 0% 0 0)"
                : "inset(0 100% 0 0)",
              transition: "clip-path 320ms var(--ease-out)",
            }}
          >
            <div className="flex items-center justify-between font-mono text-[11px] opacity-80">
              <span>{item.category.toUpperCase()}</span>
              <span>CLIPPED</span>
            </div>
            <div className="text-base font-semibold leading-snug">
              {item.title}
            </div>
            <p className="text-sm leading-relaxed opacity-85">
              {item.summary}
            </p>
          </div>
        )}

        {/* Top metadata row */}
        <div
          className={cn(
            "flex w-full items-center justify-between font-mono text-[11px]",
            item.id === "06" && active
              ? "text-signal-foreground/80"
              : "text-muted-foreground"
          )}
        >
          <span>{item.category.toUpperCase()}</span>
          <span className="tabular-nums">
            {item.id === "13"
              ? `${liveDeg}°`
              : item.id === "05" && active
                ? "0ms INSTANT"
                : item.meta}
          </span>
        </div>

        {/* Title (Card 04 folds title, Card 14 scales title) */}
        <div className="flex flex-col gap-2">
          <h3
            className={cn(
              "text-base font-semibold leading-snug transition-all duration-300",
              item.id === "06" && active
                ? "text-signal-foreground"
                : "text-foreground",
              item.id === "14" && active && "text-xl tracking-tight"
            )}
            style={
              item.id === "04"
                ? {
                    transformOrigin: "top center",
                    transform: active
                      ? "perspective(400px) rotateX(-68deg)"
                      : "perspective(400px) rotateX(0deg)",
                  }
                : undefined
            }
          >
            {item.title}
          </h3>

          {/* Card 02: Zero-Jitter Sticky Spacer demo */}
          {item.id === "02" ? (
            <div className="relative min-h-[54px]">
              <FoldDrawer
                open={!active}
                angle={-84}
                duration={280}
                creaseColor={creaseColor}
                flapClassName="bg-card"
              >
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.summary}
                </p>
              </FoldDrawer>
              {active && (
                <div className="border border-dashed border-signal/60 px-2.5 py-2 font-mono text-[10px] text-signal">
                  SPACER RESERVED · 0px JITTER
                </div>
              )}
            </div>
          ) : item.id === "07" ? (
            /* Card 07: Auto-Height Grid Collapse */
            <div className="flex flex-col gap-2">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {item.summary}
              </p>
              <FoldDrawer
                open={active}
                angle={-84}
                duration={300}
                creaseColor={creaseColor}
                flapClassName="border-t border-dashed border-border pt-2"
              >
                <span className="font-mono text-[10px] text-signal">
                  grid-template-rows: 0fr → 1fr
                </span>
              </FoldDrawer>
            </div>
          ) : item.id === "09" ? (
            /* Card 09: Horizontal RotateY Bellows */
            <div className="flex items-stretch gap-2">
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                {item.summary}
              </p>
              <FoldDrawer
                orientation="horizontal"
                origin="left"
                open={active}
                angle={86}
                duration={300}
                creaseColor={creaseColor}
                flapClassName="flex items-center border-l border-signal bg-signal/10 px-2 font-mono text-[10px] text-signal"
              >
                <span className="whitespace-nowrap">rotateY</span>
              </FoldDrawer>
            </div>
          ) : (
            <p
              className={cn(
                "text-sm leading-relaxed",
                item.id === "06" && active
                  ? "text-signal-foreground/85"
                  : "text-muted-foreground"
              )}
            >
              {item.summary}
            </p>
          )}
        </div>

        {/* Card 08: 3-bar rAF ripple indicator */}
        {item.id === "08" && (
          <div className="grid grid-cols-3 gap-1 pt-1">
            {[0, 1, 2].map((b) => (
              <span
                key={b}
                className="h-1.5 bg-signal/80 transition-transform duration-300"
                style={{
                  transformOrigin: "top center",
                  transitionDelay: `${b * 75}ms`,
                  transform: active
                    ? "perspective(200px) rotateX(-80deg)"
                    : "perspective(200px) rotateX(0deg)",
                }}
              />
            ))}
          </div>
        )}

        {/* Subtle interactive cue */}
        <span
          className={cn(
            "font-mono text-[10px] uppercase tracking-wider transition-colors",
            item.id === "06" && active
              ? "text-signal-foreground/80"
              : active
                ? "text-signal"
                : "text-muted-foreground/60 group-hover:text-signal"
          )}
        >
          {hovered ? "Reading" : active ? "Hover to read" : "Scroll to fold"}
        </span>
      </button>
    </article>
  );
}
