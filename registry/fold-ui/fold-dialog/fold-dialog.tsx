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
  useBodyScrollLock,
  useOverlayDepth,
  useOverlayTop,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldDialogRenderContext = {
  open: boolean;
  close: () => void;
  originRect: DOMRect | null;
  titleId: string;
  dialogProps: {
    ref: React.RefObject<HTMLDivElement | null>;
    role: "dialog";
    "aria-modal": true;
    "aria-label": string;
  };
};

export type FoldDialogProps = {
  /** Controlled open state. Omit to use uncontrolled mode with `trigger`. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional trigger element rendered inline when using uncontrolled or self-contained dialogs. */
  trigger?: React.ReactNode;
  /**
   * Where the dialog emerges from: centered in the viewport (default) or
   * continuously from its trigger (`originRef` or `trigger`).
   */
  origin?: "center" | "trigger";
  /** Element the dialog starts from when `origin="trigger"`; also fallback focus-return target. */
  originRef?: React.RefObject<HTMLElement | null>;
  /** Optional element inside the dialog that receives initial focus when opened. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /**
   * Keep the overlay mounted and scroll-locked while a custom close sequence
   * finishes. Defaults to `open`.
   */
  present?: boolean;
  /** Optional class override for the outer overlay backdrop container. */
  backdropClassName?: string;
  title: string;
  kicker?: string;
  closeLabel?: string;
  footerHint?: string;
  tone?: SheetTone;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
  /** Buttons for the foot of the letter. `close` folds it shut. */
  actions?: (close: () => void) => React.ReactNode;
  children: React.ReactNode | ((ctx: FoldDialogRenderContext) => React.ReactNode);
};

const subscribeNever = () => () => {};
const ease = (t: number) => t * t * (3 - 2 * t);
/** How far a finger travels up the head of the letter to fold it from open to shut. */
const DRAG_RANGE = 260;

/**
 * A letter folded in thirds that flies out and opens as a modal dialog. Handles reference-counted page scroll
 * locking, LIFO topmost Escape handling when multiple dialogs are open,
 * z-index layer retention until close finishes, Tab focus trapping, focus
 * return to the invoking trigger on close, upward drag-to-close, optional
 * trigger-origin emergence (`origin="trigger"`), and clean teardown if
 * unmounted mid-fold.
 */
export function FoldDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  trigger,
  origin = "center",
  originRef,
  initialFocusRef,
  present,
  backdropClassName,
  title,
  kicker,
  closeLabel = "Close dialog",
  footerHint = "Drag sheet upward, click outside, or press Escape to fold shut",
  tone = "surface",
  grain,
  speed,
  className,
  actions,
  children,
}: FoldDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const isCustomRender = typeof children === "function";
  const isPresent = present ?? open;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  const dialogRef = React.useRef<HTMLDivElement>(null);
  const triggerWrapRef = React.useRef<HTMLSpanElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);
  const wasOpenRef = React.useRef(false);
  const titleId = React.useId();
  const dialogId = React.useId();

  const reduced = useReducedMotion();
  useBodyScrollLock(open || isPresent);
  const isTopOverlay = useOverlayTop(dialogId, open);
  const depth = useOverlayDepth(dialogId);

  // Retain the dialog's stacking layer while its closing fold runs so a nested
  // dialog never drops behind its parent mid-close.
  const [latchedDepth, setLatchedDepth] = React.useState(0);
  if (open && depth >= 0 && depth !== latchedDepth) {
    setLatchedDepth(depth);
  } else if (isCustomRender && !open && !isPresent && latchedDepth !== 0) {
    setLatchedDepth(0);
  }

  const overlayRef = React.useRef<HTMLDivElement>(null);
  const headRef = React.useRef<HTMLDivElement>(null);
  const footRef = React.useRef<HTMLDivElement>(null);
  const effectiveDepth = resolveDialogLayerDepth({
    open,
    liveDepth: depth,
    latchedDepth,
  });

  // Measure the trigger rect when `origin="trigger"` opens or resizes.
  const [originRect, setOriginRect] = React.useState<DOMRect | null>(null);
  const measureOrigin = React.useCallback(() => {
    const el = originRef?.current ?? triggerWrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    setOriginRect(rect);
    return rect;
  }, [originRef]);

  React.useLayoutEffect(() => {
    if (origin !== "trigger") return;
    if (open) {
      measureOrigin();
      const onResize = () => measureOrigin();
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }
  }, [origin, open, measureOrigin]);

  const focusFirst = React.useCallback(() => {
    if (initialFocusRef?.current && initialFocusRef.current.isConnected) {
      initialFocusRef.current.focus();
      return;
    }
    if (closeBtnRef.current && closeBtnRef.current.isConnected) {
      closeBtnRef.current.focus();
      return;
    }
    const first = dialogRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    first?.focus();
  }, [initialFocusRef]);

  // Held in a ref so a new `initialFocusRef` cannot restart the effect below mid-dialog.
  const focusFirstRef = React.useRef(focusFirst);
  React.useLayoutEffect(() => {
    focusFirstRef.current = focusFirst;
  }, [focusFirst]);

  React.useEffect(() => {
    if (open) {
      // Remember the invoker only as the dialog opens. Later, the focused element is
      // something inside it, or `body` once a submitted form has removed its button.
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        const active = document.activeElement;
        lastFocusedRef.current =
          active instanceof HTMLElement && active !== document.body ? active : null;
      }
      const frame = requestAnimationFrame(() => focusFirstRef.current());
      return () => cancelAnimationFrame(frame);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target =
        (lastFocusedRef.current?.isConnected ? lastFocusedRef.current : null) ??
        originRef?.current ??
        triggerWrapRef.current?.querySelector<HTMLElement>("button, a[href], input, [tabindex]");
      lastFocusedRef.current = null;
      if (target?.isConnected) {
        target.focus();
      }
    }
  }, [open, originRef]);

  // Restore focus if the dialog unmounts while open.
  React.useEffect(() => {
    const fallbackOrigin = originRef?.current ?? null;
    return () => {
      const target =
        (lastFocusedRef.current && lastFocusedRef.current.isConnected
          ? lastFocusedRef.current
          : fallbackOrigin) ?? null;
      lastFocusedRef.current = null;
      if (wasOpenRef.current && target && target.isConnected) {
        target.focus();
      }
    };
  }, [originRef]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isTopOverlay()) return;
      if (claimEscape(e)) {
        setOpen(false);
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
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

  // Server render and hydration keep the overlay inline (the markup exists without
  // JS); after mount it moves to document.body. A `perspective` or `transform`
  // ancestor (an accordion hinge, a turning card) would otherwise become the
  // containing block for `position: fixed` and clip the overlay to its box.
  const mounted = React.useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  // Where the folded letter starts: over its trigger, or a little small in the middle.
  const spring = useSpring(
    open ? 1 : 0,
    (p) => {
      const root = overlayRef.current;
      const letter = dialogRef.current;
      const head = headRef.current;
      const foot = footRef.current;
      if (!root || !letter || !head || !foot) return;
      const shown = open || p >= 0.004;
      root.style.visibility = shown ? "visible" : "";
      const source = triggerWrapRef.current;
      if (source) source.style.opacity = shown && origin === "trigger" && !reduced ? "0" : "";
      const fly = ease(clamp(p / 0.45));
      root.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${(0.45 * fly).toFixed(3)})`;
      letter.style.transform = "";
      if (!reduced && fly < 1) {
        let x = 0;
        let y = 0;
        let s = 0.6;
        if (origin === "trigger" && originRect) {
          const box = letter.getBoundingClientRect();
          x = originRect.left + originRect.width / 2 - (box.left + box.width / 2);
          y = originRect.top + originRect.height / 2 - (box.top + box.height / 2);
          s = box.width ? originRect.width / box.width : s;
        }
        letter.style.transform = `translate(${x * (1 - fly)}px, ${y * (1 - fly)}px) scale(${s + (1 - s) * fly})`;
      }
      head.style.transform = reduced ? "" : `rotateX(${-177 * (1 - ease(clamp((p - 0.3) / 0.38)))}deg)`;
      foot.style.transform = reduced ? "" : `rotateX(${179.4 * (1 - ease(clamp((p - 0.58) / 0.4)))}deg)`;
      if (!shown && latchedDepth !== 0) setLatchedDepth(0);
    },
    { k: 62 * (speed ?? 1) ** 2, c: 15.5 * (speed ?? 1) },
  );
  // A hidden element cannot take focus, and the spring first paints a frame late.
  React.useLayoutEffect(() => {
    if (open && overlayRef.current) overlayRef.current.style.visibility = "visible";
  }, [open, mounted]);
  // Moving to document.body after mount makes a new node, which needs painting.
  React.useLayoutEffect(() => spring.set(spring.get()), [mounted, spring]);
  React.useEffect(() => {
    if (open && reduced) overlayRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], 180);
  }, [open, reduced]);

  // Dragging the head of the letter upward folds it; far enough and it closes.
  const drag = React.useRef<number | null>(null);
  const release = () => {
    if (drag.current === null) return;
    drag.current = null;
    if (spring.get() < 0.6) setOpen(false);
    else spring.to(1);
  };

  const close = React.useCallback(() => setOpen(false), [setOpen]);
  const overlayInteractive = open || (isCustomRender && isPresent);
  const overlayStyle: React.CSSProperties | undefined =
    effectiveDepth > 0 ? { zIndex: 50 + effectiveDepth } : undefined;

  const overlay = isCustomRender ? (
    <div
      data-fold-component="dialog"
      data-state={open ? "open" : "closed"}
      data-origin={origin}
      aria-hidden={!isPresent || undefined}
      inert={!isPresent || undefined}
      style={overlayStyle}
      className={cn(
        "fixed inset-0 z-50",
        overlayInteractive ? "pointer-events-auto" : "pointer-events-none",
        backdropClassName,
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && open && isTopOverlay()) {
          e.preventDefault();
          setOpen(false);
        }
      }}
    >
      {children({
        open,
        close,
        originRect,
        titleId,
        dialogProps: {
          ref: dialogRef,
          role: "dialog",
          "aria-modal": true,
          "aria-label": title,
        },
      })}
    </div>
  ) : (
    <div
      ref={overlayRef}
      data-fold-component="dialog"
      data-state={open ? "open" : "closed"}
      data-origin={origin}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      // Later-opened dialogs stack above earlier ones, whatever the mount order,
      // and hold their layer until the closing fold finishes.
      style={overlayStyle}
      className={cn(
        "fold-dialog fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6",
        !open && "pointer-events-none",
        backdropClassName,
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && isTopOverlay()) {
          // Otherwise the press's default action blurs the trigger that focus returns to.
          e.preventDefault();
          setOpen(false);
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn("fold-dialog-letter w-full max-w-md min-w-0", className)}
      >
        <div ref={headRef} data-fold-flap="" className="fold-dialog-third fold-dialog-head">
          <Sheet
            tone={tone}
            grain={grain}
            className="fold-dialog-face justify-between"
            onPointerDown={(e: React.PointerEvent<HTMLElement>) => {
              if ((e.target as Element).closest("button")) return;
              drag.current = e.clientY;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e: React.PointerEvent) => {
              if (drag.current !== null) spring.set(clamp(1 + (e.clientY - drag.current) / DRAG_RANGE));
            }}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <div className="min-w-0">
              {kicker && <p className="text-sm text-[var(--fold-ink-muted)]">{kicker}</p>}
              <h2 id={titleId} className="fold-dialog-title break-words">
                {title}
              </h2>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              aria-label={closeLabel}
              onClick={() => setOpen(false)}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-[var(--fold-ink)] hover:bg-[var(--fold-accent)] hover:text-[var(--fold-accent-ink)]"
            >
              <X className="h-5 w-5" />
            </button>
          </Sheet>
          <i aria-hidden className="fold-dialog-back" />
        </div>
        <div className="fold-dialog-third">
          <Sheet tone={tone} grain={grain} className="fold-dialog-face fold-dialog-body fold-overlay-scroll">
            <div className="min-w-0 flex-1 break-words">{children}</div>
          </Sheet>
        </div>
        <div ref={footRef} data-fold-flap="" className="fold-dialog-third fold-dialog-foot">
          <Sheet tone={tone} grain={grain} className="fold-dialog-face flex-col items-start justify-center">
            {actions && <div className="flex w-full items-center gap-4 whitespace-nowrap">{actions(close)}</div>}
            {footerHint && <span className="w-full text-center text-sm text-[var(--fold-ink-muted)]">{footerHint}</span>}
          </Sheet>
          <i aria-hidden className="fold-dialog-back">{title}</i>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {trigger && (
        <span
          ref={triggerWrapRef}
          className="inline-block"
          onClick={() => setOpen(true)}
        >
          {trigger}
        </span>
      )}

      {mounted ? createPortal(overlay, document.body) : overlay}
    </>
  );
}
