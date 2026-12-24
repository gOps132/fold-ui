"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

const ease = (t: number) => t * t * (3 - 2 * t);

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
 * A short message on a slip that folds down, with its undo turning out from the
 * end and one square for each second left. Keep it mounted and switch `open`,
 * so screen readers hear the message arrive.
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
  // One square for each second, up to ten.
  const marks = clamp(Math.round(duration / 1000), 1, 10);
  const [on, setOn] = React.useState(marks);
  const slip = React.useRef<HTMLDivElement>(null);
  const turn = React.useRef<HTMLDivElement>(null);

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

  // Opening starts the count again. Closing leaves the squares as they are while it folds away.
  const [was, setWas] = React.useState({ shown, duration });
  if (was.shown !== shown || was.duration !== duration) {
    setWas({ shown, duration });
    if (shown) setOn(marks);
  }
  React.useEffect(() => {
    left.current = duration;
  }, [shown, duration]);

  const paused = hover || focused;
  React.useEffect(() => {
    if (!shown || paused) return;
    const started = performance.now();
    const step = duration / marks;
    let timer: ReturnType<typeof setTimeout>;
    const next = (remaining: number) => {
      const count = Math.ceil(remaining / step);
      timer = setTimeout(() => {
        const now = left.current - (performance.now() - started);
        if (now <= 1) return close();
        setOn(Math.ceil(now / step));
        next(now);
      }, remaining - (count - 1) * step);
    };
    next(left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (performance.now() - started));
    };
  }, [shown, paused, close, duration, marks]);

  useSpring(
    shown ? 1 : 0,
    (p) => {
      const sheet = slip.current;
      if (!sheet) return;
      // Reduced motion: nothing turns, and the panel below does the fading.
      sheet.style.visibility = reduced || p >= 0.004 ? "visible" : "hidden";
      sheet.style.transform = reduced ? "" : `rotateX(${-(1 - ease(clamp(p / 0.6))) * 92}deg)`;
      if (turn.current) turn.current.style.transform = reduced ? "" : `rotateY(${-(1 - ease(clamp((p - 0.45) / 0.55))) * 179}deg)`;
    },
    { k: 120, c: 21 },
  );

  return (
    <div
      data-fold-component="toast"
      data-state={shown ? "open" : "closed"}
      className={cn("pointer-events-none fixed inset-x-0 bottom-4 z-50 mx-auto w-[min(24rem,100%_-_1.5rem)]", className)}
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
        className={cn("h-full", shown && "pointer-events-auto")}
        // The spring hides the slip once it has folded away. Without motion, this waits out the fade.
        style={
          reduced
            ? { opacity: shown ? 1 : 0, visibility: shown ? "visible" : "hidden", transition: shown ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms" }
            : { perspective: 900 }
        }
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
        <div ref={slip} data-fold-flap="" className="flex h-full min-h-18 origin-top text-base [transform-style:preserve-3d]">
          <div aria-hidden="true" className="relative grid min-w-0 flex-1 content-center gap-2 bg-[var(--fold-ink)] px-5 py-3 leading-snug text-[var(--fold-surface)] [backface-visibility:hidden]">
            <Grain />
            <span className="relative block break-words">{children}</span>
            <span data-fold-toast-time="" className="relative flex gap-[0.3rem]">
              {Array.from({ length: marks }, (_, i) => (
                <i
                  key={i}
                  data-on={i < on}
                  className={cn("size-2.5 bg-[var(--fold-back)]", reduced ? i >= on && "opacity-0" : cn("transition-transform duration-[240ms]", i >= on && "[transform:rotateX(90deg)]"))}
                />
              ))}
            </span>
          </div>
          {onUndo && (
            <div ref={turn} className="relative w-28 shrink-0 origin-left [transform-style:preserve-3d]">
              <button
                type="button"
                className="absolute inset-0 cursor-pointer bg-[var(--fold-accent)] text-lg font-medium text-[var(--fold-accent-ink)] [backface-visibility:hidden] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
                onClick={() => {
                  onUndo();
                  close();
                }}
              >
                {undoLabel}
              </button>
              {!reduced && <i aria-hidden="true" className="absolute inset-0 bg-[var(--fold-back)] [backface-visibility:hidden] [transform:rotateY(180deg)]" />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
