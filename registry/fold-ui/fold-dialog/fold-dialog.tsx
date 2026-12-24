"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  computeDialogOriginOffset,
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
  children: React.ReactNode | ((ctx: FoldDialogRenderContext) => React.ReactNode);
};

const subscribeNever = () => () => {};

/**
 * Unfolding letter-folio modal dialog. Handles reference-counted page scroll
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

  const handleCloseSettle = React.useCallback(
    (progress: number) => {
      if (progress === 0 && !open) {
        setLatchedDepth(0);
      }
    },
    [open],
  );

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
      if (e.key === "Escape") {
        e.preventDefault();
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

  const originOffset =
    origin === "trigger" && !isCustomRender && !reduced && mounted
      ? computeDialogOriginOffset(originRect, {
          width: window.innerWidth,
          height: window.innerHeight,
        })
      : { dx: 0, dy: 0 };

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
      data-fold-component="dialog"
      data-state={open ? "open" : "closed"}
      data-origin={origin}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      // Later-opened dialogs stack above earlier ones, whatever the mount order,
      // and hold their layer until the closing fold finishes.
      style={overlayStyle}
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 sm:p-6",
        open
          ? "bg-black/55 opacity-100"
          : "pointer-events-none bg-black/0 opacity-0",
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
        style={
          origin === "trigger" && !reduced && (originOffset.dx !== 0 || originOffset.dy !== 0)
            ? {
                transform: open
                  ? "translate3d(0px, 0px, 0px)"
                  : `translate3d(${originOffset.dx.toFixed(1)}px, ${originOffset.dy.toFixed(1)}px, 0px)`,
                transition: "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
              }
            : undefined
        }
        className={cn("w-full max-w-2xl min-w-0", className)}
      >
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          onOpenChange={setOpen}
          onSettle={handleCloseSettle}
          draggable
          speed={speed}
          spring={{ damping: 1, response: 0.34 }}
          creaseOpacity={0.42}
        >
          <Sheet
            tone={tone}
            grain={grain}
            speed={speed}
            className="fold-overlay-scroll max-h-[85dvh] overflow-y-auto border-2 border-[var(--fold-rule-strong)] shadow-[8px_8px_0_0_var(--fold-block-ink)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--fold-rule)] bg-[var(--fold-block-ink)] px-6 py-5 text-[var(--fold-on-ink)]">
              <div className="min-w-0">
                {kicker && (
                  <p className="text-sm text-[var(--fold-block-3)]">
                    {kicker}
                  </p>
                )}
                <h2
                  id={titleId}
                  className="mt-1 break-words text-[clamp(1.2rem,1.05rem+0.5vw,1.5rem)] font-semibold leading-[1.2] tracking-[-0.018em]"
                >
                  {title}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                aria-label={closeLabel}
                onClick={() => setOpen(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--fold-on-ink)]/30 text-[var(--fold-on-ink)] transition-colors hover:bg-[var(--fold-accent)] hover:text-[var(--fold-accent-ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-w-0 break-words p-6">{children}</div>
            {footerHint && (
              <div className="border-t border-[var(--fold-rule)] bg-[var(--fold-stage)] px-6 py-3 text-center">
                <span className="text-sm text-[var(--fold-ink-muted)]">
                  {footerHint}
                </span>
              </div>
            )}
          </Sheet>
        </Crease>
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
