"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  FoldButton,
  type FoldButtonProps,
} from "@/registry/fold-ui/fold-button/fold-button";
import { useOverlayTop } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldMenuItem = {
  id: string;
  label: string;
  detail?: string;
  disabled?: boolean;
  onSelect: () => void;
};

export type FoldMenuProps = {
  label: string;
  items: readonly FoldMenuItem[];
  align?: "left" | "right";
  variant?: FoldButtonProps["variant"];
  tone?: SheetTone;
  /** Controlled open state. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  /** Optional class applied to the hinged menu dropdown container. */
  panelClassName?: string;
  className?: string;
};

/**
 * Hinged dropdown slip anchored beneath its trigger button. Supports controlled
 * and uncontrolled usage, full keyboard navigation (ArrowDown/ArrowUp/Home/End/
 * Escape/Tab), focus return to trigger on Escape or item selection, and safe
 * coexistence when multiple menus live on the same page.
 */
export function FoldMenu({
  label,
  items,
  align = "left",
  variant = "secondary",
  tone = "surface",
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  grain,
  speed,
  panelClassName,
  className,
}: FoldMenuProps) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const pendingFocusIndexRef = React.useRef<number | null>(null);
  const menuId = React.useId();
  // Join the shared overlay stack so Escape closes only the topmost overlay
  // (a menu inside a dialog closes first; a second Escape closes the dialog).
  const isTopOverlay = useOverlayTop(menuId, open);

  // Child <Crease> clears `inert` and `visibility: hidden` during commit/layout,
  // so focusing in parent layout effect moves focus synchronously before the
  // next keyboard event can arrive (avoiding rAF races with rapid ArrowDown).
  React.useLayoutEffect(() => {
    if (!open || pendingFocusIndexRef.current === null) return;
    const idx = pendingFocusIndexRef.current;
    pendingFocusIndexRef.current = null;
    itemRefs.current[idx]?.focus();
  }, [open]);

  // A list opened near a screen edge slides back inside it.
  const panelRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    panel.style.transform = "";
    const { left, right } = panel.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const dx = Math.max(8 - left, Math.min(0, width - 8 - right));
    if (dx) panel.style.transform = `translateX(${dx}px)`;
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        // A dialog opened from the menu sits above it and is not an outside click.
        if (!isTopOverlay()) return;
        // Close without stealing focus from whatever the user clicked next (e.g. another menu).
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!isTopOverlay()) return;
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen, isTopOverlay]);

  const enabledIndices = React.useMemo(
    () =>
      items.reduce<number[]>((acc, item, i) => {
        if (!item.disabled) acc.push(i);
        return acc;
      }, []),
    [items],
  );

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!enabledIndices.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const targetIndex =
        e.key === "ArrowUp"
          ? enabledIndices[enabledIndices.length - 1]
          : enabledIndices[0];
      if (!open) {
        pendingFocusIndexRef.current = targetIndex;
        setOpen(true);
      } else {
        itemRefs.current[targetIndex]?.focus();
      }
    }
  };

  const onItemKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!enabledIndices.length) return;
    const pos = enabledIndices.indexOf(idx);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = enabledIndices[(pos + 1) % enabledIndices.length];
      itemRefs.current[next]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
      itemRefs.current[prev]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[enabledIndices[0]]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[enabledIndices[enabledIndices.length - 1]]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      data-fold-component="menu"
      data-state={open ? "open" : "closed"}
      className={cn("relative inline-block", className)}
    >
      <FoldButton
        ref={triggerRef}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
        onKeyDown={onTriggerKeyDown}
      >
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("h-4 w-4 shrink-0 transition-transform duration-200", open && "rotate-180")}
        />
      </FoldButton>

      <div
        ref={panelRef}
        className={cn(
          "absolute top-full z-30 mt-1 w-72 max-w-[calc(100vw-2rem)]",
          align === "right" ? "right-0" : "left-0",
          !open && "pointer-events-none",
          panelClassName,
        )}
      >
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          speed={speed}
          spring={{ damping: 1, response: 0.28 }}
          creaseOpacity={0.32}
        >
          <Sheet
            tone={tone}
            grain={grain}
            speed={speed}
            id={menuId}
            role="menu"
            aria-label={label}
            className="fold-overlay-scroll border border-[var(--fold-rule-strong)] py-1 shadow-[4px_4px_0_0_var(--fold-block-ink)]"
          >
            {items.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  item.onSelect();
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                onKeyDown={(e) => onItemKeyDown(e, idx)}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm text-[var(--sheet-fg,var(--fold-ink))] transition-colors hover:bg-[var(--fold-stage)] focus-visible:bg-[var(--fold-stage)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="min-w-0 break-words font-medium">{item.label}</span>
                {item.detail && (
                  <span className="shrink-0 text-sm text-[var(--sheet-muted,var(--fold-ink-muted))]">
                    {item.detail}
                  </span>
                )}
              </button>
            ))}
          </Sheet>
        </Crease>
      </div>
    </div>
  );
}
