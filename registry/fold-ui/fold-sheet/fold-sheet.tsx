"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import {
  claimEscape,
  resolveDialogLayerDepth,
  resolveDragLock,
  useBodyScrollLock,
  useOverlayDepth,
  useOverlayTop,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { shade } from "@/registry/fold-ui/lib/fold-ui/paper";

const subscribeNever = () => () => {};
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// What keeps its own pointer: controls, open layers and anything draggable itself.
const OWN_POINTER = [
  "button, a, input, textarea, select, label, summary, [contenteditable]:not([contenteditable=false])",
  "[role=slider], [role=separator], [role=listbox], [role=menu], [role=menubar], [role=grid], [role=tooltip], [role=dialog]",
  ".fold-slider, .fold-switch-grip, .fold-scroll-bar, .fold-carousel-stage, [data-no-fold-drag]",
].join(", ");

/** A drag ends in a click on whatever was pressed; that click is not one. */
function swallowNextClick() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", swallow, true);
  window.setTimeout(() => window.removeEventListener("click", swallow, true));
}

export type FoldSheetSide = "top" | "right" | "bottom" | "left";

type SheetCtxValue = {
  open: boolean;
  setOpen: (next: boolean) => void;
  disabled: boolean;
  grain?: number;
  speed?: number;
  sheetId: string;
  contentId: string;
  titleId: string;
  descriptionId: string;
  setTriggerEl: (node: HTMLButtonElement | null) => void;
  getTriggerEl: () => HTMLButtonElement | null;
};

const SheetCtx = React.createContext<SheetCtxValue | null>(null);

function useSheetCtx(part: string): SheetCtxValue {
  const ctx = React.useContext(SheetCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldSheet`);
  return ctx;
}

export interface FoldSheetProps {
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state in uncontrolled mode. */
  defaultOpen?: boolean;
  /** Called when open state changes. */
  onOpenChange?: (open: boolean) => void;
  /** Disable opening the sheet. */
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  children?: React.ReactNode;
}

/**
 * Edge-hinged modal sheet that swings out from any viewport edge as a two-sided
 * paper leaf. Handles body scroll lock, overlay depth stacking, Tab focus trap,
 * Escape dismissal, backdrop click, drag-to-close, and reduced motion.
 */
export function FoldSheet({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  disabled = false,
  grain,
  speed,
  children,
}: FoldSheetProps) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const open = disabled ? false : (controlledOpen ?? internalOpen);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const baseId = React.useId();

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (disabled && next) return;
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, disabled, onOpenChange],
  );

  const setTriggerEl = React.useCallback((node: HTMLButtonElement | null) => {
    triggerRef.current = node;
  }, []);

  const getTriggerEl = React.useCallback(() => triggerRef.current, []);

  const ctx = React.useMemo<SheetCtxValue>(
    () => ({
      open,
      setOpen,
      disabled,
      grain,
      speed,
      sheetId: baseId,
      contentId: `${baseId}-content`,
      titleId: `${baseId}-title`,
      descriptionId: `${baseId}-description`,
      setTriggerEl,
      getTriggerEl,
    }),
    [open, setOpen, disabled, grain, speed, baseId, setTriggerEl, getTriggerEl],
  );

  return <SheetCtx.Provider value={ctx}>{children}</SheetCtx.Provider>;
}

export type FoldSheetTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldSheetTrigger = React.forwardRef<HTMLButtonElement, FoldSheetTriggerProps>(
  function FoldSheetTrigger({ disabled = false, className, onClick, ...props }, ref) {
    const ctx = useSheetCtx("FoldSheetTrigger");
    const isDisabled = disabled || ctx.disabled;
    const { setTriggerEl } = ctx;

    const setRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        setTriggerEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [setTriggerEl, ref],
    );

    return (
      <button
        ref={setRef}
        type="button"
        disabled={isDisabled}
        aria-haspopup="dialog"
        aria-expanded={ctx.open}
        aria-controls={ctx.contentId}
        data-slot="sheet-trigger"
        data-state={ctx.open ? "open" : "closed"}
        className={cn("fold-sidesheet-trigger", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || isDisabled) return;
          ctx.setOpen(!ctx.open);
        }}
        {...props}
      />
    );
  },
);

export type FoldSheetCloseProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldSheetClose = React.forwardRef<HTMLButtonElement, FoldSheetCloseProps>(
  function FoldSheetClose({ className, onClick, ...props }, ref) {
    const ctx = useSheetCtx("FoldSheetClose");
    return (
      <button
        ref={ref}
        type="button"
        data-slot="sheet-close"
        className={cn("fold-sidesheet-action", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented) return;
          ctx.setOpen(false);
        }}
        {...props}
      />
    );
  },
);

export interface FoldSheetContentProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Which viewport edge the paper leaf hinges from. */
  side?: FoldSheetSide;
  /** Render the top-right close button (default true). */
  showCloseButton?: boolean;
  /** Accessible label for the close button. */
  closeLabel?: string;
  /** Paper tone for the sheet surface. */
  tone?: SheetTone;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  /** Optional class override for the backdrop overlay. */
  backdropClassName?: string;
}

function sheetRotation(side: FoldSheetSide, angle: number): string {
  if (angle <= 0.05) return "";
  if (side === "right") return `rotateY(${angle}deg)`;
  if (side === "left") return `rotateY(${-angle}deg)`;
  if (side === "top") return `rotateX(${-angle}deg)`;
  return `rotateX(${angle}deg)`;
}

export const FoldSheetContent = React.forwardRef<HTMLDivElement, FoldSheetContentProps>(
  function FoldSheetContent(
    {
      side = "right",
      showCloseButton = true,
      closeLabel = "Close sheet",
      tone = "surface",
      grain,
      speed,
      backdropClassName,
      className,
      children,
      ...props
    },
    ref,
  ) {
    const ctx = useSheetCtx("FoldSheetContent");
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const { open, setOpen, sheetId, contentId, titleId, descriptionId, getTriggerEl } = ctx;

    const effGrain = grain ?? ctx.grain;
    const effSpeed = speed ?? ctx.speed;

    useBodyScrollLock(open);
    const isTopOverlay = useOverlayTop(sheetId, open);
    const depth = useOverlayDepth(sheetId);

    const [latchedDepth, setLatchedDepth] = React.useState(0);
    if (open && depth >= 0 && depth !== latchedDepth) {
      setLatchedDepth(depth);
    }

    const effectiveDepth = resolveDialogLayerDepth({ open, liveDepth: depth, latchedDepth });

    const overlayRef = React.useRef<HTMLDivElement | null>(null);
    const dialogRef = React.useRef<HTMLDivElement | null>(null);
    const flapRef = React.useRef<HTMLDivElement | null>(null);
    const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);
    const lastFocusedRef = React.useRef<HTMLElement | null>(null);
    const wasOpenRef = React.useRef(false);

    const setDialogRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        dialogRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const focusFirst = React.useCallback(() => {
      if (closeBtnRef.current && closeBtnRef.current.isConnected) {
        closeBtnRef.current.focus();
        return;
      }
      const first = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? dialogRef.current)?.focus();
    }, []);

    React.useEffect(() => {
      if (open) {
        if (!wasOpenRef.current) {
          wasOpenRef.current = true;
          const active = document.activeElement;
          lastFocusedRef.current =
            active instanceof HTMLElement && active !== document.body ? active : null;
        }
        const frame = requestAnimationFrame(() => focusFirst());
        return () => cancelAnimationFrame(frame);
      }

      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const target =
          (lastFocusedRef.current?.isConnected ? lastFocusedRef.current : null) ?? getTriggerEl();
        lastFocusedRef.current = null;
        if (target?.isConnected) target.focus();
      }
    }, [open, focusFirst, getTriggerEl]);

    React.useEffect(() => {
      return () => {
        const target =
          (lastFocusedRef.current?.isConnected ? lastFocusedRef.current : null) ?? getTriggerEl();
        lastFocusedRef.current = null;
        if (wasOpenRef.current && target?.isConnected) target.focus();
      };
    }, [getTriggerEl]);

    React.useEffect(() => {
      if (!open) return;
      const onKey = (e: KeyboardEvent) => {
        if (!isTopOverlay()) return;
        if (claimEscape(e)) {
          setOpen(false);
          return;
        }
        if (e.key === "Tab" && dialogRef.current) {
          const focusables = dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (!first || !last) return;
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [open, isTopOverlay, setOpen]);

    const spring = useSpring(
      open ? 1 : 0,
      (p) => {
        const root = overlayRef.current;
        const flap = flapRef.current;
        if (!root || !flap) return;
        const shown = open || p >= 0.004;
        root.style.visibility = shown ? "visible" : "hidden";
        root.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${(0.42 * clamp(p)).toFixed(3)})`;
        if (reduced) {
          flap.style.transform = "";
          flap.style.setProperty("--dim", "0");
        } else {
          const angle = (1 - clamp(p)) * 92;
          flap.style.transform = sheetRotation(side, angle);
          flap.style.setProperty("--dim", String(shade(angle) * 0.3));
        }
        if (!shown && latchedDepth !== 0) setLatchedDepth(0);
      },
      { k: 105 * (effSpeed ?? 1) ** 2, c: 19 * (effSpeed ?? 1) },
    );

    React.useLayoutEffect(() => {
      if (open && overlayRef.current) overlayRef.current.style.visibility = "visible";
    }, [open, mounted]);

    React.useLayoutEffect(() => {
      spring.set(spring.get());
    }, [mounted, spring]);

    // Ends the drag in progress, if any: its window listeners and its capture.
    const endDragRef = React.useRef<(() => void) | null>(null);
    React.useEffect(() => () => endDragRef.current?.(), [open]);

    // A press is only a drag once the pointer has travelled along the sheet's
    // axis. Capturing on pointerdown sent every click to the flap instead of to
    // what was pressed.
    const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced || e.button !== 0) return;
      const flap = e.currentTarget;
      const target = e.target as Element;
      // React also delivers events from layers portaled out of the flap.
      if (!flap.contains(target)) return;
      const own = target.closest(OWN_POINTER);
      if (own && flap.contains(own)) return;
      endDragRef.current?.();

      const { pointerId, clientX: x, clientY: y } = e;
      const axis = side === "left" || side === "right" ? "x" : "y";
      const closing = side === "right" || side === "bottom" ? -1 : 1;
      let dragging = false;

      const end = () => {
        endDragRef.current = null;
        flap.style.userSelect = "";
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
      };
      const move = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        // The button was let go somewhere that never told us.
        if (event.buttons === 0) return cancel(event);
        const dx = event.clientX - x;
        const dy = event.clientY - y;
        if (!dragging) {
          const lock = resolveDragLock(dx, dy, axis);
          if (lock === "scroll") end();
          if (lock !== "drag") return;
          dragging = true;
          flap.style.userSelect = "none";
          window.getSelection?.()?.removeAllRanges();
          try {
            flap.setPointerCapture?.(pointerId);
          } catch {
            // The pointer is already gone; the window listeners still see it end.
          }
        }
        spring.set(clamp(1 + ((axis === "x" ? dx : dy) * closing) / 240));
      };
      const up = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        end();
        if (!dragging) return;
        swallowNextClick();
        if (spring.get() < 0.62) setOpen(false);
        else spring.to(1);
      };
      const cancel = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        end();
        if (dragging) spring.to(1);
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      endDragRef.current = () => {
        end();
        if (dragging) spring.to(1);
      };
    };

    const overlayStyle: React.CSSProperties = {
      ...(effectiveDepth > 0 ? { zIndex: 50 + effectiveDepth } : {}),
      ...(reduced
        ? {
            opacity: open ? 1 : 0,
            visibility: open ? "visible" : "hidden",
            transition: open ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms",
            backgroundColor: open ? "rgb(var(--fold-shade, 22 32 42) / 0.42)" : "transparent",
          }
        : {}),
    };

    const overlay = (
      <div
        ref={overlayRef}
        data-fold-component="sheet"
        data-slot="sheet-overlay"
        data-state={open ? "open" : "closed"}
        data-side={side}
        aria-hidden={!open || undefined}
        inert={!open || undefined}
        style={overlayStyle}
        className={cn(
          "fold-sidesheet-overlay",
          !open && "pointer-events-none",
          backdropClassName,
        )}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && isTopOverlay()) {
            e.preventDefault();
            setOpen(false);
          }
        }}
      >
        <div
          ref={setDialogRef}
          id={contentId}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          tabIndex={-1}
          data-slot="sheet-content"
          data-state={open ? "open" : "closed"}
          data-side={side}
          className={cn("fold-sidesheet", className)}
          {...props}
        >
          <div
            ref={flapRef}
            data-fold-flap=""
            data-side={side}
            className="fold-sidesheet-flap"
            onPointerDown={startDrag}
          >
            <Sheet tone={tone} grain={effGrain} className="fold-sidesheet-face fold-overlay-scroll">
              {showCloseButton && (
                <button
                  ref={closeBtnRef}
                  type="button"
                  data-slot="sheet-close-x"
                  aria-label={closeLabel}
                  onClick={() => setOpen(false)}
                  className="fold-sidesheet-x"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
              <div className="fold-sidesheet-inner">{children}</div>
            </Sheet>
            {!reduced && <i aria-hidden="true" data-side={side} className="fold-sidesheet-back" />}
          </div>
        </div>
      </div>
    );

    return mounted ? createPortal(overlay, document.body) : overlay;
  },
);

export type FoldSheetHeaderProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldSheetHeader = React.forwardRef<HTMLDivElement, FoldSheetHeaderProps>(
  function FoldSheetHeader({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sheet-header" className={cn("fold-sidesheet-header", className)} {...props} />;
  },
);

export type FoldSheetFooterProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldSheetFooter = React.forwardRef<HTMLDivElement, FoldSheetFooterProps>(
  function FoldSheetFooter({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sheet-footer" className={cn("fold-sidesheet-footer", className)} {...props} />;
  },
);

export type FoldSheetTitleProps = React.HTMLAttributes<HTMLHeadingElement>;

export const FoldSheetTitle = React.forwardRef<HTMLHeadingElement, FoldSheetTitleProps>(
  function FoldSheetTitle({ className, ...props }, ref) {
    const ctx = useSheetCtx("FoldSheetTitle");
    return (
      <h2
        ref={ref}
        id={ctx.titleId}
        data-slot="sheet-title"
        className={cn("fold-sidesheet-title", className)}
        {...props}
      />
    );
  },
);

export type FoldSheetDescriptionProps = React.HTMLAttributes<HTMLParagraphElement>;

export const FoldSheetDescription = React.forwardRef<HTMLParagraphElement, FoldSheetDescriptionProps>(
  function FoldSheetDescription({ className, ...props }, ref) {
    const ctx = useSheetCtx("FoldSheetDescription");
    return (
      <p
        ref={ref}
        id={ctx.descriptionId}
        data-slot="sheet-description"
        className={cn("fold-sidesheet-desc", className)}
        {...props}
      />
    );
  },
);
