"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  useBodyScrollLock,
  useOverlayDepth,
  useOverlayTop,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldDialogProps = {
  /** Controlled open state. Omit to use uncontrolled mode with `trigger`. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional trigger element rendered inline when using uncontrolled or self-contained dialogs. */
  trigger?: React.ReactNode;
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
  children: React.ReactNode;
};

const subscribeNever = () => () => {};

/**
 * Unfolding letter-folio modal dialog. Handles reference-counted page scroll
 * locking, LIFO topmost Escape handling when multiple dialogs are open,
 * Tab focus trapping, focus return to the invoking trigger on close, upward
 * drag-to-close, and clean teardown if unmounted mid-fold.
 */
export function FoldDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  trigger,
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

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  const dialogRef = React.useRef<HTMLDivElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);
  const wasOpenRef = React.useRef(false);
  const titleId = React.useId();
  const dialogId = React.useId();

  useBodyScrollLock(open);
  const isTopOverlay = useOverlayTop(dialogId, open);
  const depth = useOverlayDepth(dialogId);

  React.useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      lastFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const frame = requestAnimationFrame(() => closeBtnRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, [open]);

  // Restore focus if the dialog unmounts while open.
  React.useEffect(() => {
    return () => {
      const target = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (wasOpenRef.current && target && target.isConnected) {
        target.focus();
      }
    };
  }, []);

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

  const overlay = (
      <div
        data-fold-component="dialog"
        data-state={open ? "open" : "closed"}
        aria-hidden={!open || undefined}
        inert={!open || undefined}
        // Later-opened dialogs stack above earlier ones, whatever the mount order.
        style={depth > 0 ? { zIndex: 50 + depth } : undefined}
        className={cn(
          "fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 sm:p-6",
          open
            ? "bg-black/55 opacity-100"
            : "pointer-events-none bg-black/0 opacity-0",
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
          className={cn("w-full max-w-2xl min-w-0", className)}
        >
          <Crease
            mode="hinge"
            edge="top"
            open={open}
            onOpenChange={setOpen}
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
