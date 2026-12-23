"use client";

import * as React from "react";
import { ChevronDown, Menu, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Crease,
  Face,
  Sheet,
  type SheetTone,
} from "./primitives";
import { useFoldMotion, useReducedMotion } from "./motion";

/* -------------------------------------------------------------------------- */
/* 1. FoldButton — Tactile cut-paper action with dog-ear corner crease        */
/* -------------------------------------------------------------------------- */

export type FoldButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "indigo" | "secondary" | "ghost";
};

export const FoldButton = React.forwardRef<HTMLButtonElement, FoldButtonProps>(
  function FoldButton({ variant = "primary", className, type = "button", ...rest }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        data-fold-component="button"
        data-variant={variant}
        className={cn("fold-btn", className)}
        {...rest}
      />
    );
  },
);

/* -------------------------------------------------------------------------- */
/* 2. FoldNav — Masthead bar with hinged navigation & edition index crease    */
/* -------------------------------------------------------------------------- */

export type FoldNavItem = {
  href: string;
  label: string;
  code?: string;
};

export type FoldNavProps = {
  brand: React.ReactNode;
  subtitle?: string;
  items: readonly FoldNavItem[];
  action?: React.ReactNode;
  /** Optional expandable index drawer folded beneath the masthead crease. */
  drawerLabel?: string;
  drawerContent?: React.ReactNode;
};

export function FoldNav({
  brand,
  subtitle,
  items,
  action,
  drawerLabel = "Sheet Index",
  drawerContent,
}: FoldNavProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [indexOpen, setIndexOpen] = React.useState(false);
  const navRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setIndexOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!mobileOpen && !indexOpen) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setMobileOpen(false);
        setIndexOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [mobileOpen, indexOpen]);

  return (
    <header
      ref={navRef}
      data-fold-component="nav"
      className="sticky top-0 z-40 border-b border-[var(--c-rule)] bg-[var(--c-ground)]/95 backdrop-blur-sm"
    >
      <div className="orihon-wrap">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 shrink-0 items-baseline gap-3">
            <a
              href="#top"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-[-0.03em] text-[var(--c-indigo)]"
            >
              {brand}
            </a>
            {subtitle && (
              <span className="orihon-meta hidden whitespace-nowrap text-[var(--c-ink-muted)] 2xl:inline">
                {subtitle}
              </span>
            )}
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
            {items.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-sm font-medium text-[var(--c-indigo)] transition-colors hover:bg-[var(--c-sheet)] xl:px-3"
              >
                {item.code && (
                  <span className="font-mono text-[0.6875rem] text-[var(--c-ink-muted)]">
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
                  variant="secondary"
                  aria-expanded={indexOpen}
                  aria-controls="fold-nav-index-drawer"
                  onClick={() => {
                    setMobileOpen(false);
                    setIndexOpen((v) => !v);
                  }}
                  className="min-h-10 whitespace-nowrap px-3 text-sm"
                >
                  <span>{drawerLabel}</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform duration-200",
                      indexOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </FoldButton>
              </div>
            )}

            {action && <div className="hidden shrink-0 sm:block">{action}</div>}

            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="fold-nav-mobile-drawer"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => {
                setIndexOpen(false);
                setMobileOpen((v) => !v);
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--c-rule)] bg-[var(--c-sheet)] text-[var(--c-indigo)] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Desktop hinged Sheet Index drawer */}
      {drawerContent && (
        <div id="fold-nav-index-drawer" className="orihon-wrap hidden lg:block">
          <Crease
            mode="hinge"
            edge="top"
            open={indexOpen}
            onOpenChange={setIndexOpen}
            draggable
            spring={{ damping: 1, response: 0.36 }}
          >
            <Sheet tone="indigo" className="mb-2 border-t-2 border-[var(--c-vermilion)] p-6">
              {drawerContent}
            </Sheet>
          </Crease>
        </div>
      )}

      {/* Mobile & tablet hinged navigation flap */}
      <div id="fold-nav-mobile-drawer" className="orihon-wrap lg:hidden">
        <Crease
          mode="hinge"
          edge="top"
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          spring={{ damping: 1, response: 0.34 }}
        >
          <Sheet tone="cream" className="mb-2 border border-[var(--c-rule)] p-4">
            <nav aria-label="Mobile" className="grid gap-1">
              {items.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 items-center justify-between border-b border-[var(--c-rule)] px-2 text-base font-medium text-[var(--c-indigo)] last:border-b-0"
                >
                  <span>{item.label}</span>
                  {item.code && (
                    <span className="orihon-meta text-[var(--c-ink-muted)]">{item.code}</span>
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

/* -------------------------------------------------------------------------- */
/* 3. FoldCard — Two-sided reversible leaf (front plan / back field notes)    */
/* -------------------------------------------------------------------------- */

export type FoldCardProps = {
  front: React.ReactNode;
  back: React.ReactNode;
  frontTone?: SheetTone;
  backTone?: SheetTone;
  frontActionLabel?: string;
  backActionLabel?: string;
  title: string;
  flipped?: boolean;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  className?: string;
};

export function FoldCard({
  front,
  back,
  frontTone = "cream",
  backTone = "celadon",
  frontActionLabel = "Turn over",
  backActionLabel = "Return to plan",
  title,
  flipped: controlledFlipped,
  defaultFlipped = false,
  onFlippedChange,
  className,
}: FoldCardProps) {
  const [internalFlipped, setInternalFlipped] = React.useState(defaultFlipped);
  const flipped = controlledFlipped ?? internalFlipped;

  const setFlipped = React.useCallback(
    (next: boolean) => {
      if (controlledFlipped === undefined) setInternalFlipped(next);
      onFlippedChange?.(next);
    },
    [controlledFlipped, onFlippedChange],
  );

  return (
    <article
      data-fold-component="card"
      data-flipped={flipped ? "true" : "false"}
      aria-label={title}
      className={cn("h-full min-w-0", className)}
    >
      <Crease
        mode="turn"
        axis="y"
        flipped={flipped}
        onFlippedChange={setFlipped}
        draggable
        className="h-full min-h-[25rem]"
      >
        <Face side="front" className="h-full">
          <Sheet
            tone={frontTone}
            className="flex h-full min-h-[25rem] flex-col justify-between p-6"
          >
            <div className="min-w-0 flex-1">{front}</div>
            <div className="fold-seam mt-5 flex items-center justify-between gap-3 pt-4">
              <span className="orihon-meta text-[var(--sheet-muted)]">
                Drag sheet or turn
              </span>
              <FoldButton
                variant="secondary"
                aria-pressed={flipped}
                aria-label={`${frontActionLabel} ${title}`}
                onClick={() => setFlipped(true)}
                className="min-h-10 px-3 text-sm"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{frontActionLabel}</span>
              </FoldButton>
            </div>
          </Sheet>
        </Face>

        <Face side="back" className="h-full">
          <Sheet
            tone={backTone}
            className="flex h-full min-h-[25rem] flex-col justify-between p-6"
          >
            <div className="min-w-0 flex-1">{back}</div>
            <div className="fold-seam mt-5 flex items-center justify-between gap-3 pt-4">
              <span className="orihon-meta text-[var(--sheet-muted)]">
                Reverse face
              </span>
              <FoldButton
                variant="indigo"
                aria-pressed={flipped}
                aria-label={`${backActionLabel} for ${title}`}
                onClick={() => setFlipped(false)}
                className="min-h-10 px-3 text-sm"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{backActionLabel}</span>
              </FoldButton>
            </div>
          </Sheet>
        </Face>
      </Crease>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. FoldAccordion — Pleated concertina rows sharing one Sheet               */
/* -------------------------------------------------------------------------- */

export type FoldAccordionItem = {
  id: string;
  code?: string;
  title: string;
  summary?: string;
  content: React.ReactNode;
};

export type FoldAccordionProps = {
  items: readonly FoldAccordionItem[];
  defaultOpenId?: string;
  allowMultiple?: boolean;
  className?: string;
};

export function FoldAccordion({
  items,
  defaultOpenId,
  allowMultiple = false,
  className,
}: FoldAccordionProps) {
  const [openIds, setOpenIds] = React.useState<string[]>(() =>
    defaultOpenId ? [defaultOpenId] : [],
  );
  const triggerRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = React.useId();

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const exists = prev.includes(id);
      if (allowMultiple) {
        return exists ? prev.filter((item) => item !== id) : [...prev, id];
      }
      return exists ? [] : [id];
    });
  };

  const onHeaderKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = -1;
    if (e.key === "ArrowDown") next = (idx + 1) % items.length;
    else if (e.key === "ArrowUp") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      triggerRefs.current[next]?.focus();
    }
  };

  return (
    <Sheet
      tone="cream"
      data-fold-component="accordion"
      className={cn("divide-y divide-[var(--c-rule)]", className)}
    >
      {items.map((item, idx) => {
        const isOpen = openIds.includes(item.id);
        const headingId = `${baseId}-head-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <div key={item.id} data-state={isOpen ? "open" : "closed"}>
            <h3>
              <button
                ref={(el) => {
                  triggerRefs.current[idx] = el;
                }}
                id={headingId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                onKeyDown={(e) => onHeaderKeyDown(e, idx)}
                className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--c-stage)]/60 sm:px-6"
              >
                <span className="flex min-w-0 items-baseline gap-3">
                  {item.code && (
                    <span className="orihon-meta shrink-0 text-[var(--c-vermilion)]">
                      {item.code}
                    </span>
                  )}
                  <span className="text-base font-semibold text-[var(--c-indigo)] sm:text-lg">
                    {item.title}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {item.summary && (
                    <span className="hidden font-mono text-xs text-[var(--c-ink-muted)] sm:inline">
                      {item.summary}
                    </span>
                  )}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4 text-[var(--c-indigo)] transition-transform duration-200",
                      isOpen && "rotate-180",
                    )}
                  />
                </span>
              </button>
            </h3>
            <Crease
              mode="hinge"
              edge="top"
              open={isOpen}
              spring={{ damping: 1, response: 0.36 }}
              creaseOpacity={0.28}
            >
              <div
                id={panelId}
                role="region"
                aria-labelledby={headingId}
                className="border-t border-[var(--c-rule)] bg-[var(--c-stage)]/45 px-5 py-5 text-[0.95rem] leading-relaxed text-[var(--c-indigo)] sm:px-6"
              >
                {item.content}
              </div>
            </Crease>
          </div>
        );
      })}
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. FoldTabs — Index paper tabs unveiling the active folded sheet           */
/* -------------------------------------------------------------------------- */

export type FoldTabItem = {
  id: string;
  code: string;
  label: string;
  panel: React.ReactNode;
};

export type FoldTabsProps = {
  label: string;
  items: readonly FoldTabItem[];
  defaultTab?: string;
  className?: string;
};

export function FoldTabs({ label, items, defaultTab, className }: FoldTabsProps) {
  const [activeId, setActiveId] = React.useState(defaultTab ?? items[0]?.id ?? "");
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = React.useId();

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      setActiveId(items[next].id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div data-fold-component="tabs" className={cn("min-w-0", className)}>
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-[var(--orihon-seam)] border-b-2 border-[var(--c-indigo)]"
      >
        {items.map((item, idx) => {
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(item.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
              className={cn(
                "relative flex min-h-12 items-baseline gap-2.5 px-4 py-2.5 text-left transition-colors sm:px-5",
                selected
                  ? "bg-[var(--c-indigo)] text-[var(--c-sheet)]"
                  : "bg-[var(--c-stage)] text-[var(--c-indigo)] hover:bg-[var(--c-sheet)]",
              )}
            >
              <span
                className={cn(
                  "orihon-meta",
                  selected ? "text-[var(--c-ochre)]" : "text-[var(--c-ink-muted)]",
                )}
              >
                {item.code}
              </span>
              <span className="text-sm font-semibold sm:text-base">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Each tab panel lives on its own Crease so switching calmly unfolds the selected leaf. */}
      <div className="mt-[var(--orihon-seam)]">
        {items.map((item) => {
          const selected = item.id === activeId;
          return (
            <Crease
              key={item.id}
              mode="hinge"
              edge="top"
              open={selected}
              spring={{ damping: 1, response: 0.28 }}
              creaseOpacity={0.24}
            >
              <div
                id={`${baseId}-panel-${item.id}`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${item.id}`}
                tabIndex={selected ? 0 : -1}
              >
                <Sheet tone="cream" padded>
                  {item.panel}
                </Sheet>
              </div>
            </Crease>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. FoldMenu — Hinged dropdown slip anchored beneath its trigger            */
/* -------------------------------------------------------------------------- */

export type FoldMenuItem = {
  id: string;
  label: string;
  detail?: string;
  onSelect: () => void;
};

export type FoldMenuProps = {
  label: string;
  items: readonly FoldMenuItem[];
  align?: "left" | "right";
  variant?: FoldButtonProps["variant"];
  className?: string;
};

export function FoldMenu({
  label,
  items,
  align = "left",
  variant = "secondary",
  className,
}: FoldMenuProps) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (open) {
        itemRefs.current[0]?.focus();
      } else {
        setOpen(true);
        requestAnimationFrame(() => itemRefs.current[0]?.focus());
      }
    }
  };

  const onItemKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      itemRefs.current[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      itemRefs.current[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[items.length - 1]?.focus();
    }
  };

  return (
    <div ref={rootRef} data-fold-component="menu" className={cn("relative inline-block", className)}>
      <FoldButton
        ref={triggerRef}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
      >
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")}
        />
      </FoldButton>

      <div
        className={cn(
          "absolute top-full z-30 mt-1 w-64",
          align === "right" ? "right-0" : "left-0",
          !open && "pointer-events-none",
        )}
      >
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          spring={{ damping: 1, response: 0.28 }}
          creaseOpacity={0.32}
        >
          <Sheet
            tone="cream"
            id={menuId}
            role="menu"
            aria-label={label}
            className="fold-overlay-scroll border border-[var(--c-indigo)] py-1 shadow-[4px_4px_0_0_var(--c-indigo)]"
          >
            {items.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                onClick={() => {
                  item.onSelect();
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                onKeyDown={(e) => onItemKeyDown(e, idx)}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm text-[var(--c-indigo)] transition-colors hover:bg-[var(--c-stage)] focus-visible:bg-[var(--c-stage)]"
              >
                <span className="font-medium">{item.label}</span>
                {item.detail && (
                  <span className="font-mono text-[0.7rem] text-[var(--c-ink-muted)]">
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

/* -------------------------------------------------------------------------- */
/* 7. FoldDialog — Unfolding letter-folio modal with focus trap & drag shut   */
/* -------------------------------------------------------------------------- */

export type FoldDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  kicker?: string;
  children: React.ReactNode;
};

export function FoldDialog({ open, onOpenChange, title, kicker, children }: FoldDialogProps) {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    if (open) {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
      const id = requestAnimationFrame(() => closeBtnRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
    if (lastFocusedRef.current) {
      lastFocusedRef.current.focus();
      lastFocusedRef.current = null;
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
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
  }, [open, onOpenChange]);

  return (
    <div
      data-fold-component="dialog"
      data-state={open ? "open" : "closed"}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 sm:p-6",
        open ? "bg-[var(--c-indigo)]/60 opacity-100" : "pointer-events-none bg-[var(--c-indigo)]/0 opacity-0",
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-2xl"
      >
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          onOpenChange={onOpenChange}
          draggable
          spring={{ damping: 1, response: 0.34 }}
          creaseOpacity={0.42}
        >
          <Sheet
            tone="cream"
            className="fold-overlay-scroll max-h-[85dvh] overflow-y-auto border-2 border-[var(--c-indigo)] shadow-[8px_8px_0_0_var(--c-indigo)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--c-rule)] bg-[var(--c-indigo)] px-6 py-5 text-[var(--c-sheet)]">
              <div className="min-w-0">
                {kicker && (
                  <p className="orihon-meta text-[var(--c-ochre)]">{kicker}</p>
                )}
                <h2 id={titleId} className="orihon-subhead mt-1">
                  {title}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                aria-label="Fold dossier shut"
                onClick={() => onOpenChange(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--c-sheet)]/30 text-[var(--c-sheet)] transition-colors hover:bg-[var(--c-vermilion)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">{children}</div>
            <div className="border-t border-[var(--c-rule)] bg-[var(--c-stage)] px-6 py-3 text-center">
              <span className="orihon-meta text-[var(--c-ink-muted)]">
                Drag sheet upward, click outside, or press Escape to fold shut
              </span>
            </div>
          </Sheet>
        </Crease>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. FoldField — Form input with unfolding validation slip beneath baseline  */
/* -------------------------------------------------------------------------- */

export type FoldFieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (ariaProps: {
    id: string;
    "aria-invalid": boolean | undefined;
    "aria-describedby": string | undefined;
    required: boolean | undefined;
  }) => React.ReactNode;
};

export function FoldField({ id, label, hint, error, required, children }: FoldFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div data-fold-component="field" data-invalid={error ? "true" : "false"} className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-[var(--c-indigo)]">
          {label}
          {required && (
            <span className="ml-1 font-mono text-xs text-[var(--c-vermilion)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint && (
          <span id={hintId} className="text-xs text-[var(--c-ink-muted)]">
            {hint}
          </span>
        )}
      </div>

      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        required,
      })}

      <Crease
        mode="hinge"
        edge="top"
        open={Boolean(error)}
        spring={{ damping: 1, response: 0.28 }}
        creaseOpacity={0.22}
      >
        <p
          id={errorId}
          role="status"
          aria-live="polite"
          className="mt-1 border-l-2 border-[var(--c-vermilion)] bg-[var(--c-vermilion)]/10 px-3 py-1.5 text-xs font-medium text-[var(--c-vermilion)]"
        >
          {error ?? ""}
        </p>
      </Crease>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. FoldSection — Scroll-driven folio arrival into the reading plane        */
/* -------------------------------------------------------------------------- */

export type FoldSectionProps = {
  id?: string;
  ariaLabelledBy?: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * Gently unfolds a section from a subtle 14° tilt down to flat 0° as it enters
 * the reading viewport, then removes its 3D transform completely so typography
 * and interaction remain flat and sharp while reading.
 */
export function FoldSection({ id, ariaLabelledBy, className, children }: FoldSectionProps) {
  const sectionRef = React.useRef<HTMLElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const paint = React.useCallback((p: number, isReduced: boolean) => {
    const inner = innerRef.current;
    if (!inner) return;
    if (isReduced || p >= 0.995) {
      inner.style.transform = "";
      inner.style.opacity = "";
      return;
    }
    // Map scroll entry 0..1 to subtle arrival angle 8deg -> 0deg, settling early so text is flat.
    const t = Math.min(1, p * 2.2);
    const angle = (1 - t) * 8;
    inner.style.transform = angle > 0.08 ? `perspective(1400px) rotateX(${angle.toFixed(2)}deg)` : "";
    inner.style.opacity = (0.78 + t * 0.22).toFixed(3);
  }, []);

  const motion = useFoldMotion({ initial: 1, onFrame: paint });

  React.useEffect(() => {
    const el = sectionRef.current;
    if (!el || reduced) return;
    return motion.bindScroll(el);
  }, [motion, reduced]);

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={ariaLabelledBy}
      data-fold-component="section"
      className={cn("scroll-mt-20", className)}
    >
      <div ref={innerRef} style={{ transformOrigin: "50% 0%" }}>
        {children}
      </div>
    </section>
  );
}
