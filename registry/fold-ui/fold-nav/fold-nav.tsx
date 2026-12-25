"use client";

import * as React from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { claimEscape, useOverlayTop } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldNavItem = {
  href: string;
  label: string;
  code?: string;
};

export type FoldNavProps = {
  brand: React.ReactNode;
  brandHref?: string;
  subtitle?: string;
  items: readonly FoldNavItem[];
  action?: React.ReactNode;
  /** Optional always-visible utility control (shown on desktop and mobile beside the menu toggle). */
  utility?: React.ReactNode;
  /** Optional expandable index drawer folded beneath the masthead crease. */
  drawerLabel?: string;
  drawerContent?: React.ReactNode;
  drawerTone?: SheetTone;
  mobileTone?: SheetTone;
  /** Controlled desktop drawer state. */
  drawerOpen?: boolean;
  defaultDrawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
  /** Controlled mobile menu state. */
  mobileOpen?: boolean;
  defaultMobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
  /** Stick to viewport top (default `true`). Set `false` for embedded previews. */
  sticky?: boolean;
  /** Spring speed multiplier (`0.25` to `4`). */
  speed?: number;
  /** Inner container class (defaults to max-width padded wrapper). */
  containerClassName?: string;
  /** Optional class applied to the desktop hinged drawer sheet. */
  drawerClassName?: string;
  className?: string;
};

/**
 * Masthead navigation bar with a hinged desktop index drawer and a hinged
 * mobile menu flap. Each instance generates unique ARIA IDs, returns focus to
 * its trigger on Escape, and uses opaque paper surfaces with no blur.
 */
export function FoldNav({
  brand,
  brandHref = "#top",
  subtitle,
  items,
  action,
  utility,
  drawerLabel = "Sheet Index",
  drawerContent,
  drawerTone = "ink",
  mobileTone = "surface",
  drawerOpen: controlledDrawerOpen,
  defaultDrawerOpen = false,
  onDrawerOpenChange,
  mobileOpen: controlledMobileOpen,
  defaultMobileOpen = false,
  onMobileOpenChange,
  sticky = true,
  speed,
  containerClassName,
  drawerClassName,
  className,
}: FoldNavProps) {
  const [internalMobileOpen, setInternalMobileOpen] = React.useState(defaultMobileOpen);
  const [internalDrawerOpen, setInternalDrawerOpen] = React.useState(defaultDrawerOpen);

  const mobileOpen = controlledMobileOpen ?? internalMobileOpen;
  const drawerOpen = controlledDrawerOpen ?? internalDrawerOpen;

  const setMobileOpen = React.useCallback(
    (next: boolean) => {
      if (controlledMobileOpen === undefined) setInternalMobileOpen(next);
      onMobileOpenChange?.(next);
    },
    [controlledMobileOpen, onMobileOpenChange],
  );

  const setDrawerOpen = React.useCallback(
    (next: boolean) => {
      if (controlledDrawerOpen === undefined) setInternalDrawerOpen(next);
      onDrawerOpenChange?.(next);
    },
    [controlledDrawerOpen, onDrawerOpenChange],
  );

  const navRef = React.useRef<HTMLElement>(null);
  const drawerTriggerRef = React.useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = React.useRef<HTMLButtonElement>(null);
  const baseId = React.useId();
  const indexDrawerId = `${baseId}-index`;
  const mobileDrawerId = `${baseId}-mobile`;
  // Shared overlay stack: a dialog opened from the nav closes before the drawer does.
  const drawerIsTop = useOverlayTop(indexDrawerId, drawerOpen);
  const mobileIsTop = useOverlayTop(mobileDrawerId, mobileOpen);

  React.useEffect(() => {
    if (!mobileOpen && !drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (drawerOpen && drawerIsTop() && claimEscape(e)) {
        setDrawerOpen(false);
        drawerTriggerRef.current?.focus();
      }
      if (mobileOpen && mobileIsTop() && claimEscape(e)) {
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        // A portaled dialog opened from the drawer is outside navRef but is not an outside
        // click: only the topmost overlay may close. Capture phase, so the stack is read
        // before any handler of this same press can close the dialog.
        if (mobileOpen && mobileIsTop()) setMobileOpen(false);
        if (drawerOpen && drawerIsTop()) setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [mobileOpen, drawerOpen, setMobileOpen, setDrawerOpen, drawerIsTop, mobileIsTop]);

  const innerWrap = containerClassName ?? "mx-auto w-full max-w-[82rem] px-[clamp(1rem,3.5vw,2.75rem)]";

  return (
    <header
      ref={navRef}
      data-fold-component="nav"
      className={cn(
        "z-40 border-b border-[var(--fold-rule)] bg-[var(--fold-nav,var(--nav,var(--fold-ground,var(--paper,var(--fold-surface)))))] text-[var(--fold-ink)] transition-colors duration-200",
        sticky && "sticky top-0",
        className,
      )}
    >
      <div className={innerWrap}>
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 shrink-0 items-baseline gap-3">
            <a
              href={brandHref}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-[-0.03em] text-[var(--fold-ink)]"
            >
              {brand}
            </a>
            {subtitle && (
              <span className="hidden whitespace-nowrap text-sm text-[var(--fold-ink-muted)] 2xl:inline">
                {subtitle}
              </span>
            )}
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
            {items.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-sm font-medium text-[var(--fold-ink)] transition-colors hover:bg-[var(--fold-surface)] xl:px-3"
              >
                {item.code && (
                  <span className="text-sm text-[var(--fold-ink-muted)]">
                    {item.code}
                  </span>
                )}
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {drawerContent && (
              <div className="hidden lg:block">
                <FoldButton
                  ref={drawerTriggerRef}
                  variant="secondary"
                  aria-expanded={drawerOpen}
                  aria-controls={indexDrawerId}
                  onClick={() => {
                    if (mobileOpen) setMobileOpen(false);
                    setDrawerOpen(!drawerOpen);
                  }}
                  className="min-h-11 whitespace-nowrap px-3 text-sm"
                >
                  <span>{drawerLabel}</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform duration-200",
                      drawerOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </FoldButton>
              </div>
            )}

            {action && <div className="hidden shrink-0 sm:block">{action}</div>}

            {utility && <div className="shrink-0">{utility}</div>}

            <button
              ref={mobileTriggerRef}
              type="button"
              aria-expanded={mobileOpen}
              aria-controls={mobileDrawerId}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => {
                if (drawerOpen) setDrawerOpen(false);
                setMobileOpen(!mobileOpen);
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--fold-rule)] bg-[var(--fold-surface)] text-[var(--fold-ink)] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Desktop hinged index drawer */}
      {drawerContent && (
        <div id={indexDrawerId} className={cn(innerWrap, "hidden lg:block")}>
          <Crease
            mode="hinge"
            edge="top"
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            draggable
            speed={speed}
            spring={{ damping: 1, response: 0.36 }}
          >
            <Sheet
              tone={drawerTone}
              className={cn("mb-2 border-t-2 border-[var(--fold-accent)] p-6", drawerClassName)}
            >
              {drawerContent}
            </Sheet>
          </Crease>
        </div>
      )}

      {/* Mobile & tablet hinged navigation flap */}
      <div id={mobileDrawerId} className={cn(innerWrap, "lg:hidden")}>
        <Crease
          mode="hinge"
          edge="top"
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          speed={speed}
          spring={{ damping: 1, response: 0.34 }}
        >
          <Sheet tone={mobileTone} className="mb-2 border border-[var(--fold-rule)] p-4">
            <nav aria-label="Mobile" className="grid gap-1">
              {items.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 min-w-0 items-center justify-between gap-3 border-b border-[var(--fold-rule)] px-2 text-base font-medium text-[var(--sheet-fg,var(--fold-ink))] last:border-b-0"
                >
                  <span className="min-w-0 break-words">{item.label}</span>
                  {item.code && (
                    <span className="shrink-0 text-sm text-[var(--sheet-muted,var(--fold-ink-muted))]">
                      {item.code}
                    </span>
                  )}
                </a>
              ))}
              {action && (
                <div className="pt-3" onClick={() => setMobileOpen(false)}>
                  {action}
                </div>
              )}
            </nav>
          </Sheet>
        </Crease>
      </div>
    </header>
  );
}
