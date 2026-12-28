"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { claimEscape, readCssSpeed, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

const subscribeNever = () => () => {};
const EDGE = 12;
const LEAF_PX = 48;

type BreadcrumbCtxValue = {
  grain?: number;
  speed?: number;
};

const BreadcrumbCtx = React.createContext<BreadcrumbCtxValue>({});

export type FoldBreadcrumbProps = React.ComponentPropsWithoutRef<"nav"> & {
  /** Paper fibre grain opacity (0 to 1) for any unfolding ellipsis menu. */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4) for any unfolding ellipsis menu. */
  speed?: number;
};

/**
 * Paper trail showing the current path, with square creases and an optional
 * unfolding ellipsis menu for collapsed ancestor links.
 */
export const FoldBreadcrumb = React.forwardRef<HTMLElement, FoldBreadcrumbProps>(
  function FoldBreadcrumb({ className, grain, speed, style, children, ...props }, ref) {
    const ctx = React.useMemo(() => ({ grain, speed }), [grain, speed]);
    return (
      <BreadcrumbCtx.Provider value={ctx}>
        <nav
          ref={ref}
          aria-label="Breadcrumb"
          data-slot="breadcrumb"
          data-fold-component="breadcrumb"
          className={cn("fold-crumb", className)}
          style={{ ...foldVars(grain, speed), ...style }}
          {...props}
        >
          {children}
        </nav>
      </BreadcrumbCtx.Provider>
    );
  },
);

export type FoldBreadcrumbListProps = React.ComponentPropsWithoutRef<"ol">;

export const FoldBreadcrumbList = React.forwardRef<HTMLOListElement, FoldBreadcrumbListProps>(
  function FoldBreadcrumbList({ className, ...props }, ref) {
    return (
      <ol
        ref={ref}
        data-slot="breadcrumb-list"
        className={cn("fold-crumb-list", className)}
        {...props}
      />
    );
  },
);

export type FoldBreadcrumbItemProps = React.ComponentPropsWithoutRef<"li">;

export const FoldBreadcrumbItem = React.forwardRef<HTMLLIElement, FoldBreadcrumbItemProps>(
  function FoldBreadcrumbItem({ className, ...props }, ref) {
    return (
      <li
        ref={ref}
        data-slot="breadcrumb-item"
        className={cn("fold-crumb-item", className)}
        {...props}
      />
    );
  },
);

export type FoldBreadcrumbLinkProps = React.ComponentPropsWithoutRef<"a"> & {
  disabled?: boolean;
};

export const FoldBreadcrumbLink = React.forwardRef<HTMLAnchorElement, FoldBreadcrumbLinkProps>(
  function FoldBreadcrumbLink({ className, disabled = false, onClick, tabIndex, ...props }, ref) {
    return (
      <a
        ref={ref}
        data-slot="breadcrumb-link"
        data-disabled={disabled ? "true" : undefined}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : tabIndex}
        className={cn("fold-crumb-link", className)}
        onClick={(e) => {
          if (disabled) {
            e.preventDefault();
            return;
          }
          onClick?.(e);
        }}
        {...props}
      />
    );
  },
);

export type FoldBreadcrumbPageProps = React.ComponentPropsWithoutRef<"span">;

export const FoldBreadcrumbPage = React.forwardRef<HTMLSpanElement, FoldBreadcrumbPageProps>(
  function FoldBreadcrumbPage({ className, ...props }, ref) {
    return (
      <span
        ref={ref}
        role="link"
        aria-disabled="true"
        aria-current="page"
        data-slot="breadcrumb-page"
        className={cn("fold-crumb-page", className)}
        {...props}
      />
    );
  },
);

export type FoldBreadcrumbSeparatorProps = React.ComponentPropsWithoutRef<"li">;

export const FoldBreadcrumbSeparator = React.forwardRef<HTMLLIElement, FoldBreadcrumbSeparatorProps>(
  function FoldBreadcrumbSeparator({ className, children, ...props }, ref) {
    return (
      <li
        ref={ref}
        role="presentation"
        aria-hidden="true"
        data-slot="breadcrumb-separator"
        className={cn("fold-crumb-sep", className)}
        {...props}
      >
        {children ?? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
      </li>
    );
  },
);

export type FoldBreadcrumbEllipsisItem = {
  label: React.ReactNode;
  href?: string;
  disabled?: boolean;
  onSelect?: () => void;
};

export type FoldBreadcrumbEllipsisProps = Omit<React.HTMLAttributes<HTMLElement>, "children"> & {
  /** Collapsed ancestors. When omitted, renders a static ellipsis marker. */
  items?: FoldBreadcrumbEllipsisItem[];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Accessible name for the interactive ellipsis trigger. */
  label?: string;
  grain?: number;
  speed?: number;
};

function enabledItems(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]')).filter(
    (el) => el.getAttribute("aria-disabled") !== "true" && !(el as HTMLButtonElement).disabled,
  );
}

export const FoldBreadcrumbEllipsis = React.forwardRef<HTMLElement, FoldBreadcrumbEllipsisProps>(
  function FoldBreadcrumbEllipsis(
    {
      items,
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      disabled = false,
      label = "Show collapsed pages",
      grain: propGrain,
      speed: propSpeed,
      className,
      style,
      ...props
    },
    ref,
  ) {
    const parent = React.useContext(BreadcrumbCtx);
    const grain = propGrain ?? parent.grain;
    const speed = propSpeed ?? parent.speed;
    const interactive = Boolean(items && items.length > 0);
    const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
    const [dir, setDir] = React.useState<"down" | "up">("down");
    const open = interactive && !disabled ? (controlledOpen ?? internalOpen) : false;

    const btnRef = React.useRef<HTMLButtonElement | null>(null);
    const panelRef = React.useRef<HTMLDivElement | null>(null);
    const leavesRef = React.useRef<(HTMLElement | null)[]>([]);
    const pendingFocusRef = React.useRef<"first" | "last" | null>(null);
    const menuId = React.useId();
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const isTopOverlay = useOverlayTop(menuId, open);
    const layerStyle = useLayerStyle(menuId, open);

    const setOpen = React.useCallback(
      (next: boolean, focusTarget: "first" | "last" | null = null) => {
        if (disabled && next) return;
        pendingFocusRef.current = next ? focusTarget : null;
        if (controlledOpen === undefined) setInternalOpen(next);
        onOpenChange?.(next);
      },
      [controlledOpen, disabled, onOpenChange],
    );

    const close = React.useCallback(
      (restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus) btnRef.current?.focus();
      },
      [setOpen],
    );

    const positionPanel = React.useCallback(() => {
      const btn = btnRef.current;
      const panel = panelRef.current;
      if (!btn || !panel) return;
      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const count = items?.length ?? 1;
      const panelWidth = Math.min(232, Math.max(160, vw - EDGE * 2));
      const panelHeight = count * LEAF_PX;
      const spaceBelow = vh - rect.bottom - EDGE;
      const spaceAbove = rect.top - EDGE;
      const nextDir: "down" | "up" = spaceBelow < panelHeight && spaceAbove > spaceBelow ? "up" : "down";
      const left = Math.max(EDGE, Math.min(rect.left, vw - panelWidth - EDGE));
      const top =
        nextDir === "down"
          ? Math.min(rect.bottom + 4, Math.max(EDGE, vh - panelHeight - EDGE))
          : Math.max(EDGE, rect.top - panelHeight - 4);
      panel.dataset.dir = nextDir;
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      setDir(nextDir);
    }, [items?.length]);

    React.useLayoutEffect(() => {
      if (!open) return;
      positionPanel();
      const onMove = () => positionPanel();
      window.addEventListener("resize", onMove);
      window.addEventListener("scroll", onMove, true);
      return () => {
        window.removeEventListener("resize", onMove);
        window.removeEventListener("scroll", onMove, true);
      };
    }, [open, positionPanel]);

    const focusMenuItem = React.useCallback((target: "first" | "last") => {
      const list = enabledItems(panelRef.current);
      if (!list.length) return;
      const el = target === "last" ? list[list.length - 1] : list[0];
      el?.focus();
    }, []);

    React.useEffect(() => {
      if (!open || !pendingFocusRef.current) return;
      const target = pendingFocusRef.current;
      pendingFocusRef.current = null;
      focusMenuItem(target);
    }, [open, focusMenuItem]);

    React.useEffect(() => {
      if (!open) return;
      const onPointerDown = (e: Event) => {
        const target = e.target as Node | null;
        if (!target) return;
        if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
        close(false);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopOverlay() || !claimEscape(e)) return;
        e.stopPropagation();
        close(true);
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown, true);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("keydown", onKeyDown, true);
      };
    }, [open, close, isTopOverlay]);

    const effSpeed = speed ?? readCssSpeed(panelRef.current);
    const leafCount = items?.length ?? 0;

    useSpring(
      open ? 1 : 0,
      (p) => {
        const el = panelRef.current;
        if (!el || !leafCount) return;
        const dir = el.dataset.dir === "up" ? "up" : "down";
        if (reduced) {
          for (let i = 0; i < leafCount; i++) {
            const leaf = leavesRef.current[i];
            if (!leaf) continue;
            leaf.style.transform = "";
            leaf.style.setProperty("--dim", "0");
            leaf.style.visibility = open ? "visible" : "hidden";
          }
          return;
        }
        el.style.visibility = p >= 0.004 ? "visible" : "hidden";
        el.style.pointerEvents = open ? "auto" : "none";
        unfold(leavesRef.current, leafCount, p, dir);
      },
      { k: 110 * (effSpeed ?? 1) ** 2, c: 19 * (effSpeed ?? 1) },
    );

    const setButtonRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        btnRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const setSpanRef = React.useCallback(
      (node: HTMLSpanElement | null) => {
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    if (!interactive) {
      return (
        <span
          ref={setSpanRef}
          role="presentation"
          aria-hidden="true"
          data-slot="breadcrumb-ellipsis"
          className={cn("fold-crumb-ellipsis", className)}
          style={style}
          {...(props as React.HTMLAttributes<HTMLSpanElement>)}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">More</span>
        </span>
      );
    }

    const onButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (open) focusMenuItem("first");
        else setOpen(true, "first");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (open) focusMenuItem("last");
        else setOpen(true, "last");
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (open) close(true);
        else setOpen(true, "first");
      } else if (open && claimEscape(e)) {
        close(true);
      }
      props.onKeyDown?.(e);
    };

    const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const list = enabledItems(panelRef.current);
      if (!list.length) return;
      const idx = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        list[(idx + 1 + list.length) % list.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        list[(idx - 1 + list.length) % list.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        list[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        list[list.length - 1]?.focus();
      } else if (e.key === "Tab") {
        close(false);
      } else if (claimEscape(e)) {
        e.stopPropagation();
        close(true);
      }
    };

    const portalStyle: React.CSSProperties = {
      ...foldVars(grain, speed),
      ["--fold-leaves" as string]: leafCount,
      ...layerStyle,
      ...(reduced
        ? {
            opacity: open ? 1 : 0,
            visibility: open ? "visible" : "hidden",
            pointerEvents: open ? "auto" : "none",
            transition: open
              ? "opacity 180ms ease"
              : "opacity 180ms ease, visibility 0s linear 180ms",
          }
        : {
            visibility: open ? "visible" : "hidden",
            pointerEvents: open ? "auto" : "none",
          }),
    };

    const menuNode = mounted
      ? createPortal(
          <div
            ref={panelRef}
            id={menuId}
            role="menu"
            aria-label={label}
            aria-hidden={open ? undefined : true}
            data-slot="breadcrumb-ellipsis-menu"
            data-fold-component="breadcrumb-menu"
            data-open={open ? "true" : "false"}
            data-dir={dir}
            className="fold-crumb-menu"
            style={portalStyle}
            onKeyDown={onMenuKeyDown}
          >
            <Leaves
              dir={dir}
              at={leavesRef}
              items={(items ?? []).map((item, i) => {
                const isDisabled = Boolean(item.disabled);
                const activate = () => {
                  if (isDisabled) return;
                  item.onSelect?.();
                  close(true);
                };
                if (item.href && !isDisabled) {
                  return (
                    <a
                      key={i}
                      href={item.href}
                      role="menuitem"
                      tabIndex={-1}
                      className="fold-crumb-menu-item"
                      onClick={(e) => {
                        if (item.onSelect) {
                          e.preventDefault();
                        }
                        activate();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          activate();
                        }
                      }}
                    >
                      {item.label}
                    </a>
                  );
                }
                return (
                  <button
                    key={i}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    disabled={isDisabled}
                    aria-disabled={isDisabled || undefined}
                    className="fold-crumb-menu-item"
                    onClick={activate}
                  >
                    {item.label}
                  </button>
                );
              })}
            />
          </div>,
          document.body,
        )
      : null;

    return (
      <>
        <button
          ref={setButtonRef}
          type="button"
          data-slot="breadcrumb-ellipsis"
          data-state={open ? "open" : "closed"}
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          disabled={disabled}
          className={cn("fold-crumb-ellipsis fold-crumb-ellipsis-btn", className)}
          style={style}
          {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
          onClick={(e) => {
            if (!disabled) setOpen(!open, null);
            props.onClick?.(e);
          }}
          onKeyDown={onButtonKeyDown}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
        {menuNode}
      </>
    );
  },
);
