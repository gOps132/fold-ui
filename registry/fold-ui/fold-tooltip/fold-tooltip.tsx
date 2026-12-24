"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { readCssSpeed, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldTooltipProps = {
  /** What the tooltip says. Keep it short; it cannot hold controls. */
  content: React.ReactNode;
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

/** A label that unfolds above its control on hover and focus. Escape puts it away. */
export function FoldTooltip({ content, children, grain, speed, className }: FoldTooltipProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  const [place, setPlace] = React.useState({ dx: 0, below: false });
  const root = React.useRef<HTMLSpanElement>(null);
  const layer = React.useRef<HTMLSpanElement>(null);
  const sheet = React.useRef<HTMLSpanElement>(null);
  const leaving = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = () => {
    clearTimeout(leaving.current);
    setOpen(true);
  };
  const hide = () => {
    clearTimeout(leaving.current);
    setOpen(false);
  };
  React.useEffect(() => () => clearTimeout(leaving.current), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only the tooltip goes: a dialog underneath stays open.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  React.useLayoutEffect(() => {
    if (!open || !root.current || !layer.current) return;
    const anchor = root.current.getBoundingClientRect();
    const width = layer.current.offsetWidth;
    const view = document.documentElement.clientWidth || window.innerWidth;
    const left = anchor.left + anchor.width / 2 - width / 2;
    const dx = Math.max(EDGE - left, Math.min(0, view - EDGE - width - left));
    const below = anchor.top < layer.current.offsetHeight + EDGE;
    setPlace({ dx, below });
    const from = below ? 70 : -70;
    sheet.current?.animate?.(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: `rotateX(${from}deg)`, opacity: 0.4 }, { transform: "rotateX(0deg)", opacity: 1 }],
      { duration: reduced ? 180 : 260 / readCssSpeed(sheet.current), easing: "cubic-bezier(.3,.1,.2,1)" },
    );
  }, [open, content, reduced]);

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
        hidden={!open}
        className={cn("absolute left-1/2 z-50 w-max", place.below ? "top-full pt-2" : "bottom-full pb-2")}
        style={{ transform: `translateX(calc(-50% + ${place.dx}px))`, maxWidth: `min(16rem, 100vw - ${EDGE * 2}px)`, perspective: 400 }}
      >
        <span
          ref={sheet}
          id={id}
          role="tooltip"
          className="relative block border border-[var(--fold-rule-strong)] bg-[var(--fold-ink)] px-3 py-1.5 text-sm leading-snug text-[var(--fold-surface)]"
          style={{ transformOrigin: place.below ? "50% 0%" : "50% 100%" }}
        >
          <Grain />
          <span className="relative">{content}</span>
        </span>
      </span>
    </span>
  );
}
