"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { PanelLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import {
  claimEscape,
  useBodyScrollLock,
  useOverlayTop,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { angleForLength, shade } from "@/registry/fold-ui/lib/fold-ui/paper";

const subscribeNever = () => () => {};
const MOBILE_QUERY = "(max-width: 767px)";
const FULL_WIDTH = 240;
const ICON_WIDTH = 56;
const PERSPECTIVE = 1100;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function subscribeMobile(cb: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMobileSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

export type FoldSidebarContextValue = {
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
  disabled: boolean;
  grain?: number;
  speed?: number;
  sidebarId: string;
  setTriggerEl: (node: HTMLButtonElement | null) => void;
  getTriggerEl: () => HTMLButtonElement | null;
};

const SidebarCtx = React.createContext<FoldSidebarContextValue | null>(null);

export function useFoldSidebar(): FoldSidebarContextValue {
  const ctx = React.useContext(SidebarCtx);
  if (!ctx) throw new Error("useFoldSidebar must be used inside FoldSidebarProvider");
  return ctx;
}

export interface FoldSidebarProviderProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Controlled desktop open state. */
  open?: boolean;
  /** Initial desktop open state in uncontrolled mode (default true). */
  defaultOpen?: boolean;
  /** Called when open state changes. */
  onOpenChange?: (open: boolean) => void;
  /** Disable toggling the sidebar. */
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
}

/**
 * Provides sidebar state, Cmd/Ctrl+B shortcut, and responsive mobile sheet
 * switching for `FoldSidebar` and its sub-components.
 */
export const FoldSidebarProvider = React.forwardRef<HTMLDivElement, FoldSidebarProviderProps>(
  function FoldSidebarProvider(
    {
      open: controlledOpen,
      defaultOpen = true,
      onOpenChange,
      disabled = false,
      grain,
      speed,
      className,
      children,
      ...props
    },
    ref,
  ) {
    const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
    const [openMobile, setOpenMobileState] = React.useState(false);
    const isMobile = React.useSyncExternalStore(subscribeMobile, getMobileSnapshot, () => false);
    const open = controlledOpen ?? internalOpen;
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const sidebarId = React.useId();

    const setOpen = React.useCallback(
      (next: boolean) => {
        if (disabled) return;
        if (controlledOpen === undefined) setInternalOpen(next);
        onOpenChange?.(next);
      },
      [controlledOpen, disabled, onOpenChange],
    );

    const setOpenMobile = React.useCallback(
      (next: boolean) => {
        if (disabled && next) return;
        setOpenMobileState(next);
      },
      [disabled],
    );

    const toggleSidebar = React.useCallback(() => {
      if (disabled) return;
      if (isMobile) setOpenMobileState((prev) => !prev);
      else setOpen(!open);
    }, [disabled, isMobile, open, setOpen]);

    React.useEffect(() => {
      if (disabled) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
          e.preventDefault();
          toggleSidebar();
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [disabled, toggleSidebar]);

    const setTriggerEl = React.useCallback((node: HTMLButtonElement | null) => {
      triggerRef.current = node;
    }, []);
    const getTriggerEl = React.useCallback(() => triggerRef.current, []);

    const activeOpen = isMobile ? openMobile : open;
    const state: "expanded" | "collapsed" = activeOpen ? "expanded" : "collapsed";

    const ctx = React.useMemo<FoldSidebarContextValue>(
      () => ({
        state,
        open,
        setOpen,
        openMobile,
        setOpenMobile,
        isMobile,
        toggleSidebar,
        disabled,
        grain,
        speed,
        sidebarId,
        setTriggerEl,
        getTriggerEl,
      }),
      [
        state,
        open,
        setOpen,
        openMobile,
        setOpenMobile,
        isMobile,
        toggleSidebar,
        disabled,
        grain,
        speed,
        sidebarId,
        setTriggerEl,
        getTriggerEl,
      ],
    );

    return (
      <SidebarCtx.Provider value={ctx}>
        <div
          ref={ref}
          data-fold-component="sidebar"
          data-slot="sidebar-wrapper"
          data-state={state}
          className={cn("fold-sidebar-wrapper", className)}
          {...props}
        >
          {children}
        </div>
      </SidebarCtx.Provider>
    );
  },
);

export interface FoldSidebarProps extends React.HTMLAttributes<HTMLElement> {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "offcanvas" | "icon" | "none";
  tone?: SheetTone;
  grain?: number;
  speed?: number;
}

/**
 * Collapsible paper sidebar. On desktop it folds cleanly along a single
 * vertical crease so the adjacent content expands with zero gap; on narrow
 * viewports it opens as a hinged modal paper sheet.
 */
export const FoldSidebar = React.forwardRef<HTMLElement, FoldSidebarProps>(
  function FoldSidebar(
    {
      side = "left",
      variant = "sidebar",
      collapsible = "offcanvas",
      tone = "surface",
      grain,
      speed,
      className,
      children,
      ...props
    },
    ref,
  ) {
    const ctx = useFoldSidebar();
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const {
      open,
      openMobile,
      setOpenMobile,
      isMobile,
      sidebarId,
      getTriggerEl,
    } = ctx;

    const effGrain = grain ?? ctx.grain;
    const effSpeed = speed ?? ctx.speed;

    const asideRef = React.useRef<HTMLElement | null>(null);
    const flapRef = React.useRef<HTMLDivElement | null>(null);
    const mobileOverlayRef = React.useRef<HTMLDivElement | null>(null);
    const mobileDialogRef = React.useRef<HTMLDivElement | null>(null);
    const mobileFlapRef = React.useRef<HTMLDivElement | null>(null);
    const mobileCloseRef = React.useRef<HTMLButtonElement | null>(null);
    const wasMobileOpenRef = React.useRef(false);

    const setAsideRef = React.useCallback(
      (node: HTMLElement | null) => {
        asideRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const desktopExpanded = collapsible === "none" ? true : open;
    const desktopState: "expanded" | "collapsed" = desktopExpanded ? "expanded" : "collapsed";
    const dataCollapsible =
      collapsible === "none" ? "none" : desktopState === "collapsed" ? collapsible : "";

    // Split FoldSidebarRail out from body children so rail remains clickable when offcanvas collapses.
    const bodyChildren: React.ReactNode[] = [];
    const railChildren: React.ReactNode[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === FoldSidebarRail) {
        railChildren.push(child);
      } else {
        bodyChildren.push(child);
      }
    });

    // Desktop single-crease horizontal fold spring.
    useSpring(
      desktopExpanded ? 1 : 0,
      (p) => {
        const aside = asideRef.current;
        const flap = flapRef.current;
        if (!aside || !flap || isMobile || collapsible === "none") return;

        const progress = clamp(p);
        if (collapsible === "icon") {
          const width = ICON_WIDTH + (FULL_WIDTH - ICON_WIDTH) * progress;
          aside.style.width = `${Math.round(width)}px`;
          flap.style.transform = "";
          flap.style.visibility = "visible";
          flap.style.opacity = "";
          flap.style.setProperty("--dim", "0");
          return;
        }

        const settledClosed = progress <= 0.004;
        const shown = settledClosed ? 0 : progress * FULL_WIDTH;
        const angle = reduced || settledClosed ? 0 : angleForLength(FULL_WIDTH, shown, PERSPECTIVE);
        aside.style.width =
          progress >= 1 - 1e-4
            ? `${FULL_WIDTH}px`
            : `${reduced ? (settledClosed ? 0 : FULL_WIDTH) : shown}px`;
        flap.style.visibility = settledClosed ? "hidden" : "visible";
        flap.style.transform =
          reduced || angle <= 0.05 ? "" : `rotateY(${side === "left" ? angle : -angle}deg)`;
        flap.style.opacity = reduced ? String(progress) : "";
        flap.style.setProperty("--dim", reduced || settledClosed ? "0" : String(shade(angle) * 0.32));
      },
      { k: 160 * (effSpeed ?? 1) ** 2, c: 24 * (effSpeed ?? 1) },
    );

    // Mobile modal sheet behavior.
    const mobileActive = isMobile && collapsible !== "none" && openMobile;
    const mobileOverlayId = `${sidebarId}-mobile`;
    useBodyScrollLock(mobileActive);
    const isTopOverlay = useOverlayTop(mobileOverlayId, mobileActive);

    const mobileSpring = useSpring(
      mobileActive ? 1 : 0,
      (p) => {
        const root = mobileOverlayRef.current;
        const flap = mobileFlapRef.current;
        if (!root || !flap) return;
        const shown = mobileActive || p >= 0.004;
        root.style.visibility = shown ? "visible" : "hidden";
        root.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${(0.42 * clamp(p)).toFixed(3)})`;
        if (reduced) {
          flap.style.transform = "";
          flap.style.setProperty("--dim", "0");
        } else {
          const angle = (1 - clamp(p)) * 92;
          flap.style.transform = angle > 0.05 ? `rotateY(${side === "left" ? -angle : angle}deg)` : "";
          flap.style.setProperty("--dim", String(shade(angle) * 0.3));
        }
      },
      { k: 105 * (effSpeed ?? 1) ** 2, c: 19 * (effSpeed ?? 1) },
    );

    React.useLayoutEffect(() => {
      if (mobileActive && mobileOverlayRef.current) {
        mobileOverlayRef.current.style.visibility = "visible";
      }
    }, [mobileActive, mounted]);

    React.useLayoutEffect(() => {
      mobileSpring.set(mobileSpring.get());
    }, [mounted, mobileSpring]);

    React.useEffect(() => {
      if (mobileActive) {
        wasMobileOpenRef.current = true;
        const frame = requestAnimationFrame(() => {
          if (mobileCloseRef.current?.isConnected) {
            mobileCloseRef.current.focus();
          } else {
            mobileDialogRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
          }
        });
        return () => cancelAnimationFrame(frame);
      }
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        const target = getTriggerEl();
        if (target?.isConnected) target.focus();
      }
    }, [mobileActive, getTriggerEl]);

    React.useEffect(() => {
      if (!mobileActive) return;
      const onKey = (e: KeyboardEvent) => {
        if (!isTopOverlay()) return;
        if (claimEscape(e)) {
          setOpenMobile(false);
          return;
        }
        if (e.key === "Tab" && mobileDialogRef.current) {
          const focusables = mobileDialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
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
    }, [mobileActive, isTopOverlay, setOpenMobile]);

    const mobileOverlay =
      isMobile && collapsible !== "none" ? (
        <div
          ref={mobileOverlayRef}
          data-slot="sidebar-mobile-overlay"
          data-state={mobileActive ? "open" : "closed"}
          data-side={side}
          aria-hidden={!mobileActive || undefined}
          inert={!mobileActive || undefined}
          className={cn("fold-sidebar-mobile-overlay", !mobileActive && "pointer-events-none")}
          style={
            reduced
              ? {
                  opacity: mobileActive ? 1 : 0,
                  visibility: mobileActive ? "visible" : "hidden",
                  transition: mobileActive ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms",
                  backgroundColor: mobileActive ? "rgb(var(--fold-shade, 22 32 42) / 0.42)" : "transparent",
                }
              : undefined
          }
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && isTopOverlay()) {
              e.preventDefault();
              setOpenMobile(false);
            }
          }}
        >
          <div
            ref={mobileDialogRef}
            id={sidebarId}
            role="dialog"
            aria-modal="true"
            aria-label="Sidebar navigation"
            tabIndex={-1}
            data-slot="sidebar-mobile"
            data-state={mobileActive ? "open" : "closed"}
            data-side={side}
            className="fold-sidebar-mobile"
          >
            <div ref={mobileFlapRef} data-side={side} className="fold-sidebar-mobile-flap">
              <Sheet tone={tone} grain={effGrain} className="fold-sidebar-face fold-overlay-scroll">
                <button
                  ref={mobileCloseRef}
                  type="button"
                  aria-label="Close sidebar"
                  onClick={() => setOpenMobile(false)}
                  className="fold-sidebar-mobile-x"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
                <div className="fold-sidebar-inner">{bodyChildren}</div>
              </Sheet>
              {!reduced && <i aria-hidden="true" className="fold-sidebar-back" />}
            </div>
          </div>
        </div>
      ) : null;

    return (
      <>
        <aside
          ref={setAsideRef}
          id={!isMobile ? sidebarId : undefined}
          aria-label="Sidebar"
          data-slot="sidebar"
          data-state={desktopState}
          data-side={side}
          data-variant={variant}
          data-mode={collapsible}
          data-collapsible={dataCollapsible}
          className={cn(
            "fold-sidebar",
            isMobile && collapsible !== "none" && "hidden",
            className,
          )}
          style={{
            perspective: `${PERSPECTIVE}px`,
            perspectiveOrigin: side === "left" ? "0% 50%" : "100% 50%",
            ...(collapsible === "offcanvas" && !desktopExpanded ? { width: 0 } : {}),
            ...(collapsible === "icon" && !desktopExpanded ? { width: `${ICON_WIDTH}px` } : {}),
          }}
          {...props}
        >
          <div
            ref={flapRef}
            data-slot="sidebar-flap"
            data-side={side}
            inert={collapsible === "offcanvas" && !desktopExpanded}
            className="fold-sidebar-flap"
            style={{
              transformOrigin: side === "left" ? "0% 50%" : "100% 50%",
              ...(collapsible === "offcanvas" && !desktopExpanded ? { visibility: "hidden" } : {}),
            }}
          >
            <Sheet tone={tone} grain={effGrain} className="fold-sidebar-face fold-overlay-scroll">
              <div className="fold-sidebar-inner">{bodyChildren}</div>
            </Sheet>
            {!reduced && collapsible === "offcanvas" && (
              <i aria-hidden="true" className="fold-sidebar-back" />
            )}
          </div>
          {railChildren}
        </aside>
        {mobileOverlay ? (mounted ? createPortal(mobileOverlay, document.body) : mobileOverlay) : null}
      </>
    );
  },
);

export type FoldSidebarTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldSidebarTrigger = React.forwardRef<HTMLButtonElement, FoldSidebarTriggerProps>(
  function FoldSidebarTrigger({ className, disabled = false, onClick, children, ...props }, ref) {
    const ctx = useFoldSidebar();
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

    const expanded = ctx.isMobile ? ctx.openMobile : ctx.open;

    return (
      <button
        ref={setRef}
        type="button"
        disabled={isDisabled}
        aria-label="Toggle sidebar"
        aria-expanded={expanded}
        aria-controls={ctx.sidebarId}
        data-slot="sidebar-trigger"
        data-state={expanded ? "open" : "closed"}
        className={cn("fold-sidebar-trigger", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || isDisabled) return;
          ctx.toggleSidebar();
        }}
        {...props}
      >
        {children ?? <PanelLeft className="h-5 w-5" aria-hidden="true" />}
      </button>
    );
  },
);

export type FoldSidebarRailProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldSidebarRail = React.forwardRef<HTMLButtonElement, FoldSidebarRailProps>(
  function FoldSidebarRail({ className, disabled = false, onClick, ...props }, ref) {
    const ctx = useFoldSidebar();
    const isDisabled = disabled || ctx.disabled;
    return (
      <button
        ref={ref}
        type="button"
        disabled={isDisabled}
        aria-label="Toggle sidebar"
        title="Toggle sidebar"
        data-slot="sidebar-rail"
        className={cn("fold-sidebar-rail", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || isDisabled) return;
          ctx.toggleSidebar();
        }}
        {...props}
      />
    );
  },
);

export type FoldSidebarInsetProps = React.HTMLAttributes<HTMLElement>;

export const FoldSidebarInset = React.forwardRef<HTMLElement, FoldSidebarInsetProps>(
  function FoldSidebarInset({ className, ...props }, ref) {
    return <main ref={ref} data-slot="sidebar-inset" className={cn("fold-sidebar-inset", className)} {...props} />;
  },
);

export type FoldSidebarHeaderProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarHeader = React.forwardRef<HTMLDivElement, FoldSidebarHeaderProps>(
  function FoldSidebarHeader({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-header" className={cn("fold-sidebar-header", className)} {...props} />;
  },
);

export type FoldSidebarFooterProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarFooter = React.forwardRef<HTMLDivElement, FoldSidebarFooterProps>(
  function FoldSidebarFooter({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-footer" className={cn("fold-sidebar-footer", className)} {...props} />;
  },
);

export type FoldSidebarContentProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarContent = React.forwardRef<HTMLDivElement, FoldSidebarContentProps>(
  function FoldSidebarContent({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-content" className={cn("fold-sidebar-content", className)} {...props} />;
  },
);

export type FoldSidebarSeparatorProps = React.HTMLAttributes<HTMLHRElement>;
export const FoldSidebarSeparator = React.forwardRef<HTMLHRElement, FoldSidebarSeparatorProps>(
  function FoldSidebarSeparator({ className, ...props }, ref) {
    return <hr ref={ref} data-slot="sidebar-separator" className={cn("fold-sidebar-sep", className)} {...props} />;
  },
);

export type FoldSidebarGroupProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarGroup = React.forwardRef<HTMLDivElement, FoldSidebarGroupProps>(
  function FoldSidebarGroup({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-group" className={cn("fold-sidebar-group", className)} {...props} />;
  },
);

export type FoldSidebarGroupLabelProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarGroupLabel = React.forwardRef<HTMLDivElement, FoldSidebarGroupLabelProps>(
  function FoldSidebarGroupLabel({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-group-label" className={cn("fold-sidebar-group-label", className)} {...props} />;
  },
);

export type FoldSidebarGroupActionProps = React.ButtonHTMLAttributes<HTMLButtonElement>;
export const FoldSidebarGroupAction = React.forwardRef<HTMLButtonElement, FoldSidebarGroupActionProps>(
  function FoldSidebarGroupAction({ className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        data-slot="sidebar-group-action"
        className={cn("fold-sidebar-group-action", className)}
        {...props}
      />
    );
  },
);

export type FoldSidebarGroupContentProps = React.HTMLAttributes<HTMLDivElement>;
export const FoldSidebarGroupContent = React.forwardRef<HTMLDivElement, FoldSidebarGroupContentProps>(
  function FoldSidebarGroupContent({ className, ...props }, ref) {
    return <div ref={ref} data-slot="sidebar-group-content" className={cn("w-full", className)} {...props} />;
  },
);

export type FoldSidebarMenuProps = React.HTMLAttributes<HTMLUListElement>;
export const FoldSidebarMenu = React.forwardRef<HTMLUListElement, FoldSidebarMenuProps>(
  function FoldSidebarMenu({ className, ...props }, ref) {
    return <ul ref={ref} data-slot="sidebar-menu" className={cn("fold-sidebar-menu", className)} {...props} />;
  },
);

export type FoldSidebarMenuItemProps = React.LiHTMLAttributes<HTMLLIElement>;
export const FoldSidebarMenuItem = React.forwardRef<HTMLLIElement, FoldSidebarMenuItemProps>(
  function FoldSidebarMenuItem({ className, ...props }, ref) {
    return <li ref={ref} data-slot="sidebar-menu-item" className={cn("fold-sidebar-menu-item", className)} {...props} />;
  },
);

export interface FoldSidebarMenuButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isActive?: boolean;
  size?: "default" | "sm" | "lg";
  tooltip?: string;
}

export const FoldSidebarMenuButton = React.forwardRef<HTMLButtonElement, FoldSidebarMenuButtonProps>(
  function FoldSidebarMenuButton({ isActive = false, size = "default", tooltip, className, title, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        title={title ?? tooltip}
        aria-current={isActive ? "page" : undefined}
        data-slot="sidebar-menu-button"
        data-active={isActive ? "true" : undefined}
        data-size={size}
        className={cn("fold-sidebar-btn", className)}
        {...props}
      />
    );
  },
);

export type FoldSidebarMenuActionProps = React.ButtonHTMLAttributes<HTMLButtonElement>;
export const FoldSidebarMenuAction = React.forwardRef<HTMLButtonElement, FoldSidebarMenuActionProps>(
  function FoldSidebarMenuAction({ className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        data-slot="sidebar-menu-action"
        className={cn("fold-sidebar-menu-action", className)}
        {...props}
      />
    );
  },
);

export type FoldSidebarMenuBadgeProps = React.HTMLAttributes<HTMLSpanElement>;
export const FoldSidebarMenuBadge = React.forwardRef<HTMLSpanElement, FoldSidebarMenuBadgeProps>(
  function FoldSidebarMenuBadge({ className, ...props }, ref) {
    return <span ref={ref} data-slot="sidebar-menu-badge" className={cn("fold-sidebar-badge", className)} {...props} />;
  },
);

export type FoldSidebarMenuSubProps = React.HTMLAttributes<HTMLUListElement>;
export const FoldSidebarMenuSub = React.forwardRef<HTMLUListElement, FoldSidebarMenuSubProps>(
  function FoldSidebarMenuSub({ className, ...props }, ref) {
    return <ul ref={ref} data-slot="sidebar-menu-sub" className={cn("fold-sidebar-sub", className)} {...props} />;
  },
);

export type FoldSidebarMenuSubItemProps = React.LiHTMLAttributes<HTMLLIElement>;
export const FoldSidebarMenuSubItem = React.forwardRef<HTMLLIElement, FoldSidebarMenuSubItemProps>(
  function FoldSidebarMenuSubItem({ className, ...props }, ref) {
    return <li ref={ref} data-slot="sidebar-menu-sub-item" className={cn("relative", className)} {...props} />;
  },
);

export interface FoldSidebarMenuSubButtonProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  isActive?: boolean;
}

export const FoldSidebarMenuSubButton = React.forwardRef<HTMLAnchorElement, FoldSidebarMenuSubButtonProps>(
  function FoldSidebarMenuSubButton({ isActive = false, className, ...props }, ref) {
    return (
      <a
        ref={ref}
        aria-current={isActive ? "page" : undefined}
        data-slot="sidebar-menu-sub-button"
        data-active={isActive ? "true" : undefined}
        className={cn("fold-sidebar-sub-btn", className)}
        {...props}
      />
    );
  },
);
