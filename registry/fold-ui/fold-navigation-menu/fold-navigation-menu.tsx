"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { claimEscape, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { shade } from "@/registry/fold-ui/lib/fold-ui/paper";

const subscribeNever = () => () => {};
const EDGE = 12;
const CLOSE_DELAY_MS = 120;

type NavMenuCtxValue = {
  activeValue: string;
  setActiveValue: (next: string, focusContent?: boolean) => void;
  focusContentOnOpen: boolean;
  clearFocusContent: () => void;
  scheduleOpen: (value: string) => void;
  scheduleClose: () => void;
  cancelTimers: () => void;
  disabled: boolean;
  grain?: number;
  speed?: number;
  getNavEl: () => HTMLElement | null;
  registerTrigger: (value: string, node: HTMLButtonElement | null) => void;
  getTrigger: (value: string) => HTMLButtonElement | null;
  registerContent: (node: HTMLElement, active: boolean) => void;
  moveTopFocus: (current: HTMLElement, dir: 1 | -1 | "first" | "last") => void;
  closeAndRestore: (value?: string) => void;
  isTopOverlay: () => boolean;
  layerStyle?: { zIndex: number };
};

const NavMenuCtx = React.createContext<NavMenuCtxValue | null>(null);

function useNavMenuCtx(part: string): NavMenuCtxValue {
  const ctx = React.useContext(NavMenuCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldNavigationMenu`);
  return ctx;
}

type NavItemCtxValue = {
  value: string;
  open: boolean;
  triggerId: string;
  contentId: string;
};

const NavItemCtx = React.createContext<NavItemCtxValue | null>(null);

function useNavItemCtx(part: string): NavItemCtxValue {
  const ctx = React.useContext(NavItemCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldNavigationMenuItem`);
  return ctx;
}

/** Shared button/link style class for top-level navigation menu triggers and direct links. */
export function foldNavigationMenuTriggerStyle(extra?: string): string {
  return cn("fold-navmenu-trigger", extra);
}

export interface FoldNavigationMenuProps extends React.HTMLAttributes<HTMLElement> {
  /** Controlled active item value ("" when closed). */
  value?: string;
  /** Initial active item value in uncontrolled mode. */
  defaultValue?: string;
  /** Called when the active navigation panel changes. */
  onValueChange?: (value: string) => void;
  /** Hover open delay in ms when no panel is open (default 140). */
  delayDuration?: number;
  /** Disable all navigation triggers. */
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
}

/**
 * Horizontal site navigation bar whose content panels unfold as a two-sided
 * hinged paper sheet beneath the bar crease. Supports hover intent, click
 * toggle, full keyboard navigation, viewport clamping, and reduced motion.
 */
export const FoldNavigationMenu = React.forwardRef<HTMLElement, FoldNavigationMenuProps>(
  function FoldNavigationMenu(
    {
      value: controlledValue,
      defaultValue = "",
      onValueChange,
      delayDuration = 140,
      disabled = false,
      grain,
      speed,
      className,
      "aria-label": ariaLabel = "Main",
      children,
      ...props
    },
    ref,
  ) {
    const [internalValue, setInternalValue] = React.useState(defaultValue);
    const activeValue = disabled ? "" : (controlledValue ?? internalValue);
    const [focusContentOnOpen, setFocusContentOnOpen] = React.useState(false);

    const navRef = React.useRef<HTMLElement | null>(null);
    const triggersRef = React.useRef<Map<string, HTMLButtonElement>>(new Map());
    const contentNodesRef = React.useRef<Set<HTMLElement>>(new Set());
    const openTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const activeRef = React.useRef(activeValue);

    React.useLayoutEffect(() => {
      activeRef.current = activeValue;
    }, [activeValue]);

    const overlayId = React.useId();
    const isTopOverlay = useOverlayTop(overlayId, activeValue !== "");
    const layerStyle = useLayerStyle(overlayId, activeValue !== "");

    const setNavRef = React.useCallback(
      (node: HTMLElement | null) => {
        navRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const cancelTimers = React.useCallback(() => {
      clearTimeout(openTimerRef.current);
      clearTimeout(closeTimerRef.current);
    }, []);

    React.useEffect(() => cancelTimers, [cancelTimers]);

    const setActiveValue = React.useCallback(
      (next: string, focusContent = false) => {
        if (disabled && next !== "") return;
        cancelTimers();
        setFocusContentOnOpen(next !== "" && focusContent);
        if (controlledValue === undefined) setInternalValue(next);
        onValueChange?.(next);
      },
      [cancelTimers, controlledValue, disabled, onValueChange],
    );

    const clearFocusContent = React.useCallback(() => setFocusContentOnOpen(false), []);

    const scheduleOpen = React.useCallback(
      (val: string) => {
        if (disabled) return;
        cancelTimers();
        if (activeRef.current !== "") {
          setActiveValue(val, false);
          return;
        }
        openTimerRef.current = setTimeout(() => {
          setActiveValue(val, false);
        }, delayDuration);
      },
      [cancelTimers, delayDuration, disabled, setActiveValue],
    );

    const scheduleClose = React.useCallback(() => {
      cancelTimers();
      closeTimerRef.current = setTimeout(() => {
        setActiveValue("", false);
      }, CLOSE_DELAY_MS);
    }, [cancelTimers, setActiveValue]);

    const getNavEl = React.useCallback(() => navRef.current, []);

    const registerTrigger = React.useCallback((val: string, node: HTMLButtonElement | null) => {
      if (node) triggersRef.current.set(val, node);
      else triggersRef.current.delete(val);
    }, []);

    const getTrigger = React.useCallback((val: string) => triggersRef.current.get(val) ?? null, []);

    const registerContent = React.useCallback((node: HTMLElement, active: boolean) => {
      if (active) contentNodesRef.current.add(node);
      else contentNodesRef.current.delete(node);
    }, []);

    const moveTopFocus = React.useCallback((current: HTMLElement, dir: 1 | -1 | "first" | "last") => {
      const nav = navRef.current;
      if (!nav) return;
      const items = Array.from(
        nav.querySelectorAll<HTMLElement>(
          '[data-slot="navigation-menu-list"] > li > button:not([disabled]), [data-slot="navigation-menu-list"] > li > a[href]',
        ),
      );
      if (!items.length) return;
      if (dir === "first") {
        items[0]?.focus();
        return;
      }
      if (dir === "last") {
        items[items.length - 1]?.focus();
        return;
      }
      const idx = items.indexOf(current);
      const next = items[((idx < 0 ? 0 : idx + dir) + items.length) % items.length];
      next?.focus();
    }, []);

    const closeAndRestore = React.useCallback(
      (val?: string) => {
        const targetVal = val || activeRef.current;
        setActiveValue("", false);
        if (targetVal) triggersRef.current.get(targetVal)?.focus();
      },
      [setActiveValue],
    );

    React.useEffect(() => {
      if (!activeValue) return;
      const onPointerDown = (e: PointerEvent) => {
        if (!isTopOverlay()) return;
        const target = e.target as Node;
        if (navRef.current?.contains(target)) return;
        for (const node of contentNodesRef.current) {
          if (node.contains(target)) return;
        }
        setActiveValue("", false);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopOverlay() || !claimEscape(e)) return;
        closeAndRestore(activeValue);
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [activeValue, isTopOverlay, setActiveValue, closeAndRestore]);

    const ctx = React.useMemo<NavMenuCtxValue>(
      () => ({
        activeValue,
        setActiveValue,
        focusContentOnOpen,
        clearFocusContent,
        scheduleOpen,
        scheduleClose,
        cancelTimers,
        disabled,
        grain,
        speed,
        getNavEl,
        registerTrigger,
        getTrigger,
        registerContent,
        moveTopFocus,
        closeAndRestore,
        isTopOverlay,
        layerStyle,
      }),
      [
        activeValue,
        setActiveValue,
        focusContentOnOpen,
        clearFocusContent,
        scheduleOpen,
        scheduleClose,
        cancelTimers,
        disabled,
        grain,
        speed,
        getNavEl,
        registerTrigger,
        getTrigger,
        registerContent,
        moveTopFocus,
        closeAndRestore,
        isTopOverlay,
        layerStyle,
      ],
    );

    return (
      <NavMenuCtx.Provider value={ctx}>
        <nav
          ref={setNavRef}
          aria-label={ariaLabel}
          data-fold-component="navigation-menu"
          data-slot="navigation-menu"
          data-state={activeValue ? "open" : "closed"}
          data-disabled={disabled ? "true" : undefined}
          className={cn("fold-navmenu", className)}
          {...props}
        >
          {children}
        </nav>
      </NavMenuCtx.Provider>
    );
  },
);

export type FoldNavigationMenuListProps = React.HTMLAttributes<HTMLUListElement>;

export const FoldNavigationMenuList = React.forwardRef<HTMLUListElement, FoldNavigationMenuListProps>(
  function FoldNavigationMenuList({ className, ...props }, ref) {
    return <ul ref={ref} data-slot="navigation-menu-list" className={cn("fold-navmenu-list", className)} {...props} />;
  },
);

export interface FoldNavigationMenuItemProps extends React.LiHTMLAttributes<HTMLLIElement> {
  /** Unique item value (auto-generated when omitted). */
  value?: string;
}

export const FoldNavigationMenuItem = React.forwardRef<HTMLLIElement, FoldNavigationMenuItemProps>(
  function FoldNavigationMenuItem({ value, className, children, ...props }, ref) {
    const nav = useNavMenuCtx("FoldNavigationMenuItem");
    const autoId = React.useId();
    const itemValue = value ?? autoId;
    const triggerId = `${autoId}-trigger`;
    const contentId = `${autoId}-content`;
    const open = nav.activeValue === itemValue;

    const ctx = React.useMemo<NavItemCtxValue>(
      () => ({ value: itemValue, open, triggerId, contentId }),
      [itemValue, open, triggerId, contentId],
    );

    return (
      <NavItemCtx.Provider value={ctx}>
        <li
          ref={ref}
          data-slot="navigation-menu-item"
          data-state={open ? "open" : "closed"}
          className={cn("fold-navmenu-item", className)}
          {...props}
        >
          {children}
        </li>
      </NavItemCtx.Provider>
    );
  },
);

export type FoldNavigationMenuTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldNavigationMenuTrigger = React.forwardRef<HTMLButtonElement, FoldNavigationMenuTriggerProps>(
  function FoldNavigationMenuTrigger(
    { disabled = false, className, onClick, onPointerEnter, onPointerLeave, onKeyDown, children, ...props },
    ref,
  ) {
    const nav = useNavMenuCtx("FoldNavigationMenuTrigger");
    const item = useNavItemCtx("FoldNavigationMenuTrigger");
    const isDisabled = disabled || nav.disabled;
    const { registerTrigger } = nav;

    const setRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        registerTrigger(item.value, node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerTrigger, item.value, ref],
    );

    return (
      <button
        ref={setRef}
        id={item.triggerId}
        type="button"
        disabled={isDisabled}
        aria-expanded={item.open}
        aria-controls={item.contentId}
        data-slot="navigation-menu-trigger"
        data-state={item.open ? "open" : "closed"}
        className={cn("fold-navmenu-trigger", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || isDisabled) return;
          nav.setActiveValue(item.open ? "" : item.value, false);
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (isDisabled || e.pointerType === "touch") return;
          nav.scheduleOpen(item.value);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          if (e.pointerType === "touch") return;
          nav.scheduleClose();
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || isDisabled) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, -1);
          } else if (e.key === "Home") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, "first");
          } else if (e.key === "End") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, "last");
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            nav.setActiveValue(item.value, true);
          } else if (item.open && claimEscape(e)) {
            nav.setActiveValue("", false);
          }
        }}
        {...props}
      >
        <span>{children}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("fold-navmenu-chevron h-4 w-4 shrink-0", item.open && "rotate-180")}
        />
      </button>
    );
  },
);

export interface FoldNavigationMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: SheetTone;
  sideOffset?: number;
  grain?: number;
  speed?: number;
}

export const FoldNavigationMenuContent = React.forwardRef<HTMLDivElement, FoldNavigationMenuContentProps>(
  function FoldNavigationMenuContent(
    { tone = "surface", sideOffset = 6, grain, speed, className, style, onPointerEnter, onPointerLeave, onKeyDown, children, ...props },
    ref,
  ) {
    const nav = useNavMenuCtx("FoldNavigationMenuContent");
    const item = useNavItemCtx("FoldNavigationMenuContent");
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);

    const wrapRef = React.useRef<HTMLDivElement | null>(null);
    const flapRef = React.useRef<HTMLDivElement | null>(null);
    const [side, setSide] = React.useState<"bottom" | "top">("bottom");

    const effGrain = grain ?? nav.grain;
    const effSpeed = speed ?? nav.speed;
    const { registerContent, getNavEl, getTrigger, focusContentOnOpen, clearFocusContent } = nav;

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        if (wrapRef.current && wrapRef.current !== node) registerContent(wrapRef.current, false);
        wrapRef.current = node;
        if (node) registerContent(node, true);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerContent, ref],
    );

    React.useEffect(() => {
      const node = wrapRef.current;
      return () => {
        if (node) registerContent(node, false);
      };
    }, [registerContent]);

    const spring = useSpring(
      item.open ? 1 : 0,
      (p) => {
        const wrap = wrapRef.current;
        const flap = flapRef.current;
        if (!wrap || !flap) return;
        const shown = item.open || p >= 0.004;
        wrap.style.visibility = shown ? "visible" : "hidden";
        if (reduced) {
          flap.style.transform = "";
          flap.style.setProperty("--dim", "0");
          return;
        }
        const angle = (1 - clamp(p)) * 92;
        flap.style.transform = angle > 0.05 ? `rotateX(${side === "top" ? angle : -angle}deg)` : "";
        flap.style.setProperty("--dim", String(shade(angle) * 0.28));
      },
      { k: 120 * (effSpeed ?? 1) ** 2, c: 20 * (effSpeed ?? 1) },
    );

    const place = React.useCallback(() => {
      const wrap = wrapRef.current;
      const anchor = getNavEl() ?? getTrigger(item.value);
      const trigger = getTrigger(item.value);
      if (!wrap || !anchor) return;

      const anchorRect = anchor.getBoundingClientRect();
      const trigRect = trigger?.getBoundingClientRect() ?? anchorRect;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const w = wrap.offsetWidth || Math.min(480, vw - EDGE * 2);
      const h = wrap.offsetHeight || 220;

      // Center beneath trigger, clamped to viewport edges
      const desiredLeft = trigRect.left + trigRect.width / 2 - w / 2;
      const left = Math.max(EDGE, Math.min(desiredLeft, vw - w - EDGE));

      const spaceBelow = vh - anchorRect.bottom - sideOffset - EDGE;
      const spaceAbove = anchorRect.top - sideOffset - EDGE;
      const nextSide: "bottom" | "top" = spaceBelow < h && spaceAbove > spaceBelow ? "top" : "bottom";
      const top =
        nextSide === "bottom"
          ? Math.min(anchorRect.bottom + sideOffset, Math.max(EDGE, vh - h - EDGE))
          : Math.max(EDGE, anchorRect.top - sideOffset - h);

      wrap.style.left = `${Math.round(left)}px`;
      wrap.style.top = `${Math.round(top)}px`;
      setSide(nextSide);
    }, [getNavEl, getTrigger, item.value, sideOffset]);

    React.useLayoutEffect(() => {
      if (!item.open) return;
      place();
      spring.redraw();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return () => {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [item.open, place, spring]);

    React.useLayoutEffect(() => {
      if (!item.open || !focusContentOnOpen) return;
      const first = wrapRef.current?.querySelector<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      first?.focus();
      clearFocusContent();
    }, [item.open, focusContentOnOpen, clearFocusContent]);

    const panel = (
      <div
        ref={setRef}
        id={item.contentId}
        role="region"
        aria-labelledby={item.triggerId}
        data-slot="navigation-menu-content"
        data-state={item.open ? "open" : "closed"}
        data-side={side}
        inert={!item.open}
        aria-hidden={!item.open || undefined}
        className={cn("fold-navmenu-panel", !item.open && "pointer-events-none", className)}
        style={{
          ...(reduced
            ? {
                opacity: item.open ? 1 : 0,
                visibility: item.open ? "visible" : "hidden",
                transition: item.open ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms",
              }
            : { visibility: item.open ? "visible" : "hidden" }),
          ...nav.layerStyle,
          ...style,
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (e.pointerType !== "touch") nav.cancelTimers();
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          if (e.pointerType !== "touch") nav.scheduleClose();
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          // A layer opened from this panel bubbles its Escape through here.
          if (nav.isTopOverlay() && claimEscape(e)) {
            nav.closeAndRestore(item.value);
          }
        }}
        {...props}
      >
        <div ref={flapRef} data-side={side} className="fold-navmenu-flap">
          <Sheet tone={tone} grain={effGrain} className="fold-navmenu-face fold-overlay-scroll">
            {children}
          </Sheet>
          {!reduced && <i aria-hidden="true" data-side={side} className="fold-navmenu-back" />}
        </div>
      </div>
    );

    return mounted ? createPortal(panel, document.body) : panel;
  },
);

export interface FoldNavigationMenuLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Mark this link as the current page. */
  active?: boolean;
}

export const FoldNavigationMenuLink = React.forwardRef<HTMLAnchorElement, FoldNavigationMenuLinkProps>(
  function FoldNavigationMenuLink({ active = false, className, onClick, onKeyDown, ...props }, ref) {
    const nav = React.useContext(NavMenuCtx);

    return (
      <a
        ref={ref}
        data-slot="navigation-menu-link"
        data-active={active ? "true" : undefined}
        aria-current={active ? "page" : undefined}
        className={cn("fold-navmenu-link", className)}
        onClick={(e) => {
          onClick?.(e);
          nav?.setActiveValue("", false);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || !nav) return;
          // If this link sits directly in the top-level list, support horizontal arrow keys.
          const isTopLevel = e.currentTarget.parentElement?.parentElement?.getAttribute("data-slot") === "navigation-menu-list";
          if (!isTopLevel) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, -1);
          } else if (e.key === "Home") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, "first");
          } else if (e.key === "End") {
            e.preventDefault();
            nav.moveTopFocus(e.currentTarget, "last");
          }
        }}
        {...props}
      />
    );
  },
);

export type FoldNavigationMenuIndicatorProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldNavigationMenuIndicator = React.forwardRef<HTMLDivElement, FoldNavigationMenuIndicatorProps>(
  function FoldNavigationMenuIndicator({ className, ...props }, ref) {
    const nav = useNavMenuCtx("FoldNavigationMenuIndicator");
    return (
      <div
        ref={ref}
        aria-hidden="true"
        data-slot="navigation-menu-indicator"
        data-state={nav.activeValue ? "visible" : "hidden"}
        className={cn("fold-navmenu-indicator", className)}
        {...props}
      />
    );
  },
);

export type FoldNavigationMenuViewportProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldNavigationMenuViewport = React.forwardRef<HTMLDivElement, FoldNavigationMenuViewportProps>(
  function FoldNavigationMenuViewport({ className, ...props }, ref) {
    return <div ref={ref} data-slot="navigation-menu-viewport" className={cn("sr-only", className)} {...props} />;
  },
);
