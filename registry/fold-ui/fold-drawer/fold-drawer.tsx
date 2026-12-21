"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  FADE_MS,
  angleForLength,
  createSpring,
  paper,
  useReducedMotion,
  settle,
  shade,
  type SpringConfig,
  type SpringValue,
} from "@/registry/fold-ui/lib/fold-ui/paper";

export interface FoldDrawerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Controlled open state. */
  open?: boolean;
  /** Open state on first render when `open` is not passed. */
  defaultOpen?: boolean;
  /** Called when the panel comes to rest fully open (true) or shut (false). */
  onOpenChange?: (open: boolean) => void;
  /**
   * - `vertical` (default): the panel hangs from a horizontal crease.
   * - `horizontal`: the panel swings from a vertical crease.
   */
  orientation?: "vertical" | "horizontal";
  /**
   * Largest angle the panel may turn, in degrees. The angle is solved each
   * frame so the panel's projected size equals the space it occupies; below
   * 90 the rest is clipped. Sign is ignored: the panel turns away from you.
   */
  angle?: number;
  /** Perspective distance in pixels. Smaller is more dramatic. */
  perspective?: number;
  /** Spring for opening and closing. Retargets mid-flight from live velocity. */
  spring?: Partial<SpringConfig>;
  /** @deprecated Springs have no duration; sets `spring.response` in ms. */
  duration?: number;
  /** Crease edge. Defaults to `"top"` (vertical) or `"left"` (horizontal). */
  origin?: "top" | "bottom" | "left" | "right";
  /** Darkness (0-1) of the panel when it is turned edge-on. */
  creaseOpacity?: number;
  /** "r g b" triplet for the shading. Defaults to `--fold-crease`. */
  creaseColor?: string;
  /** Class applied to the hinged panel. */
  flapClassName?: string;
  /** Class applied to the content wrapper inside the panel. */
  contentClassName?: string;
  children?: React.ReactNode;
}

const ROTATE = {
  top: (a: number) => `rotateX(${-a}deg)`,
  bottom: (a: number) => `rotateX(${a}deg)`,
  left: (a: number) => `rotateY(${a}deg)`,
  right: (a: number) => `rotateY(${-a}deg)`,
};
const HINGE = {
  top: "50% 0%",
  bottom: "50% 100%",
  left: "0% 50%",
  right: "100% 50%",
};
const AWAY = { top: "to bottom", bottom: "to top", left: "to right", right: "to left" };

/**
 * A panel that folds shut along one crease. The panel keeps its full size and
 * turns in 3D about the crease, so whatever paints it (background, border,
 * shadow) turns with it. Only the layout box shrinks, by exactly what the
 * fold hides, so content below moves with the paper edge: no gap, no
 * overlap. Nothing is ever scaled in 2D. Opening and closing run on a spring
 * and can be reversed at any moment; under reduced motion the panel
 * cross-fades instead.
 */
export const FoldDrawer = React.forwardRef<HTMLDivElement, FoldDrawerProps>(
  function FoldDrawer(
    {
      open,
      defaultOpen = false,
      onOpenChange,
      orientation = "vertical",
      angle = 90,
      perspective = 900,
      spring,
      duration,
      origin,
      creaseOpacity = 0.42,
      creaseColor = paper.crease,
      className,
      flapClassName,
      contentClassName,
      style,
      children,
      ...props
    },
    ref,
  ) {
    const isOpen = open ?? defaultOpen;
    const horizontal = orientation === "horizontal";
    const edge = origin ?? (horizontal ? "left" : "top");
    const limit = Math.min(90, Math.abs(angle));

    const root = React.useRef<HTMLDivElement | null>(null);
    const flap = React.useRef<HTMLDivElement>(null);
    const body = React.useRef<HTMLDivElement>(null);
    const crease = React.useRef<HTMLDivElement>(null);
    const size = React.useRef(0);
    const motion = React.useRef<SpringValue | null>(null);
    // Server and first paint use the initial state; the spring owns it after.
    const [initial] = React.useState(isOpen);
    const reducedMotion = useReducedMotion();
    const reducedRef = React.useRef(reducedMotion);
    reducedRef.current = reducedMotion;
    const rest = React.useRef(onOpenChange);
    rest.current = onOpenChange;

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        root.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const draw = React.useCallback(
      (p: number) => {
        const box = root.current;
        if (!box || !flap.current) return;
        const full = size.current;
        const reduced = reducedRef.current;
        const shown = Math.max(0, Math.min(1, p)) * full;
        const a = reduced ? 0 : Math.min(limit, angleForLength(full, shown, perspective));
        const open = p >= 1 - 1e-4;
        box.style[horizontal ? "width" : "height"] = open ? "" : `${reduced ? (p > 0 ? full : 0) : shown}px`;
        box.style.visibility = p <= 1e-4 ? "hidden" : "";
        // The turned face already fits the box, so nothing is clipped, and its
        // background and shadow turn with it. Clip only when the angle is
        // capped below 90 (the rest of the panel is meant to be hidden), or
        // an open horizontal panel wider than its box.
        box.style.overflow = (a >= limit && limit < 90) || (horizontal && a === 0) ? "hidden" : "visible";
        flap.current.style.transform = a ? ROTATE[edge](a) : "";
        box.dataset.foldAngle = a.toFixed(2);
        if (crease.current) crease.current.style.opacity = String(shade(a));
        if (body.current) body.current.style.opacity = reduced ? String(p) : "";
        if (p === 0 || p === 1) rest.current?.(p === 1);
      },
      [edge, horizontal, limit, perspective],
    );

    React.useLayoutEffect(() => {
      const content = body.current;
      if (!content) return;
      const measure = () => {
        size.current = horizontal ? content.offsetWidth : content.offsetHeight;
        draw(motion.current?.get() ?? (isOpen ? 1 : 0));
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(content);
      return () => observer.disconnect();
      // isOpen only seeds the first measure; later changes go through the spring.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draw, horizontal]);

    React.useEffect(() => {
      const value = (motion.current ??= createSpring(isOpen ? 1 : 0, draw));
      const config = {
        ...settle,
        ...(duration ? { response: duration / 1000 } : {}),
        ...spring,
      };
      if (reducedMotion) {
        // A short cross-fade in place of the fold.
        value.to(isOpen ? 1 : 0, { damping: 1, response: FADE_MS / 1000 });
      } else value.to(isOpen ? 1 : 0, config);
    }, [isOpen, draw, duration, spring, reducedMotion]);

    React.useEffect(() => () => motion.current?.stop(), []);

    return (
      <div
        ref={setRef}
        data-slot="fold-drawer"
        data-orientation={orientation}
        data-state={isOpen ? "open" : "closed"}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={cn("relative", className)}
        style={{
          perspective: `${perspective}px`,
          perspectiveOrigin: HINGE[edge],
          overflow: initial && !horizontal ? "visible" : "hidden",
          ...(initial ? {} : { [horizontal ? "width" : "height"]: 0, visibility: "hidden" }),
          ...style,
        }}
        {...props}
      >
        <div
          ref={flap}
          data-slot="fold-drawer-flap"
          className={cn(
            "relative will-change-transform [backface-visibility:hidden]",
            horizontal ? "h-full w-max" : "w-full",
            edge === "bottom" && "absolute inset-x-0 bottom-0",
            edge === "right" && "absolute inset-y-0 right-0",
            flapClassName,
          )}
          style={{ transformOrigin: HINGE[edge] }}
        >
          <div
            ref={body}
            data-slot="fold-drawer-content"
            className={cn("relative", horizontal ? "h-full w-max" : "min-w-0", contentClassName)}
          >
            {children}
          </div>
          {creaseOpacity > 0 && (
            <div
              ref={crease}
              aria-hidden="true"
              data-slot="fold-drawer-crease"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: initial ? 0 : 1,
                background: `linear-gradient(${AWAY[edge]}, rgb(${creaseColor} / ${creaseOpacity}), rgb(${creaseColor} / ${(creaseOpacity * 0.7).toFixed(3)}))`,
              }}
            />
          )}
        </div>
      </div>
    );
  },
);
