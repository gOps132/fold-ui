"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { claimEscape, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import type { SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

const subscribeNever = () => () => {};
const EDGE = 8;

type FocusTarget = "first" | "last" | null;

type MenubarCtxValue = {
  activeValue: string;
  setActiveValue: (next: string, focusTarget?: FocusTarget) => void;
  focusTarget: FocusTarget;
  clearFocusTarget: () => void;
  focusedValue: string;
  setFocusedValue: (value: string) => void;
  disabled: boolean;
  loop: boolean;
  grain?: number;
  speed?: number;
  registerTrigger: (value: string, node: HTMLButtonElement | null) => void;
  getTrigger: (value: string) => HTMLButtonElement | null;
  getOrderedValues: () => string[];
  registerContent: (node: HTMLElement, active: boolean) => void;
  moveMenu: (currentValue: string, delta: number, openAndFocus: boolean) => void;
  moveToEdgeMenu: (edge: "first" | "last", openAndFocus: boolean) => void;
  closeAll: (restoreFocusTo?: string) => void;
  layerStyle?: { zIndex: number };
};

const MenubarCtx = React.createContext<MenubarCtxValue | null>(null);

function useMenubarCtx(part: string): MenubarCtxValue {
  const ctx = React.useContext(MenubarCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldMenubar`);
  return ctx;
}

type MenuCtxValue = {
  value: string;
  open: boolean;
  triggerId: string;
  contentId: string;
};

const MenuCtx = React.createContext<MenuCtxValue | null>(null);

function useMenuCtx(part: string): MenuCtxValue {
  const ctx = React.useContext(MenuCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldMenubarMenu`);
  return ctx;
}

type RadioCtxValue = {
  value: string;
  onValueChange: (value: string) => void;
};

const RadioCtx = React.createContext<RadioCtxValue | null>(null);

type SubCtxValue = {
  open: boolean;
  setOpen: (next: boolean, focusFirst?: boolean) => void;
  focusFirstOnOpen: boolean;
  clearFocusFirst: () => void;
  setSubTriggerEl: (node: HTMLButtonElement | null) => void;
  getSubTriggerEl: () => HTMLButtonElement | null;
  subMenuId: string;
};

const SubCtx = React.createContext<SubCtxValue | null>(null);

function enabledItemsIn(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled]), [role="menuitemradio"]:not([disabled])',
    ),
  );
}

export interface FoldMenubarProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Controlled active menu value ("" when all menus are closed). */
  value?: string;
  /** Initial active menu value in uncontrolled mode. */
  defaultValue?: string;
  /** Called when the active menu changes. */
  onValueChange?: (value: string) => void;
  /** Wrap keyboard navigation at the ends of the bar (default true). */
  loop?: boolean;
  /** Disable all menus in the bar. */
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
}

/**
 * Horizontal application menubar whose menus unfold beneath each trigger as
 * cascading paper leaves. Supports roving tabindex, hover-switching while
 * open, ArrowLeft/ArrowRight across top-level menus, checkboxes, radio groups,
 * and nested submenus.
 */
export const FoldMenubar = React.forwardRef<HTMLDivElement, FoldMenubarProps>(
  function FoldMenubar(
    {
      value: controlledValue,
      defaultValue = "",
      onValueChange,
      loop = true,
      disabled = false,
      grain,
      speed,
      className,
      children,
      ...props
    },
    ref,
  ) {
    const [internalValue, setInternalValue] = React.useState(defaultValue);
    const activeValue = disabled ? "" : (controlledValue ?? internalValue);
    const [focusTarget, setFocusTarget] = React.useState<FocusTarget>(null);
    const [focusedValue, setFocusedValue] = React.useState<string>("");

    const barRef = React.useRef<HTMLDivElement | null>(null);
    const triggersRef = React.useRef<Map<string, HTMLButtonElement>>(new Map());
    const contentNodesRef = React.useRef<Set<HTMLElement>>(new Set());
    const overlayId = React.useId();
    const isTopOverlay = useOverlayTop(overlayId, activeValue !== "");
    const layerStyle = useLayerStyle(overlayId, activeValue !== "");

    const setBarRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        barRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const setActiveValue = React.useCallback(
      (next: string, nextFocus: FocusTarget = null) => {
        if (disabled && next !== "") return;
        setFocusTarget(next !== "" ? nextFocus : null);
        if (next !== "") setFocusedValue(next);
        if (controlledValue === undefined) setInternalValue(next);
        onValueChange?.(next);
      },
      [controlledValue, disabled, onValueChange],
    );

    const clearFocusTarget = React.useCallback(() => setFocusTarget(null), []);

    const registerTrigger = React.useCallback((value: string, node: HTMLButtonElement | null) => {
      if (node) {
        triggersRef.current.set(value, node);
        if (!node.disabled) {
          setFocusedValue((prev) => prev || value);
        }
      } else {
        triggersRef.current.delete(value);
      }
    }, []);

    const getTrigger = React.useCallback((value: string) => triggersRef.current.get(value) ?? null, []);

    const getOrderedValues = React.useCallback(() => {
      const root = barRef.current;
      if (!root) return [];
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-slot="menubar-trigger"]'));
      return buttons
        .filter((btn) => !btn.disabled)
        .map((btn) => btn.dataset.menuValue ?? "")
        .filter(Boolean);
    }, []);

    const registerContent = React.useCallback((node: HTMLElement, active: boolean) => {
      if (active) contentNodesRef.current.add(node);
      else contentNodesRef.current.delete(node);
    }, []);

    const moveMenu = React.useCallback(
      (currentValue: string, delta: number, openAndFocus: boolean) => {
        const ordered = getOrderedValues();
        if (!ordered.length) return;
        const idx = ordered.indexOf(currentValue);
        const raw = idx < 0 ? 0 : idx + delta;
        const nextIdx = loop
          ? ((raw % ordered.length) + ordered.length) % ordered.length
          : Math.max(0, Math.min(ordered.length - 1, raw));
        const nextVal = ordered[nextIdx];
        if (!nextVal) return;
        setFocusedValue(nextVal);
        if (openAndFocus) {
          setActiveValue(nextVal, "first");
        } else {
          triggersRef.current.get(nextVal)?.focus();
        }
      },
      [getOrderedValues, loop, setActiveValue],
    );

    const moveToEdgeMenu = React.useCallback(
      (edge: "first" | "last", openAndFocus: boolean) => {
        const ordered = getOrderedValues();
        if (!ordered.length) return;
        const nextVal = edge === "first" ? ordered[0] : ordered[ordered.length - 1];
        if (!nextVal) return;
        setFocusedValue(nextVal);
        if (openAndFocus) {
          setActiveValue(nextVal, "first");
        } else {
          triggersRef.current.get(nextVal)?.focus();
        }
      },
      [getOrderedValues, setActiveValue],
    );

    const closeAll = React.useCallback(
      (restoreFocusTo?: string) => {
        const targetVal = restoreFocusTo || activeValue;
        setActiveValue("");
        if (targetVal) {
          triggersRef.current.get(targetVal)?.focus();
        }
      },
      [activeValue, setActiveValue],
    );

    React.useEffect(() => {
      if (!activeValue) return;
      const onPointerDown = (e: PointerEvent) => {
        if (!isTopOverlay()) return;
        const target = e.target as Node;
        if (barRef.current?.contains(target)) return;
        for (const node of contentNodesRef.current) {
          if (node.contains(target)) return;
        }
        setActiveValue("");
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopOverlay() || !claimEscape(e)) return;
        closeAll(activeValue);
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [activeValue, isTopOverlay, setActiveValue, closeAll]);

    const ctx = React.useMemo<MenubarCtxValue>(
      () => ({
        activeValue,
        setActiveValue,
        focusTarget,
        clearFocusTarget,
        focusedValue,
        setFocusedValue,
        disabled,
        loop,
        grain,
        speed,
        registerTrigger,
        getTrigger,
        getOrderedValues,
        registerContent,
        moveMenu,
        moveToEdgeMenu,
        closeAll,
        layerStyle,
      }),
      [
        activeValue,
        setActiveValue,
        focusTarget,
        clearFocusTarget,
        focusedValue,
        disabled,
        loop,
        grain,
        speed,
        registerTrigger,
        getTrigger,
        getOrderedValues,
        registerContent,
        moveMenu,
        moveToEdgeMenu,
        closeAll,
        layerStyle,
      ],
    );

    return (
      <MenubarCtx.Provider value={ctx}>
        <div
          ref={setBarRef}
          role="menubar"
          aria-orientation="horizontal"
          data-fold-component="menubar"
          data-slot="menubar"
          data-state={activeValue ? "open" : "closed"}
          data-disabled={disabled ? "true" : undefined}
          className={cn("fold-menubar", className)}
          {...props}
        >
          {children}
        </div>
      </MenubarCtx.Provider>
    );
  },
);

export interface FoldMenubarMenuProps {
  /** Unique value for this menu (auto-generated when omitted). */
  value?: string;
  children?: React.ReactNode;
}

export function FoldMenubarMenu({ value, children }: FoldMenubarMenuProps) {
  const bar = useMenubarCtx("FoldMenubarMenu");
  const autoId = React.useId();
  const menuValue = value ?? autoId;
  const triggerId = `${autoId}-trigger`;
  const contentId = `${autoId}-content`;
  const open = bar.activeValue === menuValue;

  const ctx = React.useMemo<MenuCtxValue>(
    () => ({ value: menuValue, open, triggerId, contentId }),
    [menuValue, open, triggerId, contentId],
  );

  return (
    <MenuCtx.Provider value={ctx}>
      <div data-slot="menubar-menu" data-state={open ? "open" : "closed"} className="relative inline-flex">
        {children}
      </div>
    </MenuCtx.Provider>
  );
}

export type FoldMenubarTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldMenubarTrigger = React.forwardRef<HTMLButtonElement, FoldMenubarTriggerProps>(
  function FoldMenubarTrigger(
    { disabled = false, className, onClick, onPointerEnter, onKeyDown, onFocus, children, ...props },
    ref,
  ) {
    const bar = useMenubarCtx("FoldMenubarTrigger");
    const menu = useMenuCtx("FoldMenubarTrigger");
    const isDisabled = disabled || bar.disabled;
    const { registerTrigger } = bar;

    const setRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        registerTrigger(menu.value, node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerTrigger, menu.value, ref],
    );

    const isTabStop = !isDisabled && (bar.focusedValue === menu.value || (!bar.focusedValue && menu.open));

    return (
      <button
        ref={setRef}
        id={menu.triggerId}
        type="button"
        role="menuitem"
        data-slot="menubar-trigger"
        data-menu-value={menu.value}
        data-state={menu.open ? "open" : "closed"}
        disabled={isDisabled}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.contentId}
        tabIndex={isTabStop ? 0 : -1}
        className={cn("fold-menubar-trigger", className)}
        onFocus={(e) => {
          onFocus?.(e);
          if (!isDisabled) bar.setFocusedValue(menu.value);
        }}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || isDisabled) return;
          if (menu.open) bar.setActiveValue("");
          else bar.setActiveValue(menu.value, null);
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (isDisabled || e.pointerType === "touch") return;
          if (bar.activeValue && bar.activeValue !== menu.value) {
            bar.setActiveValue(menu.value, null);
          }
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || isDisabled) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            bar.moveMenu(menu.value, 1, bar.activeValue !== "");
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            bar.moveMenu(menu.value, -1, bar.activeValue !== "");
          } else if (e.key === "Home") {
            e.preventDefault();
            bar.moveToEdgeMenu("first", bar.activeValue !== "");
          } else if (e.key === "End") {
            e.preventDefault();
            bar.moveToEdgeMenu("last", bar.activeValue !== "");
          } else if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            bar.setActiveValue(menu.value, "first");
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            bar.setActiveValue(menu.value, "last");
          } else if (menu.open && claimEscape(e)) {
            bar.setActiveValue("");
          }
        }}
        {...props}
      >
        {children}
      </button>
    );
  },
);

type LeafEntry = { key: string; node: React.ReactNode };

function flattenMenuLeaves(children: React.ReactNode): LeafEntry[] {
  const entries: LeafEntry[] = [];
  let pendingSep = false;
  let counter = 0;

  const visit = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (child === null || child === undefined || typeof child === "boolean") return;
      if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
        if (child.type === FoldMenubarSeparator) {
          if (entries.length > 0) pendingSep = true;
          return;
        }
        if (child.type === FoldMenubarGroup || child.type === React.Fragment) {
          visit(child.props.children);
          return;
        }
        if (child.type === FoldMenubarRadioGroup) {
          const inner = flattenMenuLeaves(child.props.children);
          inner.forEach((entry, idx) => {
            const sep = idx === 0 && pendingSep;
            if (idx === 0) pendingSep = false;
            entries.push({
              key: `rg-${counter++}-${entry.key}`,
              node: (
                <div className="fold-menubar-row">
                  {sep && <i aria-hidden="true" className="fold-menubar-sep" />}
                  {React.cloneElement(child, undefined, entry.node)}
                </div>
              ),
            });
          });
          return;
        }
      }
      const sep = pendingSep;
      pendingSep = false;
      entries.push({
        key: `leaf-${counter++}`,
        node: (
          <div className="fold-menubar-row">
            {sep && <i aria-hidden="true" className="fold-menubar-sep" />}
            {child}
          </div>
        ),
      });
    });
  };

  visit(children);
  return entries;
}

export interface FoldMenubarContentProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: "start" | "center" | "end";
  sideOffset?: number;
  tone?: SheetTone;
  grain?: number;
  speed?: number;
}

export const FoldMenubarContent = React.forwardRef<HTMLDivElement, FoldMenubarContentProps>(
  function FoldMenubarContent(
    { align = "start", sideOffset = 4, tone = "surface", grain, speed, className, style, children, onKeyDown, ...props },
    ref,
  ) {
    const bar = useMenubarCtx("FoldMenubarContent");
    const menu = useMenuCtx("FoldMenubarContent");
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const listRef = React.useRef<HTMLDivElement | null>(null);
    const leavesRef = React.useRef<Array<HTMLElement | null>>([]);
    const [dir, setDir] = React.useState<"down" | "up">("down");

    const entries = React.useMemo(() => flattenMenuLeaves(children), [children]);
    const effGrain = grain ?? bar.grain;
    const effSpeed = speed ?? bar.speed;

    const { registerContent, getTrigger, focusTarget, clearFocusTarget } = bar;

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        if (listRef.current && listRef.current !== node) registerContent(listRef.current, false);
        listRef.current = node;
        if (node) registerContent(node, true);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerContent, ref],
    );

    React.useEffect(() => {
      const node = listRef.current;
      return () => {
        if (node) registerContent(node, false);
      };
    }, [registerContent]);

    const spring = useSpring(
      menu.open ? 1 : 0,
      (p) => {
        const el = listRef.current;
        if (!el) return;
        if (reduced) {
          el.style.visibility = menu.open || p >= 0.004 ? "visible" : "hidden";
          return;
        }
        el.style.visibility = menu.open || p >= 0.004 ? "visible" : "hidden";
        unfold(leavesRef.current, entries.length, p, dir === "up" ? "up" : "down");
      },
      { k: 110 * (effSpeed ?? 1) ** 2, c: 19 * (effSpeed ?? 1) },
    );

    const place = React.useCallback(() => {
      const el = listRef.current;
      const trigger = getTrigger(menu.value);
      if (!el || !trigger) return;
      const rect = trigger.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const w = el.offsetWidth || 240;
      const h = el.offsetHeight || entries.length * 48;

      let left = rect.left;
      if (align === "center") left = rect.left + (rect.width - w) / 2;
      else if (align === "end") left = rect.right - w;
      left = Math.max(EDGE, Math.min(left, vw - w - EDGE));

      const spaceBelow = vh - rect.bottom - sideOffset - EDGE;
      const spaceAbove = rect.top - sideOffset - EDGE;
      const nextDir: "down" | "up" = spaceBelow < h && spaceAbove > spaceBelow ? "up" : "down";
      const top =
        nextDir === "down"
          ? Math.min(rect.bottom + sideOffset, Math.max(EDGE, vh - h - EDGE))
          : Math.max(EDGE, rect.top - sideOffset - h);

      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      setDir(nextDir);
    }, [align, entries.length, getTrigger, menu.value, sideOffset]);

    React.useLayoutEffect(() => {
      if (!menu.open) return;
      place();
      spring.redraw();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return () => {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [menu.open, place, spring]);

    React.useLayoutEffect(() => {
      if (!menu.open || !focusTarget) return;
      const items = enabledItemsIn(listRef.current);
      if (items.length) {
        const idx = focusTarget === "last" ? items.length - 1 : 0;
        items[idx]?.focus();
      }
      clearFocusTarget();
    }, [menu.open, focusTarget, clearFocusTarget]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented) return;
      const items = enabledItemsIn(listRef.current);
      if (!items.length) return;
      const active = document.activeElement as HTMLElement | null;
      const pos = active ? items.indexOf(active) : -1;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        items[(pos + 1 + items.length) % items.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        items[(pos - 1 + items.length) % items.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (e.key === "ArrowRight") {
        if (active?.getAttribute("aria-haspopup") === "menu") return;
        e.preventDefault();
        bar.moveMenu(menu.value, 1, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        bar.moveMenu(menu.value, -1, true);
      } else if (e.key === "Tab") {
        bar.setActiveValue("");
      }
    };

    const content = (
      <div
        ref={setRef}
        id={menu.contentId}
        role="menu"
        aria-labelledby={menu.triggerId}
        data-slot="menubar-content"
        data-tone={tone}
        data-dir={dir}
        data-open={menu.open}
        data-state={menu.open ? "open" : "closed"}
        inert={!menu.open}
        aria-hidden={!menu.open || undefined}
        className={cn("fold-menubar-list fold-overlay-scroll", !menu.open && "pointer-events-none", className)}
        style={{
          ...bar.layerStyle,
          ...foldVars(effGrain, effSpeed, { "--fold-leaves": Math.max(1, entries.length) } as React.CSSProperties),
          ...(reduced
            ? {
                opacity: menu.open ? 1 : 0,
                visibility: menu.open ? "visible" : "hidden",
                transition: menu.open ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms",
              }
            : { visibility: menu.open ? "visible" : "hidden" }),
          ...style,
        }}
        onKeyDown={handleKeyDown}
        {...props}
      >
        <Leaves dir={dir} at={leavesRef} items={entries.map((entry) => entry.node)} />
      </div>
    );

    return mounted ? createPortal(content, document.body) : content;
  },
);

export function FoldMenubarGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

export function FoldMenubarSeparator() {
  return null;
}

export interface FoldMenubarLabelProps extends React.HTMLAttributes<HTMLDivElement> {
  inset?: boolean;
}

export const FoldMenubarLabel = React.forwardRef<HTMLDivElement, FoldMenubarLabelProps>(
  function FoldMenubarLabel({ inset, className, ...props }, ref) {
    return (
      <div
        ref={ref}
        data-slot="menubar-label"
        className={cn("fold-menubar-label", inset && "pl-8", className)}
        {...props}
      />
    );
  },
);

export type FoldMenubarShortcutProps = React.HTMLAttributes<HTMLSpanElement>;

export const FoldMenubarShortcut = React.forwardRef<HTMLSpanElement, FoldMenubarShortcutProps>(
  function FoldMenubarShortcut({ className, ...props }, ref) {
    return <span ref={ref} data-slot="menubar-shortcut" className={cn("fold-menubar-shortcut", className)} {...props} />;
  },
);

export interface FoldMenubarItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  variant?: "default" | "destructive";
  inset?: boolean;
  onSelect?: () => void;
}

export const FoldMenubarItem = React.forwardRef<HTMLButtonElement, FoldMenubarItemProps>(
  function FoldMenubarItem(
    { variant = "default", inset, disabled = false, onSelect, onClick, className, children, ...props },
    ref,
  ) {
    const bar = useMenubarCtx("FoldMenubarItem");
    const menu = useMenuCtx("FoldMenubarItem");

    return (
      <button
        ref={ref}
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={disabled}
        data-slot="menubar-item"
        data-variant={variant}
        className={cn("fold-menubar-item", inset && "pl-8", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || disabled) return;
          onSelect?.();
          bar.closeAll(menu.value);
        }}
        {...props}
      >
        {children}
      </button>
    );
  },
);

export interface FoldMenubarCheckboxItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onSelect?: () => void;
}

export const FoldMenubarCheckboxItem = React.forwardRef<HTMLButtonElement, FoldMenubarCheckboxItemProps>(
  function FoldMenubarCheckboxItem(
    { checked: controlledChecked, defaultChecked = false, onCheckedChange, onSelect, disabled = false, onClick, className, children, ...props },
    ref,
  ) {
    const [internalChecked, setInternalChecked] = React.useState(defaultChecked);
    const checked = controlledChecked ?? internalChecked;

    return (
      <button
        ref={ref}
        type="button"
        role="menuitemcheckbox"
        aria-checked={checked}
        tabIndex={-1}
        disabled={disabled}
        data-slot="menubar-checkbox-item"
        className={cn("fold-menubar-item", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || disabled) return;
          const next = !checked;
          if (controlledChecked === undefined) setInternalChecked(next);
          onCheckedChange?.(next);
          onSelect?.();
        }}
        {...props}
      >
        <span aria-hidden="true" className="fold-menubar-mark">
          {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </span>
        <span className="min-w-0 flex-1 truncate">{children}</span>
      </button>
    );
  },
);

export interface FoldMenubarRadioGroupProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
}

export function FoldMenubarRadioGroup({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  children,
}: FoldMenubarRadioGroupProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const value = controlledValue ?? internalValue;

  const handleChange = React.useCallback(
    (next: string) => {
      if (controlledValue === undefined) setInternalValue(next);
      onValueChange?.(next);
    },
    [controlledValue, onValueChange],
  );

  const ctx = React.useMemo(() => ({ value, onValueChange: handleChange }), [value, handleChange]);
  return <RadioCtx.Provider value={ctx}>{children}</RadioCtx.Provider>;
}

export interface FoldMenubarRadioItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  value: string;
  onSelect?: () => void;
}

export const FoldMenubarRadioItem = React.forwardRef<HTMLButtonElement, FoldMenubarRadioItemProps>(
  function FoldMenubarRadioItem({ value, disabled = false, onSelect, onClick, className, children, ...props }, ref) {
    const radio = React.useContext(RadioCtx);
    const checked = radio?.value === value;

    return (
      <button
        ref={ref}
        type="button"
        role="menuitemradio"
        aria-checked={checked}
        tabIndex={-1}
        disabled={disabled}
        data-slot="menubar-radio-item"
        className={cn("fold-menubar-item", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || disabled) return;
          radio?.onValueChange(value);
          onSelect?.();
        }}
        {...props}
      >
        <span aria-hidden="true" className="fold-menubar-mark">
          {checked && <i className="fold-menubar-dot" />}
        </span>
        <span className="min-w-0 flex-1 truncate">{children}</span>
      </button>
    );
  },
);

export interface FoldMenubarSubProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

export function FoldMenubarSub({ open: controlledOpen, defaultOpen = false, onOpenChange, children }: FoldMenubarSubProps) {
  const menu = useMenuCtx("FoldMenubarSub");
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const [focusFirstOnOpen, setFocusFirstOnOpen] = React.useState(false);
  const subTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const subMenuId = React.useId();

  // Reset submenu when parent top-level menu closes.
  if (!menu.open && internalOpen) {
    setInternalOpen(false);
  }

  const open = menu.open && (controlledOpen ?? internalOpen);

  const setOpen = React.useCallback(
    (next: boolean, focusFirst = false) => {
      setFocusFirstOnOpen(next && focusFirst);
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  const clearFocusFirst = React.useCallback(() => setFocusFirstOnOpen(false), []);
  const setSubTriggerEl = React.useCallback((node: HTMLButtonElement | null) => {
    subTriggerRef.current = node;
  }, []);
  const getSubTriggerEl = React.useCallback(() => subTriggerRef.current, []);

  const ctx = React.useMemo<SubCtxValue>(
    () => ({ open, setOpen, focusFirstOnOpen, clearFocusFirst, setSubTriggerEl, getSubTriggerEl, subMenuId }),
    [open, setOpen, focusFirstOnOpen, clearFocusFirst, setSubTriggerEl, getSubTriggerEl, subMenuId],
  );

  return <SubCtx.Provider value={ctx}>{children}</SubCtx.Provider>;
}

export interface FoldMenubarSubTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  inset?: boolean;
}

export const FoldMenubarSubTrigger = React.forwardRef<HTMLButtonElement, FoldMenubarSubTriggerProps>(
  function FoldMenubarSubTrigger(
    { inset, disabled = false, className, onClick, onPointerEnter, onKeyDown, children, ...props },
    ref,
  ) {
    const sub = React.useContext(SubCtx);
    if (!sub) throw new Error("FoldMenubarSubTrigger must be used inside FoldMenubarSub");
    const { setSubTriggerEl } = sub;

    const setRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        setSubTriggerEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [setSubTriggerEl, ref],
    );

    return (
      <button
        ref={setRef}
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={sub.open}
        aria-controls={sub.subMenuId}
        data-slot="menubar-sub-trigger"
        className={cn("fold-menubar-item", inset && "pl-8", className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || disabled) return;
          sub.setOpen(!sub.open, false);
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (!disabled && e.pointerType !== "touch") sub.setOpen(true, false);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || disabled) return;
          if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            sub.setOpen(true, true);
          }
        }}
        {...props}
      >
        <span className="min-w-0 flex-1 truncate">{children}</span>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    );
  },
);

export interface FoldMenubarSubContentProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: SheetTone;
  grain?: number;
  speed?: number;
}

export const FoldMenubarSubContent = React.forwardRef<HTMLDivElement, FoldMenubarSubContentProps>(
  function FoldMenubarSubContent({ tone = "surface", grain, speed, className, style, children, onKeyDown, ...props }, ref) {
    const bar = useMenubarCtx("FoldMenubarSubContent");
    const sub = React.useContext(SubCtx);
    if (!sub) throw new Error("FoldMenubarSubContent must be used inside FoldMenubarSub");

    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const listRef = React.useRef<HTMLDivElement | null>(null);
    const leavesRef = React.useRef<Array<HTMLElement | null>>([]);
    const entries = React.useMemo(() => flattenMenuLeaves(children), [children]);

    const { registerContent } = bar;
    const { open, focusFirstOnOpen, clearFocusFirst, getSubTriggerEl, setOpen, subMenuId } = sub;
    const effGrain = grain ?? bar.grain;
    const effSpeed = speed ?? bar.speed;

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        if (listRef.current && listRef.current !== node) registerContent(listRef.current, false);
        listRef.current = node;
        if (node) registerContent(node, true);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerContent, ref],
    );

    React.useEffect(() => {
      const node = listRef.current;
      return () => {
        if (node) registerContent(node, false);
      };
    }, [registerContent]);

    const spring = useSpring(
      open ? 1 : 0,
      (p) => {
        const el = listRef.current;
        if (!el) return;
        el.style.visibility = open || p >= 0.004 ? "visible" : "hidden";
        if (!reduced) unfold(leavesRef.current, entries.length, p, "down");
      },
      { k: 110 * (effSpeed ?? 1) ** 2, c: 19 * (effSpeed ?? 1) },
    );

    const place = React.useCallback(() => {
      const el = listRef.current;
      const trigger = getSubTriggerEl();
      if (!el || !trigger) return;
      const rect = trigger.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const w = el.offsetWidth || 220;
      const h = el.offsetHeight || entries.length * 48;

      const rightFits = rect.right + 4 + w <= vw - EDGE;
      const left = rightFits ? rect.right + 4 : Math.max(EDGE, rect.left - w - 4);
      const top = Math.max(EDGE, Math.min(rect.top, vh - h - EDGE));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    }, [entries.length, getSubTriggerEl]);

    React.useLayoutEffect(() => {
      if (!open) return;
      place();
      spring.redraw();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return () => {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [open, place, spring]);

    React.useLayoutEffect(() => {
      if (!open || !focusFirstOnOpen) return;
      const items = enabledItemsIn(listRef.current);
      items[0]?.focus();
      clearFocusFirst();
    }, [open, focusFirstOnOpen, clearFocusFirst]);

    const content = (
      <div
        ref={setRef}
        id={subMenuId}
        role="menu"
        data-slot="menubar-sub-content"
        data-tone={tone}
        data-dir="down"
        data-open={open}
        data-state={open ? "open" : "closed"}
        inert={!open}
        aria-hidden={!open || undefined}
        className={cn("fold-menubar-list fold-overlay-scroll", !open && "pointer-events-none", className)}
        style={{
          zIndex: (bar.layerStyle?.zIndex ?? 60) + 2,
          ...foldVars(effGrain, effSpeed, { "--fold-leaves": Math.max(1, entries.length) } as React.CSSProperties),
          ...(reduced
            ? {
                opacity: open ? 1 : 0,
                visibility: open ? "visible" : "hidden",
                transition: open ? "opacity 180ms" : "opacity 180ms, visibility 0s linear 180ms",
              }
            : { visibility: open ? "visible" : "hidden" }),
          ...style,
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          const items = enabledItemsIn(listRef.current);
          const pos = items.indexOf(document.activeElement as HTMLElement);
          if (e.key === "ArrowDown") {
            e.preventDefault();
            e.stopPropagation();
            items[(pos + 1 + items.length) % items.length]?.focus();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            items[(pos - 1 + items.length) % items.length]?.focus();
          } else if (e.key === "Home") {
            e.preventDefault();
            e.stopPropagation();
            items[0]?.focus();
          } else if (e.key === "End") {
            e.preventDefault();
            e.stopPropagation();
            items[items.length - 1]?.focus();
          } else if (e.key === "ArrowLeft" || claimEscape(e)) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            getSubTriggerEl()?.focus();
          }
        }}
        {...props}
      >
        <Leaves at={leavesRef} items={entries.map((entry) => entry.node)} />
      </div>
    );

    return mounted ? createPortal(content, document.body) : content;
  },
);
