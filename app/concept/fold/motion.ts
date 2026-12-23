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
} from "@/registry/fold-ui/lib/fold-ui/paper";
import { scrolled, watchScroll } from "@/registry/fold-ui/lib/fold-ui/origami/scroll";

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
  /** Initial progress in [0, 1]. */
  initial?: number;
  /** Spring feel for state-driven transitions. */
  spring?: Partial<SpringConfig>;
  /** Called every animation frame with live progress (may rubber-band outside [0, 1]). */
  onFrame: (progress: number, reduced: boolean) => void;
  /** Called when the spring settles at 0 or 1. */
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
  spring,
  onFrame,
  onSettle,
}: FoldMotionOptions): FoldMotionHandle {
  const onFrameRef = React.useRef(onFrame);
  const onSettleRef = React.useRef(onSettle);
  const springConfigRef = React.useRef<SpringConfig>({ ...settle, ...spring });

  React.useLayoutEffect(() => {
    onFrameRef.current = onFrame;
    onSettleRef.current = onSettle;
    springConfigRef.current = { ...settle, ...spring };
  });

  const springRef = React.useRef<SpringValue | null>(null);
  const lastTargetRef = React.useRef(initial);

  const ensureSpring = React.useCallback(() => {
    if (!springRef.current) {
      springRef.current = createSpring(
        initial,
        (val) => {
          const reduced = prefersReducedMotion();
          onFrameRef.current(val, reduced);
          if (val === 0 || val === 1) {
            onSettleRef.current?.(val);
          }
        },
        springConfigRef.current,
      );
    }
    return springRef.current;
  }, [initial]);

  React.useEffect(() => {
    return () => {
      springRef.current?.stop();
    };
  }, []);

  const to = React.useCallback(
    (target: number, override?: Partial<SpringConfig> & { velocity?: number }) => {
      const clamped = clamp01(target);
      lastTargetRef.current = clamped;
      const s = ensureSpring();
      if (prefersReducedMotion()) {
        s.to(clamped, { damping: 1, response: FADE_MS / 1000, velocity: 0 });
        return;
      }
      s.to(clamped, { ...springConfigRef.current, ...override });
    },
    [ensureSpring],
  );

  const seek = React.useCallback(
    (value: number) => {
      const s = ensureSpring();
      s.set(value);
    },
    [ensureSpring],
  );

  const get = React.useCallback(() => {
    return springRef.current ? springRef.current.get() : initial;
  }, [initial]);

  const stop = React.useCallback(() => {
    springRef.current?.stop();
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
        const interactive = target.closest("a, button, input, select, textarea, [data-no-fold-drag]");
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
        const primary = axis === "x" ? dx : dy;
        const cross = axis === "x" ? dy : dx;

        if (!active.locked) {
          if (Math.hypot(dx, dy) < HYSTERESIS_PX) return;
          if (Math.abs(cross) > Math.abs(primary) * 1.15) {
            active.locked = "scroll";
            return;
          }
          active.locked = "drag";
          ensureSpring().stop();
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // Pointer may have left capture eligibility in synthetic tests.
          }
        }

        if (active.locked !== "drag") return;
        const dir = inverted ? -1 : 1;
        const raw = active.base + (primary * dir) / getSpan();
        const shown = prefersReducedMotion() ? clamp01(raw) : rubberband(raw);
        active.samples.push([e.timeStamp, shown]);
        while (active.samples.length > 2 && e.timeStamp - active.samples[0][0] > 100) {
          active.samples.shift();
        }
        seek(shown);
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

        const samples = gesture.samples;
        const [t0, p0] = samples[0] ?? [e.timeStamp, get()];
        const [t1, p1] = samples.at(-1) ?? [e.timeStamp, get()];
        const velocity =
          e.timeStamp - t1 > 65 || t1 - t0 < 1 ? 0 : ((p1 - p0) / (t1 - t0)) * 1000;

        const current = get();
        const projected = current + project(velocity, 0.996);
        const target = projected >= 0.5 ? 1 : 0;
        const isFlick = Math.abs(velocity) > flickV;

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
        el.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
      };
    },
    [ensureSpring, get, seek, to],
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
