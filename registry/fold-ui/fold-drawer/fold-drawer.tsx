"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface FoldDrawerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Controlled open state. Omit to manage state via `defaultOpen`. */
  open?: boolean;
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called when open state changes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Axis along which the drawer collapses.
   * - `vertical` (default): collapses height (`grid-template-rows`) with `rotateX`.
   * - `horizontal`: collapses width (`grid-template-columns`) with `rotateY` (vertical crease).
   */
  orientation?: "vertical" | "horizontal";
  /** Fold angle in degrees when closed. Negative folds inward away from viewer. */
  angle?: number;
  /** CSS perspective depth in pixels. */
  perspective?: number;
  /** Transition duration in milliseconds. */
  duration?: number;
  /** Hinge edge from which the panel folds. Defaults to `"top"` (vertical) or `"left"` (horizontal). */
  origin?: "top" | "bottom" | "left" | "right";
  /** Peak opacity (0-1) of the crease shadow when folded. */
  creaseOpacity?: number;
  /** CSS color for the crease shadow gradient. Defaults to `rgb(0 0 0)`. */
  creaseColor?: string;
  /** Class applied to the inner hinged flap surface. */
  flapClassName?: string;
  /** Class applied to the content wrapper inside the flap. */
  contentClassName?: string;
  children?: React.ReactNode;
}

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_DRAWER = "cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Toggleable 3D hinged drawer/accordion.
 * Uses CSS `grid-template-rows` (vertical) or `grid-template-columns` (horizontal)
 * for auto-size collapse paired with a 3D `rotateX`/`rotateY` hinge and dynamic crease shading.
 */
export const FoldDrawer = React.forwardRef<HTMLDivElement, FoldDrawerProps>(
  function FoldDrawer(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      orientation = "vertical",
      angle,
      perspective = 1200,
      duration = 340,
      origin,
      creaseOpacity = 0.28,
      creaseColor = "0 0 0",
      className,
      flapClassName,
      contentClassName,
      style,
      children,
      ...props
    },
    ref
  ) {
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isControlled = controlledOpen !== undefined;
    const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

    React.useEffect(() => {
      if (!isControlled) {
        onOpenChange?.(uncontrolledOpen);
      }
    }, [isControlled, onOpenChange, uncontrolledOpen]);

    const isHorizontal = orientation === "horizontal";
    const resolvedOrigin = origin ?? (isHorizontal ? "left" : "top");
    const resolvedAngle = angle ?? (isHorizontal ? 86 : -86);
    const easing = isOpen ? EASE_OUT : EASE_DRAWER;

    const gradientDir = isHorizontal
      ? resolvedOrigin === "right"
        ? "to left"
        : "to right"
      : resolvedOrigin === "bottom"
        ? "to top"
        : "to bottom";

    const transformOrigin = isHorizontal
      ? resolvedOrigin === "right"
        ? "right center"
        : "left center"
      : resolvedOrigin === "bottom"
        ? "bottom center"
        : "top center";

    const transformValue = isHorizontal
      ? isOpen
        ? "rotateY(0deg)"
        : `rotateY(${resolvedAngle}deg)`
      : isOpen
        ? "rotateX(0deg)"
        : `rotateX(${resolvedAngle}deg)`;

    return (
      <div
        ref={ref}
        data-slot="fold-drawer"
        data-orientation={orientation}
        data-state={isOpen ? "open" : "closed"}
        aria-hidden={!isOpen}
        className={cn(
          "grid overflow-hidden",
          isHorizontal ? "grid-rows-[minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]",
          isOpen ? "pointer-events-auto" : "pointer-events-none",
          className
        )}
        style={{
          ...(isHorizontal
            ? {
                gridTemplateColumns: isOpen ? "1fr" : "0fr",
                transitionProperty: "grid-template-columns, visibility",
              }
            : {
                gridTemplateRows: isOpen ? "1fr" : "0fr",
                transitionProperty: "grid-template-rows, visibility",
              }),
          visibility: isOpen ? "visible" : "hidden",
          transitionDuration: `${duration}ms, 0ms`,
          transitionTimingFunction: `${easing}, linear`,
          transitionDelay: isOpen ? "0ms, 0ms" : `0ms, ${duration}ms`,
          ...style,
        }}
        {...props}
      >
        <div
          className={cn(
            "min-h-0 min-w-0",
            isHorizontal ? "h-full" : "w-full",
            !isHorizontal && resolvedOrigin === "bottom" && "flex flex-col justify-end",
            isHorizontal && resolvedOrigin === "right" && "flex justify-end"
          )}
          style={{ perspective: `${perspective}px` }}
        >
          <div
            data-slot="fold-drawer-flap"
            className={cn(
              "relative [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform motion-reduce:!transform-none",
              isHorizontal ? "h-full" : "min-w-0 w-full",
              flapClassName
            )}
            style={{
              transformOrigin,
              transform: transformValue,
              transition: `transform ${duration}ms ${easing}`,
            }}
          >
            <div
              data-slot="fold-drawer-content"
              className={cn(
                "relative",
                isHorizontal ? "h-full" : "min-w-0",
                contentClassName
              )}
            >
              {children}
            </div>

            {creaseOpacity > 0 && (
              <div
                aria-hidden="true"
                data-slot="fold-drawer-crease"
                className="pointer-events-none absolute inset-0 z-10 motion-reduce:hidden"
                style={{
                  background: `linear-gradient(${gradientDir}, rgb(${creaseColor} / ${creaseOpacity}) 0%, rgb(${creaseColor} / ${(creaseOpacity * 0.3).toFixed(3)}) 55%, transparent 100%)`,
                  opacity: isOpen ? 0 : 1,
                  transition: `opacity ${duration}ms ${easing}`,
                }}
              />
            )}
          </div>
        </div>
      </div>
    );
  }
);
