"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldToastProps = {
  /** The message. */
  children: React.ReactNode;
  /** Whether it is showing, in controlled use. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Adds an undo button that runs this and closes the toast. */
  onUndo?: () => void;
  undoLabel?: string;
  /** Milliseconds before it leaves. The wait pauses on hover and focus. */
  duration?: number;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  /** Placed at the bottom of the screen by default. */
  className?: string;
};

/**
 * A short message in two panels that unfold from the bottom edge. Keep it
 * mounted and switch `open`, so screen readers hear the message arrive.
 */
export function FoldToast({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  onUndo,
  undoLabel = "Undo",
  duration = 5000,
  grain,
  speed,
  className,
}: FoldToastProps) {
  const reduced = useReducedMotion();
  const [internal, setInternal] = React.useState(defaultOpen);
  const [hover, setHover] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const shown = open ?? internal;
  const panel = React.useRef<HTMLDivElement>(null);
  const cameFrom = React.useRef<HTMLElement | null>(null);
  const left = React.useRef(duration);

  // A toast that closed under the pointer must not start the next one paused.
  if (!shown && (hover || focused)) {
    setHover(false);
    setFocused(false);
  }

  const onChange = React.useRef(onOpenChange);
  React.useLayoutEffect(() => {
    onChange.current = onOpenChange;
  });

  const close = React.useCallback(() => {
    if (panel.current?.contains(document.activeElement)) cameFrom.current?.focus();
    setInternal(false);
    onChange.current?.(false);
  }, []);

  React.useEffect(() => {
    left.current = duration;
  }, [shown, duration]);

  const paused = hover || focused;
  React.useEffect(() => {
    if (!shown || paused) return;
    const started = performance.now();
    const timer = setTimeout(close, left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (performance.now() - started));
    };
  }, [shown, paused, close]);

  const leaf = (angle: number, delay: number): React.CSSProperties => {
    if (reduced) return { opacity: shown ? 1 : 0, transition: "opacity 180ms" };
    const time = `calc(320ms / var(--fold-speed, 1))`;
    const wait = `calc(${shown ? delay : 0}ms / var(--fold-speed, 1))`;
    return {
      transform: `rotateX(${shown ? 0 : angle}deg)`,
      transformOrigin: "50% 100%",
      opacity: shown ? 1 : 0,
      transition: `transform ${time} cubic-bezier(.3,.1,.2,1) ${wait}, opacity ${time} linear ${wait}`,
    };
  };

  return (
    <div
      data-fold-component="toast"
      data-state={shown ? "open" : "closed"}
      className={cn("pointer-events-none fixed inset-x-0 bottom-4 z-50 mx-auto w-[min(19rem,100%_-_1.5rem)]", className)}
      style={foldVars(grain, speed)}
    >
      <div role="status" aria-live="polite" className="sr-only">
        {shown ? children : null}
      </div>
      <div
        ref={panel}
        data-fold-toast=""
        inert={!shown}
        aria-hidden={shown ? undefined : true}
        className={cn("grid", shown && "pointer-events-auto")}
        style={{
          perspective: 700,
          visibility: shown ? "visible" : "hidden",
          transition: shown ? undefined : `visibility 0s linear calc(${reduced ? 180 : 320}ms / var(--fold-speed, 1))`,
        }}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) cameFrom.current = e.relatedTarget as HTMLElement | null;
          setFocused(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          close();
        }}
      >
        <div
          aria-hidden="true"
          className="relative border border-[var(--fold-rule-strong)] bg-[var(--fold-ink)] px-4 py-3 text-sm leading-snug text-[var(--fold-surface)] [backface-visibility:hidden]"
          style={leaf(-90, 120)}
        >
          <Grain />
          <span className="relative block break-words">{children}</span>
        </div>
        {onUndo && (
          <div className="relative border border-t-0 border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] [backface-visibility:hidden]" style={leaf(-90, 0)}>
            <Grain />
            <button
              type="button"
              className="relative min-h-11 w-full px-4 text-left text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--fold-accent)]"
              onClick={() => {
                onUndo();
                close();
              }}
            >
              {undoLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
