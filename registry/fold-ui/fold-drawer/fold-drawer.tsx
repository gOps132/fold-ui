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
  /** Fold angle in degrees when closed. Negative folds inward away from viewer. */
  angle?: number;
  /** CSS perspective depth in pixels. */
  perspective?: number;
  /** Transition duration in milliseconds. */
  duration?: number;
  /** Hinge edge from which the panel folds. */
  origin?: "top" | "bottom";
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
 * Uses CSS `grid-template-rows: 0fr -> 1fr` for auto-height collapse
 * paired with a 3D `rotateX` hinge and dynamic crease shading.
 */
export const FoldDrawer = React.forwardRef<HTMLDivElement, FoldDrawerProps>(
  function FoldDrawer(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      angle = -86,
      perspective = 1200,
      duration = 340,
      origin = "top",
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

    // Keep callback referenced if consumers pass controlled/uncontrolled toggles externally
    React.useEffect(() => {
      if (!isControlled) {
        onOpenChange?.(uncontrolledOpen);
      }
    }, [isControlled, onOpenChange, uncontrolledOpen]);

    const easing = isOpen ? EASE_OUT : EASE_DRAWER;
    const gradientDir = origin === "top" ? "to bottom" : "to top";

    return (
      <div
        ref={ref}
        data-slot="fold-drawer"
        data-state={isOpen ? "open" : "closed"}
        aria-hidden={!isOpen}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] overflow-hidden",
          isOpen ? "pointer-events-auto" : "pointer-events-none",
          className
        )}
        style={{
          perspective: `${perspective}px`,
          gridTemplateRows: isOpen ? "1fr" : "0fr",
          visibility: isOpen ? "visible" : "hidden",
          transitionProperty: "grid-template-rows, visibility",
          transitionDuration: `${duration}ms, 0ms`,
          transitionTimingFunction: `${easing}, linear`,
          transitionDelay: isOpen ? "0ms, 0ms" : `0ms, ${duration}ms`,
          ...style,
        }}
        {...props}
      >
        <div
          className={cn(
            "min-h-0 min-w-0 w-full",
            origin === "bottom" && "flex flex-col justify-end"
          )}
          style={{ perspective: `${perspective}px` }}
        >
          <div
            data-slot="fold-drawer-flap"
            className={cn(
              "relative min-w-0 w-full [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform motion-reduce:!transform-none",
              flapClassName
            )}
            style={{
              transformOrigin: origin === "top" ? "top center" : "bottom center",
              transform: isOpen ? "rotateX(0deg)" : `rotateX(${angle}deg)`,
              transition: `transform ${duration}ms ${easing}`,
            }}
          >
            <div
              data-slot="fold-drawer-content"
              className={cn("relative min-w-0", contentClassName)}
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
