"use client";

import * as React from "react";
import {
  FADE_MS,
  clamp01,
  createSpring,
  flick,
  prefersReducedMotion,
  project,
  rubberband,
  settle,
  subscribeReducedMotion,
  unband,
  type SpringConfig,
  type SpringValue,
} from "./paper";
import { scrolled, watchScroll } from "./origami/scroll";

export type FoldAxis = "x" | "y";

export type FoldDragOptions = {
  axis?: FoldAxis;
  /** Drag distance in CSS pixels equal to a full 0 -> 1 fold. */
  span?: number | (() => number);
  /** Invert pointer direction (e.g. drag left or up to increase progress). */
  inverted?: boolean;
  /** Threshold velocity (progress/sec) that counts as a momentum flick. */
  flickVelocity?: number;
  /** Called when a drag releases and chooses its resting binary target (0 or 1). */
  onCommit?: (target: number) => void;
  /** Called on a short tap without dragging. */
  onTap?: () => void;
  /** Disable dragging dynamically. */
  disabled?: boolean;
};

export type FoldMotionOptions = {
  /** Initial progress (defaults to 0). */
  initial?: number;
  /** Allowed progress bounds `[min, max]` for `to()`. Defaults to `[0, 1]`. */
  range?: readonly [number, number];
  /** Spring feel for state-driven transitions. */
  spring?: Partial<SpringConfig>;
  /** Speed multiplier (0.25 to 4). Higher is faster; falls back to CSS `--fold-speed`. */
  speed?: number;
  /** Optional element used to read CSS `--fold-speed` when `speed` prop is unset. */
  elementRef?: React.RefObject<Element | null>;
  /** Called every animation frame with live progress (may rubber-band outside [0, 1]). */
  onFrame: (progress: number, reduced: boolean) => void;
  /**
   * Called when the spring settles at 0 or 1, or once when it reaches its
   * `to()` target for callers that pass `range` (never from `seek()`).
   */
  onSettle?: (progress: number) => void;
};

export type FoldMotionHandle = {
  get(): number;
  to(target: number, override?: Partial<SpringConfig> & { velocity?: number }): void;
  seek(value: number): void;
  stop(): void;
  bindDrag(element: HTMLElement, options?: FoldDragOptions): () => void;
  bindScroll(element: HTMLElement, trackSelector?: string): () => void;
};

const FLICK_THRESHOLD = 0.75;
const HYSTERESIS_PX = 6;
const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

/** Assign a node to a callback or object React ref. */
export function assignRef<T>(ref: React.Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref && typeof ref === "object") {
    (ref as React.MutableRefObject<T | null>).current = node;
  }
}

/** Toggle `inert` and `aria-hidden` together on a DOM element. */
export function setElementInert(el: HTMLElement | null, inert: boolean): void {
  if (!el) return;
  if (inert) {
    el.setAttribute("inert", "");
    el.setAttribute("aria-hidden", "true");
  } else {
    el.removeAttribute("inert");
    el.removeAttribute("aria-hidden");
  }
}

export type FoldTriggerOptions = {
  trigger: React.ReactNode;
  triggerRef: React.MutableRefObject<HTMLElement | null>;
  slot: string;
  className: string;
  expanded: boolean;
  controlsId: string;
  onToggle: () => void;
  dataAttributes?: Record<string, string>;
};

/**
 * Render an optional keyboard trigger control for a folding container,
 * wiring `aria-expanded`, `aria-controls`, ref capture, and click toggling.
 * Rejects `React.Fragment` because fragments cannot accept refs or ARIA props.
 */
export function renderFoldTrigger({
  trigger,
  triggerRef,
  slot,
  className,
  expanded,
  controlsId,
  onToggle,
  dataAttributes,
}: FoldTriggerOptions): React.ReactNode {
  if (trigger === undefined || trigger === null) return null;
  if (React.isValidElement(trigger) && trigger.type === React.Fragment) {
    throw new Error(
      "Fold trigger cannot be a React.Fragment. Pass a button element, component, or label node instead.",
    );
  }
  if (
    React.isValidElement<Record<string, unknown>>(trigger) &&
    (trigger.type === "button" || typeof trigger.type !== "string")
  ) {
    const childProps = trigger.props;
    const childRef = childProps.ref as React.Ref<HTMLElement> | undefined;
    const childOnClick = childProps.onClick as
      | ((e: React.MouseEvent<HTMLElement>) => void)
      | undefined;
    return React.cloneElement(trigger, {
      ...childProps,
      ...dataAttributes,
      ref: (node: HTMLElement | null) => {
        triggerRef.current = node;
        assignRef(childRef, node);
      },
      "data-slot": slot,
      "aria-expanded": expanded,
      "aria-controls": controlsId,
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(event);
        if (!event.defaultPrevented) onToggle();
      },
    });
  }
  return React.createElement(
    "button",
    {
      ref: (node: HTMLElement | null) => {
        triggerRef.current = node;
      },
      type: "button",
      "data-slot": slot,
      ...dataAttributes,
      "aria-expanded": expanded,
      "aria-controls": controlsId,
      className,
      onClick: onToggle,
    },
    trigger,
  );
}

/** Clamp a fold speed multiplier to a safe range `[0.25, 4]`. */
export function clampSpeed(speed?: number): number {
  if (typeof speed !== "number" || !Number.isFinite(speed)) return 1;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
}

/** Scale a spring config's response time by a speed multiplier (higher = faster). */
export function scaleSpring(config: SpringConfig, speed?: number): SpringConfig {
  const s = clampSpeed(speed);
  return {
    damping: config.damping,
    response: config.response / s,
  };
}

/** Read `--fold-speed` from computed CSS on `element` (or `:root`), defaulting to `1`. */
export function readCssSpeed(element?: Element | null): number {
  const target = element ?? globalThis.document?.documentElement;
  if (!target || typeof globalThis.getComputedStyle !== "function") return 1;
  const raw = globalThis.getComputedStyle(target).getPropertyValue("--fold-speed").trim();
  if (!raw) return 1;
  const parsed = Number.parseFloat(raw);
  return clampSpeed(parsed);
}

/** Determine whether a pointer movement locks onto the fold axis, scrolls, or stays undecided. */
export function resolveDragLock(
  dx: number,
  dy: number,
  axis: FoldAxis,
  hysteresisPx = HYSTERESIS_PX,
): "drag" | "scroll" | null {
  if (Math.hypot(dx, dy) < hysteresisPx) return null;
  const primary = axis === "x" ? dx : dy;
  const cross = axis === "x" ? dy : dx;
  return Math.abs(cross) > Math.abs(primary) * 1.15 ? "scroll" : "drag";
}

/** Convert pointer travel along the primary axis into live fold progress. */
export function computeDragProgress(
  base: number,
  deltaPx: number,
  spanPx: number,
  inverted: boolean,
  reduced: boolean,
): number {
  const safeSpan = Math.max(1, spanPx);
  const dir = inverted ? -1 : 1;
  const raw = base + (deltaPx * dir) / safeSpan;
  return reduced ? clamp01(raw) : rubberband(raw);
}

/** Compute pointer velocity in progress/sec from recent `[timeMs, progress]` samples. */
export function computeDragVelocity(
  samples: ReadonlyArray<readonly [number, number]>,
  endTime: number,
  staleMs = 65,
): number {
  if (samples.length < 2) return 0;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return 0;
  const [t0, p0] = first;
  const [t1, p1] = last;
  if (endTime - t1 > staleMs || t1 - t0 < 1) return 0;
  return ((p1 - p0) / (t1 - t0)) * 1000;
}

/** Project resting target (`0` or `1`) and whether release velocity qualifies as a flick. */
export function decideDragCommit(
  current: number,
  velocity: number,
  flickThreshold = FLICK_THRESHOLD,
): { target: 0 | 1; isFlick: boolean } {
  const projected = current + project(velocity, 0.996);
  return {
    target: projected >= 0.5 ? 1 : 0,
    isFlick: Math.abs(velocity) > flickThreshold,
  };
}

export type ScrollLockDocument = {
  body?: { style: { overflow: string; paddingRight: string } } | null;
  documentElement: {
    clientWidth: number;
    style: { overflow: string; paddingRight: string };
  };
};

export type ScrollLockController = {
  acquire(doc?: ScrollLockDocument | null): () => void;
  count(): number;
};

/**
 * Reference-counted page scroll lock. Locks `documentElement` rather than
 * `body` so `position: sticky` ancestors stay pinned when `html` sets
 * `overflow-x: clip`. Multiple overlays may lock scroll simultaneously; the
 * original inline `overflow` and `paddingRight` are restored only once the
 * last active lock releases.
 */
export function createScrollLock(
  getViewportWidth: () => number = () =>
    typeof window !== "undefined" ? window.innerWidth : 0,
): ScrollLockController {
  let active = 0;
  let savedOverflow = "";
  let savedPaddingRight = "";

  return {
    acquire(doc = typeof document !== "undefined" ? document : null) {
      const root = doc?.documentElement;
      if (!root?.style) {
        return () => {};
      }
      if (active === 0) {
        savedOverflow = root.style.overflow;
        savedPaddingRight = root.style.paddingRight;
        const scrollbar = Math.max(0, getViewportWidth() - root.clientWidth);
        root.style.overflow = "hidden";
        if (scrollbar > 0) {
          root.style.paddingRight = `${scrollbar}px`;
        }
      }
      active += 1;

      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (active <= 0) return;
        active -= 1;
        if (active === 0) {
          root.style.overflow = savedOverflow;
          root.style.paddingRight = savedPaddingRight;
        }
      };
    },
    count: () => active,
  };
}

export type OverlayStack = {
  push(id: string): void;
  remove(id: string): void;
  isTop(id: string): boolean;
  size(): number;
  /** Position in the stack (0 = opened first), or -1 when not on it. */
  indexOf(id: string): number;
  subscribe(listener: () => void): () => void;
};

/** LIFO stack tracking open modal overlays so Escape only closes the topmost layer. */
export function createOverlayStack(): OverlayStack {
  const stack: string[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  return {
    push(id: string) {
      const existing = stack.indexOf(id);
      if (existing >= 0) stack.splice(existing, 1);
      stack.push(id);
      notify();
    },
    remove(id: string) {
      const idx = stack.indexOf(id);
      if (idx >= 0) stack.splice(idx, 1);
      notify();
    },
    indexOf: (id: string) => stack.indexOf(id),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isTop(id: string) {
      return stack.length > 0 && stack[stack.length - 1] === id;
    },
    size: () => stack.length,
  };
}

const documentScrollLock = createScrollLock();
const globalOverlayStack = createOverlayStack();

/** Lock page scrolling while `locked` is true; cleanly restores on close or unmount. */
export function useBodyScrollLock(locked: boolean): void {
  React.useEffect(() => {
    if (!locked) return;
    return documentScrollLock.acquire();
  }, [locked]);
}

/**
 * The one Escape rule for layered UI: the layer that acts on an Escape claims it
 * with preventDefault, and every other listener leaves a claimed Escape alone.
 * The overlay stack is not enough, because a browser lets React take the closed
 * layer off the stack before the next listener runs.
 *
 * Call it last in a condition, once the layer knows it will act.
 */
export function claimEscape(event: { key: string; defaultPrevented: boolean; preventDefault(): void }): boolean {
  if (event.key !== "Escape" || event.defaultPrevented) return false;
  event.preventDefault();
  return true;
}

/** Register an overlay ID in the LIFO modal stack and return an `isTop()` check. */
export function useOverlayTop(id: string, active: boolean): () => boolean {
  React.useEffect(() => {
    if (!active) return;
    globalOverlayStack.push(id);
    return () => {
      globalOverlayStack.remove(id);
    };
  }, [id, active]);

  return React.useCallback(() => globalOverlayStack.isTop(id), [id]);
}

/** Stack position of an open overlay (0 = opened first, -1 = not open); re-renders as the stack changes. */
export function useOverlayDepth(id: string): number {
  return React.useSyncExternalStore(
    globalOverlayStack.subscribe,
    () => globalOverlayStack.indexOf(id),
    () => -1,
  );
}

/**
 * z-index for a floating layer (popover, list, menu) that is portaled to the
 * body. It tied with the modal overlays at 60 and could paint beneath the one it
 * was opened from, so it takes its stack position, and keeps it while closing.
 */
export function useLayerStyle(id: string, open: boolean, lift = 0): { zIndex: number } | undefined {
  const depth = useOverlayDepth(id);
  const [latched, setLatched] = React.useState(0);
  if (open && depth >= 0 && depth !== latched) setLatched(depth);
  return latched > 0 ? { zIndex: 60 + latched + lift } : undefined;
}

/**
 * Resolve an overlay's stacking layer index so a closing nested dialog keeps
 * its z-index above its parent until its closing fold finishes.
 */
export function resolveDialogLayerDepth({
  open,
  liveDepth,
  latchedDepth,
}: {
  open: boolean;
  liveDepth: number;
  latchedDepth: number;
}): number {
  if (open && liveDepth >= 0) return liveDepth;
  return Math.max(0, latchedDepth);
}

export type RectLike = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Compute the offset from the viewport center to a trigger rectangle's center
 * so a trigger-originated dialog can emerge continuously from its trigger.
 */
export function computeDialogOriginOffset(
  originRect: RectLike | null | undefined,
  viewport: { width: number; height: number },
): { dx: number; dy: number } {
  if (!originRect) return { dx: 0, dy: 0 };
  const originCx = originRect.left + originRect.width / 2;
  const originCy = originRect.top + originRect.height / 2;
  return {
    dx: originCx - viewport.width / 2,
    dy: originCy - viewport.height / 2,
  };
}

/** Subscribe cleanly to `prefers-reduced-motion: reduce`. */
export function useReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );
}

/**
 * The FoldDriver primitive: one interruptible spring-and-gesture controller
 * shared by every folding component. Drives DOM refs at 60fps without React
 * re-renders per frame; supports state targets, 1:1 pointer dragging with
 * momentum projection, and scroll progress.
 */
export function useFoldMotion({
  initial = 0,
  range,
  spring,
  speed,
  elementRef,
  onFrame,
  onSettle,
}: FoldMotionOptions): FoldMotionHandle {
  const onFrameRef = React.useRef(onFrame);
  const onSettleRef = React.useRef(onSettle);
  const springConfigRef = React.useRef<SpringConfig>({ ...settle, ...spring });
  const speedRef = React.useRef<number | undefined>(speed);
  const elementRefRef = React.useRef<React.RefObject<Element | null> | undefined>(elementRef);
  const hasRangeRef = React.useRef<boolean>(range !== undefined);
  const rangeRef = React.useRef<readonly [number, number]>(range ?? [0, 1]);
  const targetRef = React.useRef<number | null>(null);
  const animatingRef = React.useRef<boolean>(false);
  // Where the fold belongs when no finger is on it: what `to()` or `seek()` last asked for,
  // or where `stop()` halted a `to()` animation.
  const restRef = React.useRef<number>(initial);
  const springRef = React.useRef<SpringValue | null>(null);

  React.useLayoutEffect(() => {
    onFrameRef.current = onFrame;
    onSettleRef.current = onSettle;
    springConfigRef.current = { ...settle, ...spring };
    speedRef.current = speed;
    elementRefRef.current = elementRef;
    hasRangeRef.current = range !== undefined;
    rangeRef.current = range ?? [0, 1];
    // Until the spring exists the fold shows `initial`, so that is where it rests.
    if (!springRef.current) restRef.current = initial;
  });

  const resolveSpeed = React.useCallback(() => {
    if (speedRef.current !== undefined) return clampSpeed(speedRef.current);
    return readCssSpeed(elementRefRef.current?.current);
  }, []);

  const ensureSpring = React.useCallback(() => {
    if (!springRef.current) {
      springRef.current = createSpring(
        initial,
        (val) => {
          const reduced = prefersReducedMotion();
          onFrameRef.current(val, reduced);
          if (hasRangeRef.current) {
            if (animatingRef.current && val === targetRef.current) {
              animatingRef.current = false;
              onSettleRef.current?.(val);
            }
          } else if (val === 0 || val === 1) {
            onSettleRef.current?.(val);
          }
        },
        scaleSpring(springConfigRef.current, resolveSpeed()),
      );
    }
    return springRef.current;
  }, [initial, resolveSpeed]);

  // Set in the layout phase: callers may unbind from layout or ref cleanups, which run before effect cleanups.
  const unmountedRef = React.useRef(false);
  React.useLayoutEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  React.useEffect(() => {
    return () => {
      animatingRef.current = false;
      springRef.current?.stop();
    };
  }, []);

  const to = React.useCallback(
    (target: number, override?: Partial<SpringConfig> & { velocity?: number }) => {
      const clamped = hasRangeRef.current
        ? Math.min(rangeRef.current[1], Math.max(rangeRef.current[0], target))
        : clamp01(target);
      targetRef.current = clamped;
      restRef.current = clamped;
      animatingRef.current = true;
      const s = ensureSpring();
      if (prefersReducedMotion()) {
        s.to(clamped, { damping: 1, response: FADE_MS / 1000, velocity: 0 });
        return;
      }
      const scaled = scaleSpring(
        {
          damping: override?.damping ?? springConfigRef.current.damping,
          response: override?.response ?? springConfigRef.current.response,
        },
        resolveSpeed(),
      );
      s.to(clamped, { ...scaled, velocity: override?.velocity });
    },
    [ensureSpring, resolveSpeed],
  );

  // A drag moves the fold without changing where it belongs; `seek()` changes both.
  const follow = React.useCallback(
    (value: number) => {
      animatingRef.current = false;
      targetRef.current = null;
      const s = ensureSpring();
      s.set(value);
    },
    [ensureSpring],
  );

  const seek = React.useCallback(
    (value: number) => {
      restRef.current = value;
      follow(value);
    },
    [follow],
  );

  const get = React.useCallback(() => {
    return springRef.current ? springRef.current.get() : initial;
  }, [initial]);

  const stop = React.useCallback(() => {
    const wasAnimating = animatingRef.current;
    animatingRef.current = false;
    targetRef.current = null;
    springRef.current?.stop();
    // A held fold is wherever the finger is, which is not where it belongs.
    if (wasAnimating) restRef.current = springRef.current?.get() ?? restRef.current;
  }, []);

  const bindDrag = React.useCallback(
    (el: HTMLElement, options: FoldDragOptions = {}) => {
      const axis = options.axis ?? "x";
      const inverted = options.inverted ?? false;
      const flickV = options.flickVelocity ?? FLICK_THRESHOLD;

      let active:
        | {
            id: number;
            startX: number;
            startY: number;
            startTime: number;
            base: number;
            locked: "drag" | "scroll" | null;
            samples: [number, number][];
          }
        | undefined;

      const getSpan = () => {
        if (typeof options.span === "function") return Math.max(40, options.span());
        if (typeof options.span === "number") return Math.max(40, options.span);
        const dim = axis === "x" ? el.clientWidth : el.clientHeight;
        return Math.max(80, dim * 0.72);
      };

      const isInteractiveChild = (target: EventTarget | null) => {
        if (!(target instanceof Element)) return false;
        if (target.closest("[data-fold-drag-handle]")) return false;
        const interactive = target.closest(
          "a, button, input, select, textarea, [data-no-fold-drag]",
        );
        return Boolean(interactive && interactive !== el);
      };

      const onPointerDown = (e: PointerEvent) => {
        if (options.disabled) return;
        if (active || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (isInteractiveChild(e.target)) return;

        const s = ensureSpring();
        const current = s.get();
        active = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startTime: e.timeStamp,
          base: unband(current),
          locked: null,
          samples: [[e.timeStamp, current]],
        };
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!active || e.pointerId !== active.id) return;
        const dx = e.clientX - active.startX;
        const dy = e.clientY - active.startY;

        if (!active.locked) {
          const nextLock = resolveDragLock(dx, dy, axis, HYSTERESIS_PX);
          if (!nextLock) return;
          active.locked = nextLock;
          if (nextLock !== "drag") return;
          ensureSpring().stop();
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // Pointer may have left capture eligibility in synthetic tests.
          }
        }

        if (active.locked !== "drag") return;
        const primary = axis === "x" ? dx : dy;
        const shown = computeDragProgress(
          active.base,
          primary,
          getSpan(),
          inverted,
          prefersReducedMotion(),
        );
        active.samples.push([e.timeStamp, shown]);
        while (active.samples.length > 2 && active.samples[0] && e.timeStamp - active.samples[0][0] > 100) {
          active.samples.shift();
        }
        follow(shown);
      };

      const finish = (e: PointerEvent, cancelled: boolean) => {
        if (!active || e.pointerId !== active.id) return;
        const gesture = active;
        active = undefined;

        if (gesture.locked === "scroll") return;

        if (!gesture.locked) {
          if (!cancelled && e.timeStamp - gesture.startTime < 300) {
            options.onTap?.();
          }
          return;
        }

        // The browser took the pointer away, so the person never chose a side.
        if (cancelled) {
          to(restRef.current);
          return;
        }

        const velocity = computeDragVelocity(gesture.samples, e.timeStamp);
        const { target, isFlick } = decideDragCommit(get(), velocity, flickV);

        options.onCommit?.(target);
        to(target, {
          velocity,
          ...(isFlick ? flick : springConfigRef.current),
        });
      };

      const onPointerUp = (e: PointerEvent) => finish(e, false);
      const onPointerCancel = (e: PointerEvent) => finish(e, true);

      el.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);

      return () => {
        // Unbound while held: no release is coming, so settle here (never after unmount).
        if (active?.locked === "drag" && !unmountedRef.current) to(restRef.current);
        active = undefined;
        el.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
      };
    },
    [ensureSpring, follow, get, to],
  );

  const bindScroll = React.useCallback(
    (el: HTMLElement, trackSelector?: string) => {
      const update = () => {
        const raw = scrolled(el, trackSelector);
        const value = prefersReducedMotion() ? Math.round(raw) : raw;
        if (Math.abs(value - get()) > 1e-4) {
          seek(value);
        }
      };
      update();
      return watchScroll(el, update);
    },
    [get, seek],
  );

  return React.useMemo(
    () => ({ get, to, seek, stop, bindDrag, bindScroll }),
    [get, to, seek, stop, bindDrag, bindScroll],
  );
}
