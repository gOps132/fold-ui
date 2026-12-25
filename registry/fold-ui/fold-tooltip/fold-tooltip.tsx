"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { readCssSpeed, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldTooltipProps = {
  /** What the tooltip says. Keep it short; it cannot hold controls. */
  content: React.ReactNode;
  /** A small picture on a second leaf. Decoration only. */
  art?: React.ReactNode;
  /** One focusable element, such as a button. */
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/** Space kept between the tooltip and the edge of the screen. */
const EDGE = 12;
/** Leaf height, unless the words need more. */
const LEAF = 76;

/** A tag that unfolds above its control on hover and focus. Escape puts it away. */
export function FoldTooltip({ content, art, children, grain, speed, className }: FoldTooltipProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  // Stays on the page while it folds away.
  const [shown, setShown] = React.useState(false);
  const [place, setPlace] = React.useState({ dx: 0, below: false });
  const root = React.useRef<HTMLSpanElement>(null);
  const layer = React.useRef<HTMLSpanElement>(null);
  const words = React.useRef<HTMLSpanElement>(null);
  const leaves = React.useRef<Array<HTMLElement | null>>([]);
  const leaving = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const count = art ? 2 : 1;
  const rate = speed ?? 1;

  const fold = useSpring(
    open ? 1 : 0,
    (p) => {
      unfold(leaves.current, count, p, place.below ? "down" : "up");
      if (!open && p < 0.004) setShown(false);
    },
    { k: 170 * rate ** 2, c: 22 * rate },
  );

  const show = () => {
    clearTimeout(leaving.current);
    setShown(true);
    setOpen(true);
  };
  const hide = () => {
    clearTimeout(leaving.current);
    setOpen(false);
    // Left before it had moved: there is nothing to fold away.
    if (fold.get() < 0.004) setShown(false);
  };
  React.useEffect(() => () => clearTimeout(leaving.current), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only the tooltip goes: a dialog underneath stays open.
      e.preventDefault();
      e.stopPropagation();
      // Dismissed, so it goes at once.
      setOpen(false);
      setShown(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  // A tag that is up is measured again when the page changes width.
  const [resized, setResized] = React.useState(0);
  React.useEffect(() => {
    if (!open) return;
    const again = () => setResized((n) => n + 1);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [open]);

  React.useLayoutEffect(() => {
    const el = layer.current;
    if (!open || !root.current || !el || !words.current) return;
    el.style.removeProperty("--fold-leaf");
    const leaf = Math.max(LEAF, words.current.offsetHeight);
    el.style.setProperty("--fold-leaf", `${leaf}px`);
    const anchor = root.current.getBoundingClientRect();
    const width = el.offsetWidth;
    const view = document.documentElement.clientWidth || window.innerWidth;
    // Stays on the screen, or inside a surface marked data-fold-boundary.
    const bounds = root.current.closest("[data-fold-boundary]")?.getBoundingClientRect();
    const left = anchor.left + anchor.width / 2 - width / 2;
    const min = Math.max(0, bounds?.left ?? 0) + EDGE;
    const max = Math.min(view, bounds?.right ?? view) - EDGE;
    const dx = Math.max(min - left, Math.min(0, max - width - left));
    setPlace({ dx, below: anchor.top < leaf * count + EDGE });
    if (reduced) el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180 / readCssSpeed(el) });
  }, [open, content, count, reduced, resized]);

  const own = children.props;
  const child = React.cloneElement(children, {
    "aria-describedby": [own["aria-describedby"], id].filter(Boolean).join(" "),
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      own.onFocus?.(e);
      show();
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      own.onBlur?.(e);
      hide();
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      own.onClick?.(e);
      // Touch has no hover, and some phones do not focus a tapped button.
      if ((e.nativeEvent as PointerEvent).pointerType === "touch") show();
    },
  });

  return (
    <span
      ref={root}
      data-fold-component="tooltip"
      data-state={open ? "open" : "closed"}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse" || !root.current) return;
        // The tag leans a little toward the pointer.
        const r = root.current.getBoundingClientRect();
        const lean = Math.max(-1, Math.min(1, ((e.clientX - r.left) / (r.width || 1)) * 2 - 1)) * 16;
        layer.current?.style.setProperty("--lean", `${lean}deg`);
      }}
      className={cn("relative inline-flex", className)}
      style={foldVars(grain, speed)}
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse" || root.current?.contains(document.activeElement)) return;
        // A short grace, so the pointer can cross onto the tooltip.
        leaving.current = setTimeout(hide, 120);
      }}
    >
      {child}
      <span
        ref={layer}
        id={id}
        role="tooltip"
        hidden={!shown}
        data-below={place.below}
        className="fold-tip"
        style={{ transform: `translateX(calc(-50% + ${place.dx}px))` }}
      >
        <Leaves
          as="span"
          at={leaves}
          dir={place.below ? "down" : "up"}
          items={[
            <span key="words" ref={words} className="fold-tip-words">
              {content}
            </span>,
            ...(art
              ? [
                  <span key="art" aria-hidden="true" className="fold-tip-art">
                    {art}
                  </span>,
                ]
              : []),
          ]}
        />
      </span>
    </span>
  );
}
