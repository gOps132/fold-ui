"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import {
  FoldButton,
  type FoldButtonProps,
} from "@/registry/fold-ui/fold-button/fold-button";
import { claimEscape, useOverlayTop } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldMenuItem = {
  id: string;
  label: string;
  detail?: string;
  /** A small picture beside the label. */
  icon?: React.ReactNode;
  disabled?: boolean;
  onSelect: () => void;
};

export type FoldMenuProps = {
  label: React.ReactNode;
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
 * A strip of leaves that unfolds one at a time beneath its trigger button. Supports controlled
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
  const triggerId = React.useId();
  const leaves = React.useRef<Array<HTMLElement | null>>([]);
  useSpring(
    open ? 1 : 0,
    (p) => unfold(leaves.current, items.length, p),
    { k: 110 * (speed ?? 1) ** 2, c: 19 * (speed ?? 1) },
  );
  // Join the shared overlay stack so Escape closes only the topmost overlay
  // (a menu inside a dialog closes first; a second Escape closes the dialog).
  const isTopOverlay = useOverlayTop(menuId, open);

  // An open list shows its leaves from the start (see the CSS), so focus moves
  // before the next keyboard event can arrive.
  React.useLayoutEffect(() => {
    if (!open) return;
    if (pendingFocusIndexRef.current === null) return;
    const idx = pendingFocusIndexRef.current;
    pendingFocusIndexRef.current = null;
    itemRefs.current[idx]?.focus();
  }, [open]);

  // A list opened near a screen edge slides back inside it.
  const panelRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const place = () => {
      panel.style.transform = "";
      const { left, right } = panel.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const dx = Math.max(8 - left, Math.min(0, width - 8 - right));
      if (dx) panel.style.transform = `translateX(${dx}px)`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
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
      if (isTopOverlay() && claimEscape(e)) {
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
      if (targetIndex === undefined) return;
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
      if (next !== undefined) itemRefs.current[next]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
      if (prev !== undefined) itemRefs.current[prev]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      const first = enabledIndices[0];
      if (first !== undefined) itemRefs.current[first]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      const last = enabledIndices[enabledIndices.length - 1];
      if (last !== undefined) itemRefs.current[last]?.focus();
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
        id={triggerId}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={(e) => {
          // Enter, Space and assistive tech click with no pointer (detail 0): go to the first item.
          if (!open && e.detail === 0) pendingFocusIndexRef.current = enabledIndices[0] ?? null;
          setOpen(!open);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <span>{label}</span>
        <i aria-hidden="true" className="fold-menu-arrow" data-open={open} />
      </FoldButton>

      <div
        ref={panelRef}
        inert={!open}
        className={cn(
          "absolute top-full z-30 w-72 min-w-full max-w-[calc(100vw-2rem)]",
          align === "right" ? "right-0" : "left-0",
          !open && "pointer-events-none",
          panelClassName,
        )}
      >
        <div
          id={menuId}
          role="menu"
          aria-labelledby={triggerId}
          data-tone={tone}
          data-open={open}
          className="fold-menu-list fold-overlay-scroll"
          style={foldVars(grain, speed, { "--fold-leaves": items.length } as React.CSSProperties)}
        >
          <Leaves
            at={leaves}
            items={items.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  item.onSelect();
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                onKeyDown={(e) => onItemKeyDown(e, idx)}
                className="fold-menu-item"
              >
                {item.icon && <span aria-hidden="true" className="flex shrink-0">{item.icon}</span>}
                <span className="grid min-w-0 text-left">
                  <b>{item.label}</b>
                  {item.detail && <small>{item.detail}</small>}
                </span>
              </button>
            ))}
          />
        </div>
      </div>
    </div>
  );
}
