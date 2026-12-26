"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { claimEscape, readCssSpeed, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import type { SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

const subscribeNever = () => () => {};
const EDGE = 12;
const LONG_PRESS_MS = 480;

type Point = { x: number; y: number };

type ContextMenuCtxValue = {
  open: boolean;
  setOpen: (next: boolean, point?: Point, focusFirst?: boolean) => void;
  point: Point;
  focusFirstOnOpen: boolean;
  clearFocusFirst: () => void;
  disabled: boolean;
  grain?: number;
  speed?: number;
  menuId: string;
  triggerId: string;
  setTriggerEl: (node: HTMLDivElement | null) => void;
  getTriggerEl: () => HTMLDivElement | null;
  setContentEl: (node: HTMLDivElement | null) => void;
  getContentEl: () => HTMLDivElement | null;
  registerSubContent: (node: HTMLElement, active: boolean) => void;
  closeAll: (restoreFocus?: boolean) => void;
  layerStyle?: { zIndex: number };
};

const ContextMenuCtx = React.createContext<ContextMenuCtxValue | null>(null);

function useContextMenuCtx(part: string): ContextMenuCtxValue {
  const ctx = React.useContext(ContextMenuCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldContextMenu`);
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

export type FoldContextMenuProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
  children?: React.ReactNode;
};

/**
 * Right-click or Shift+F10 menu that unfolds as cascading paper leaves from
 * the pointer or trigger. Supports checkbox items, radio groups, submenus,
 * controlled and uncontrolled state, and viewport clamping on resize.
 */
export const FoldContextMenu = React.forwardRef<HTMLDivElement, FoldContextMenuProps>(
  function FoldContextMenu(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      disabled = false,
      grain,
      speed,
      className,
      children,
    },
    ref,
  ) {
    const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
    const open = disabled ? false : (controlledOpen ?? internalOpen);
    const [point, setPoint] = React.useState<Point>({ x: EDGE, y: EDGE });
    const [focusFirstOnOpen, setFocusFirstOnOpen] = React.useState(false);

    const triggerRef = React.useRef<HTMLDivElement | null>(null);
    const contentRef = React.useRef<HTMLDivElement | null>(null);
    const subContentRefs = React.useRef<Set<HTMLElement>>(new Set());
    const menuId = React.useId();
    const triggerId = React.useId();
    const isTopOverlay = useOverlayTop(menuId, open);
    const layerStyle = useLayerStyle(menuId, open);

    const setOpen = React.useCallback(
      (next: boolean, at?: Point, focusFirst = false) => {
        if (disabled && next) return;
        if (at) setPoint(at);
        setFocusFirstOnOpen(next && focusFirst);
        if (controlledOpen === undefined) setInternalOpen(next);
        onOpenChange?.(next);
      },
      [controlledOpen, disabled, onOpenChange],
    );

    const closeAll = React.useCallback(
      (restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus) triggerRef.current?.focus();
      },
      [setOpen],
    );

    const clearFocusFirst = React.useCallback(() => setFocusFirstOnOpen(false), []);
    const setTriggerEl = React.useCallback((node: HTMLDivElement | null) => {
      triggerRef.current = node;
    }, []);
    const getTriggerEl = React.useCallback(() => triggerRef.current, []);
    const setContentEl = React.useCallback((node: HTMLDivElement | null) => {
      contentRef.current = node;
    }, []);
    const getContentEl = React.useCallback(() => contentRef.current, []);
    const registerSubContent = React.useCallback((node: HTMLElement, active: boolean) => {
      if (active) subContentRefs.current.add(node);
      else subContentRefs.current.delete(node);
    }, []);

    React.useEffect(() => {
      if (!open) return;
      const onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        if (contentRef.current?.contains(target)) return;
        for (const sub of subContentRefs.current) {
          if (sub.contains(target)) return;
        }
        setOpen(false);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopOverlay() || !claimEscape(e)) return;
        closeAll(true);
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [open, isTopOverlay, setOpen, closeAll]);

    const ctx = React.useMemo<ContextMenuCtxValue>(
      () => ({
        open,
        setOpen,
        point,
        focusFirstOnOpen,
        clearFocusFirst,
        disabled,
        grain,
        speed,
        menuId,
        triggerId,
        setTriggerEl,
        getTriggerEl,
        setContentEl,
        getContentEl,
        registerSubContent,
        closeAll,
        layerStyle,
      }),
      [
        open,
        setOpen,
        point,
        focusFirstOnOpen,
        clearFocusFirst,
        disabled,
        grain,
        speed,
        menuId,
        triggerId,
        setTriggerEl,
        getTriggerEl,
        setContentEl,
        getContentEl,
        registerSubContent,
        closeAll,
        layerStyle,
      ],
    );

    return (
      <ContextMenuCtx.Provider value={ctx}>
        <div
          ref={ref}
          data-fold-component="context-menu"
          data-state={open ? "open" : "closed"}
          className={cn("inline-block", className)}
        >
          {children}
        </div>
      </ContextMenuCtx.Provider>
    );
  },
);

export interface FoldContextMenuTriggerProps extends React.HTMLAttributes<HTMLDivElement> {
  disabled?: boolean;
}

export const FoldContextMenuTrigger = React.forwardRef<HTMLDivElement, FoldContextMenuTriggerProps>(
  function FoldContextMenuTrigger(
    { disabled = false, className, onContextMenu, onKeyDown, onPointerDown, onPointerUp, onPointerCancel, onPointerMove, children, ...props },
    ref,
  ) {
    const ctx = useContextMenuCtx("FoldContextMenuTrigger");
    const isDisabled = disabled || ctx.disabled;
    const pressTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const pressStart = React.useRef<Point | null>(null);

    const { setTriggerEl, getTriggerEl } = ctx;
    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        setTriggerEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [setTriggerEl, ref],
    );

    const clearPress = React.useCallback(() => {
      clearTimeout(pressTimer.current);
      pressStart.current = null;
    }, []);

    React.useEffect(() => clearPress, [clearPress]);

    const openAtTrigger = (focusFirst: boolean) => {
      const rect = getTriggerEl()?.getBoundingClientRect();
      const x = rect ? rect.left + Math.min(24, rect.width / 2) : EDGE;
      const y = rect ? rect.top + Math.min(24, rect.height / 2) : EDGE;
      ctx.setOpen(true, { x, y }, focusFirst);
    };

    return (
      <div
        ref={setRef}
        id={ctx.triggerId}
        data-slot="context-menu-trigger"
        data-state={ctx.open ? "open" : "closed"}
        data-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : 0}
        aria-haspopup="menu"
        aria-expanded={ctx.open}
        aria-controls={ctx.open ? ctx.menuId : undefined}
        aria-disabled={isDisabled || undefined}
        className={cn("fold-ctx-trigger", className)}
        onContextMenu={(e) => {
          onContextMenu?.(e);
          if (e.defaultPrevented || isDisabled) return;
          e.preventDefault();
          ctx.setOpen(true, { x: e.clientX, y: e.clientY }, false);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || isDisabled) return;
          if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
            e.preventDefault();
            openAtTrigger(true);
          }
        }}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          if (isDisabled || e.pointerType !== "touch") return;
          const pt = { x: e.clientX, y: e.clientY };
          pressStart.current = pt;
          pressTimer.current = setTimeout(() => {
            ctx.setOpen(true, pt, false);
            pressStart.current = null;
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          if (!pressStart.current) return;
          if (Math.hypot(e.clientX - pressStart.current.x, e.clientY - pressStart.current.y) > 10) {
            clearPress();
          }
        }}
        onPointerUp={(e) => {
          onPointerUp?.(e);
          clearPress();
        }}
        onPointerCancel={(e) => {
          onPointerCancel?.(e);
          clearPress();
        }}
        {...props}
      >
        {children}
      </div>
    );
  },
);

export type FoldContextMenuGroupProps = React.HTMLAttributes<HTMLDivElement>;
export function FoldContextMenuGroup({ children }: FoldContextMenuGroupProps) {
  return <>{children}</>;
}
FoldContextMenuGroup.displayName = "FoldContextMenuGroup";

export type FoldContextMenuRadioGroupProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
};

export function FoldContextMenuRadioGroup({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  children,
}: FoldContextMenuRadioGroupProps) {
  const [internal, setInternal] = React.useState(defaultValue);
  const value = controlledValue ?? internal;
  const handleChange = React.useCallback(
    (next: string) => {
      if (controlledValue === undefined) setInternal(next);
      onValueChange?.(next);
    },
    [controlledValue, onValueChange],
  );
  return <RadioCtx.Provider value={{ value, onValueChange: handleChange }}>{children}</RadioCtx.Provider>;
}
FoldContextMenuRadioGroup.displayName = "FoldContextMenuRadioGroup";

export type FoldContextMenuSeparatorProps = React.HTMLAttributes<HTMLDivElement>;
export function FoldContextMenuSeparator({ className, ...props }: FoldContextMenuSeparatorProps) {
  return <div role="separator" data-slot="context-menu-separator" className={cn("fold-ctx-sep", className)} {...props} />;
}
FoldContextMenuSeparator.displayName = "FoldContextMenuSeparator";

export type FoldContextMenuLabelProps = React.HTMLAttributes<HTMLDivElement> & {
  inset?: boolean;
};
export const FoldContextMenuLabel = React.forwardRef<HTMLDivElement, FoldContextMenuLabelProps>(
  function FoldContextMenuLabel({ inset, className, children, ...props }, ref) {
    return (
      <div
        ref={ref}
        data-slot="context-menu-label"
        data-inset={inset || undefined}
        className={cn("fold-ctx-label", inset && "pl-9", className)}
        {...props}
      >
        {children}
      </div>
    );
  },
);
FoldContextMenuLabel.displayName = "FoldContextMenuLabel";

export type FoldContextMenuShortcutProps = React.HTMLAttributes<HTMLSpanElement>;
export function FoldContextMenuShortcut({ className, ...props }: FoldContextMenuShortcutProps) {
  return <span data-slot="context-menu-shortcut" className={cn("fold-ctx-shortcut", className)} {...props} />;
}
FoldContextMenuShortcut.displayName = "FoldContextMenuShortcut";

function moveFocusInMenu(menu: HTMLElement | null, current: HTMLElement, key: string) {
  if (!menu) return false;
  const items = Array.from(
    menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([aria-disabled="true"]):not(:disabled), [role="menuitemcheckbox"]:not([aria-disabled="true"]):not(:disabled), [role="menuitemradio"]:not([aria-disabled="true"]):not(:disabled)',
    ),
  );
  if (!items.length) return false;
  const idx = items.indexOf(current);
  if (key === "ArrowDown") {
    items[(idx + 1) % items.length]?.focus();
    return true;
  }
  if (key === "ArrowUp") {
    items[(idx - 1 + items.length) % items.length]?.focus();
    return true;
  }
  if (key === "Home") {
    items[0]?.focus();
    return true;
  }
  if (key === "End") {
    items[items.length - 1]?.focus();
    return true;
  }
  return false;
}

function focusFirstEnabled(menu: HTMLElement | null) {
  const first = menu?.querySelector<HTMLElement>(
    '[role="menuitem"]:not([aria-disabled="true"]):not(:disabled), [role="menuitemcheckbox"]:not([aria-disabled="true"]):not(:disabled), [role="menuitemradio"]:not([aria-disabled="true"]):not(:disabled)',
  );
  first?.focus();
}

export interface FoldContextMenuItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  inset?: boolean;
  variant?: "default" | "destructive";
  onSelect?: () => void;
}

export const FoldContextMenuItem = React.forwardRef<HTMLButtonElement, FoldContextMenuItemProps>(
  function FoldContextMenuItem(
    { inset, variant = "default", disabled, onSelect, onClick, onKeyDown, className, children, ...props },
    ref,
  ) {
    const ctx = useContextMenuCtx("FoldContextMenuItem");
    const sub = React.useContext(SubCtx);

    const activate = () => {
      if (disabled) return;
      onSelect?.();
      sub?.setOpen(false);
      ctx.closeAll(true);
    };

    return (
      <button
        ref={ref}
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        data-slot="context-menu-item"
        data-variant={variant}
        data-inset={inset || undefined}
        className={cn("fold-ctx-item", inset && "pl-9", className)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) activate();
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (moveFocusInMenu(e.currentTarget.closest('[role="menu"]'), e.currentTarget, e.key)) {
            e.preventDefault();
          } else if (e.key === "ArrowLeft" && sub) {
            e.preventDefault();
            sub.setOpen(false);
            sub.getSubTriggerEl()?.focus();
          } else if (e.key === "Tab") {
            ctx.closeAll(false);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            activate();
          }
        }}
        {...props}
      >
        {children}
      </button>
    );
  },
);
FoldContextMenuItem.displayName = "FoldContextMenuItem";

export interface FoldContextMenuCheckboxItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onSelect?: () => void;
}

export const FoldContextMenuCheckboxItem = React.forwardRef<HTMLButtonElement, FoldContextMenuCheckboxItemProps>(
  function FoldContextMenuCheckboxItem(
    { checked = false, onCheckedChange, disabled, onSelect, onClick, onKeyDown, className, children, ...props },
    ref,
  ) {
    const ctx = useContextMenuCtx("FoldContextMenuCheckboxItem");
    const sub = React.useContext(SubCtx);

    const toggle = () => {
      if (disabled) return;
      onCheckedChange?.(!checked);
      onSelect?.();
    };

    return (
      <button
        ref={ref}
        type="button"
        role="menuitemcheckbox"
        aria-checked={checked}
        tabIndex={-1}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        data-slot="context-menu-checkbox-item"
        className={cn("fold-ctx-item", className)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) toggle();
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (moveFocusInMenu(e.currentTarget.closest('[role="menu"]'), e.currentTarget, e.key)) {
            e.preventDefault();
          } else if (e.key === "ArrowLeft" && sub) {
            e.preventDefault();
            sub.setOpen(false);
            sub.getSubTriggerEl()?.focus();
          } else if (e.key === "Tab") {
            ctx.closeAll(false);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
        {...props}
      >
        <span aria-hidden="true" className="fold-ctx-mark">
          {checked ? <Check className="h-4 w-4" strokeWidth={2.2} /> : null}
        </span>
        <span className="flex min-w-0 flex-1 items-center justify-between gap-3">{children}</span>
      </button>
    );
  },
);
FoldContextMenuCheckboxItem.displayName = "FoldContextMenuCheckboxItem";

export interface FoldContextMenuRadioItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  value: string;
  onSelect?: () => void;
}

export const FoldContextMenuRadioItem = React.forwardRef<HTMLButtonElement, FoldContextMenuRadioItemProps>(
  function FoldContextMenuRadioItem(
    { value, disabled, onSelect, onClick, onKeyDown, className, children, ...props },
    ref,
  ) {
    const ctx = useContextMenuCtx("FoldContextMenuRadioItem");
    const radio = React.useContext(RadioCtx);
    const sub = React.useContext(SubCtx);
    const checked = radio?.value === value;

    const choose = () => {
      if (disabled) return;
      radio?.onValueChange(value);
      onSelect?.();
    };

    return (
      <button
        ref={ref}
        type="button"
        role="menuitemradio"
        aria-checked={checked}
        tabIndex={-1}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        data-slot="context-menu-radio-item"
        className={cn("fold-ctx-item", className)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) choose();
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (moveFocusInMenu(e.currentTarget.closest('[role="menu"]'), e.currentTarget, e.key)) {
            e.preventDefault();
          } else if (e.key === "ArrowLeft" && sub) {
            e.preventDefault();
            sub.setOpen(false);
            sub.getSubTriggerEl()?.focus();
          } else if (e.key === "Tab") {
            ctx.closeAll(false);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            choose();
          }
        }}
        {...props}
      >
        <span aria-hidden="true" className="fold-ctx-mark">
          {checked ? <i className="fold-ctx-dot" /> : null}
        </span>
        <span className="flex min-w-0 flex-1 items-center justify-between gap-3">{children}</span>
      </button>
    );
  },
);
FoldContextMenuRadioItem.displayName = "FoldContextMenuRadioItem";

export type FoldContextMenuSubProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
};

export function FoldContextMenuSub({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: FoldContextMenuSubProps) {
  const ctx = useContextMenuCtx("FoldContextMenuSub");
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const open = ctx.open ? (controlledOpen ?? internalOpen) : false;
  const [focusFirstOnOpen, setFocusFirstOnOpen] = React.useState(false);
  const subTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const subMenuId = React.useId();

  const setOpen = React.useCallback(
    (next: boolean, focusFirst = false) => {
      setFocusFirstOnOpen(next && focusFirst);
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  if (!ctx.open && internalOpen) setInternalOpen(false);

  const clearFocusFirst = React.useCallback(() => setFocusFirstOnOpen(false), []);
  const setSubTriggerEl = React.useCallback((node: HTMLButtonElement | null) => {
    subTriggerRef.current = node;
  }, []);
  const getSubTriggerEl = React.useCallback(() => subTriggerRef.current, []);

  const subCtx = React.useMemo<SubCtxValue>(
    () => ({ open, setOpen, focusFirstOnOpen, clearFocusFirst, setSubTriggerEl, getSubTriggerEl, subMenuId }),
    [open, setOpen, focusFirstOnOpen, clearFocusFirst, setSubTriggerEl, getSubTriggerEl, subMenuId],
  );

  return <SubCtx.Provider value={subCtx}>{children}</SubCtx.Provider>;
}
FoldContextMenuSub.displayName = "FoldContextMenuSub";

export interface FoldContextMenuSubTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  inset?: boolean;
}

export const FoldContextMenuSubTrigger = React.forwardRef<HTMLButtonElement, FoldContextMenuSubTriggerProps>(
  function FoldContextMenuSubTrigger({ inset, disabled, className, onClick, onKeyDown, onPointerEnter, children, ...props }, ref) {
    const sub = React.useContext(SubCtx);
    if (!sub) throw new Error("FoldContextMenuSubTrigger must be used inside FoldContextMenuSub");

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
        aria-disabled={disabled || undefined}
        aria-haspopup="menu"
        aria-expanded={sub.open}
        aria-controls={sub.open ? sub.subMenuId : undefined}
        data-slot="context-menu-sub-trigger"
        data-state={sub.open ? "open" : "closed"}
        className={cn("fold-ctx-item", inset && "pl-9", className)}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (!disabled && e.pointerType === "mouse") sub.setOpen(true, false);
        }}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled && !e.defaultPrevented) sub.setOpen(!sub.open, false);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!disabled) sub.setOpen(true, true);
          } else if (moveFocusInMenu(e.currentTarget.closest('[role="menu"]'), e.currentTarget, e.key)) {
            e.preventDefault();
          }
        }}
        {...props}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      </button>
    );
  },
);
FoldContextMenuSubTrigger.displayName = "FoldContextMenuSubTrigger";

function flattenLeafRows(
  children: React.ReactNode,
  radioState: Record<string, string>,
  setRadioValue: (key: string, value: string) => void,
): React.ReactNode[] {
  const rows: React.ReactNode[] = [];
  let pendingSep: React.ReactNode | null = null;
  let rgIndex = 0;

  const walk = (nodes: React.ReactNode, wrap?: (node: React.ReactNode) => React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement(child)) return;
      if (child.type === React.Fragment) {
        walk((child.props as { children?: React.ReactNode }).children, wrap);
        return;
      }
      if (child.type === FoldContextMenuGroup) {
        walk((child.props as { children?: React.ReactNode }).children, wrap);
        return;
      }
      if (child.type === FoldContextMenuRadioGroup) {
        const rgProps = child.props as FoldContextMenuRadioGroupProps;
        const rgKey = `rg-${rgIndex++}`;
        const value = rgProps.value ?? radioState[rgKey] ?? rgProps.defaultValue ?? "";
        const onValueChange = (next: string) => {
          if (rgProps.value === undefined) setRadioValue(rgKey, next);
          rgProps.onValueChange?.(next);
        };
        const innerWrap = (node: React.ReactNode) => {
          const wrapped = <RadioCtx.Provider value={{ value, onValueChange }}>{node}</RadioCtx.Provider>;
          return wrap ? wrap(wrapped) : wrapped;
        };
        walk(rgProps.children, innerWrap);
        return;
      }
      if (child.type === FoldContextMenuSeparator) {
        pendingSep = child;
        return;
      }
      const row = pendingSep ? (
        <div className="fold-ctx-row" data-separated="true">
          {pendingSep}
          {child}
        </div>
      ) : (
        <div className="fold-ctx-row">{child}</div>
      );
      pendingSep = null;
      rows.push(wrap ? wrap(row) : row);
    });
  };

  walk(children);
  return rows;
}

export interface FoldContextMenuSubContentProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: SheetTone;
}

export const FoldContextMenuSubContent = React.forwardRef<HTMLDivElement, FoldContextMenuSubContentProps>(
  function FoldContextMenuSubContent({ tone = "surface", className, style, children, ...props }, ref) {
    const ctx = useContextMenuCtx("FoldContextMenuSubContent");
    const sub = React.useContext(SubCtx);
    if (!sub) throw new Error("FoldContextMenuSubContent must be used inside FoldContextMenuSub");

    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const [everOpened, setEverOpened] = React.useState(sub.open);
    if (sub.open && !everOpened) setEverOpened(true);

    const panelRef = React.useRef<HTMLDivElement | null>(null);
    const leaves = React.useRef<Array<HTMLElement | null>>([]);
    const [radioState, setRadioState] = React.useState<Record<string, string>>({});
    const setRadioValue = React.useCallback((k: string, v: string) => {
      setRadioState((s) => ({ ...s, [k]: v }));
    }, []);
    const rows = flattenLeafRows(children, radioState, setRadioValue);
    const [pos, setPos] = React.useState<{ x: number; y: number; dir: "down" | "up" }>({ x: EDGE, y: EDGE, dir: "down" });

    const { registerSubContent } = ctx;
    const { open: subOpen, focusFirstOnOpen: subFocusFirst, clearFocusFirst: clearSubFocusFirst, getSubTriggerEl } = sub;

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        if (panelRef.current) registerSubContent(panelRef.current, false);
        panelRef.current = node;
        if (node) registerSubContent(node, true);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [registerSubContent, ref],
    );

    React.useEffect(() => {
      return () => {
        if (panelRef.current) registerSubContent(panelRef.current, false);
      };
    }, [registerSubContent]);

    const rate = ctx.speed ?? 1;
    useSpring(
      subOpen ? 1 : 0,
      (p) => {
        if (reduced) {
          for (const el of leaves.current) {
            if (!el) continue;
            el.style.transform = "";
            el.style.visibility = subOpen ? "visible" : "hidden";
          }
          return;
        }
        unfold(leaves.current, rows.length, p, pos.dir);
      },
      { k: 130 * rate ** 2, c: 21 * rate },
    );

    React.useLayoutEffect(() => {
      if (!subOpen) return;
      const place = () => {
        const anchor = getSubTriggerEl()?.getBoundingClientRect();
        const panel = panelRef.current;
        if (!anchor || !panel) return;
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        const w = panel.offsetWidth || 208;
        const h = rows.length * 48;
        const x = anchor.right + w + EDGE <= vw ? anchor.right + 2 : Math.max(EDGE, anchor.left - w - 2);
        const fitsBelow = anchor.top + h + EDGE <= vh;
        const y = fitsBelow ? Math.max(EDGE, anchor.top) : Math.max(EDGE, Math.min(vh - EDGE, anchor.bottom));
        setPos({ x, y, dir: fitsBelow ? "down" : "up" });
      };
      place();
      window.addEventListener("resize", place);
      return () => window.removeEventListener("resize", place);
    }, [subOpen, getSubTriggerEl, rows.length]);

    React.useLayoutEffect(() => {
      if (!subOpen || !subFocusFirst) return;
      clearSubFocusFirst();
      focusFirstEnabled(panelRef.current);
    }, [subOpen, subFocusFirst, clearSubFocusFirst]);

    React.useEffect(() => {
      if (sub.open && reduced && panelRef.current) {
        panelRef.current.animate?.([{ opacity: 0 }, { opacity: 1 }], {
          duration: 180 / readCssSpeed(panelRef.current),
        });
      }
    }, [sub.open, reduced]);

    if (!everOpened || !sub.open) return null;

    const menuNode = (
      <div
        ref={setRef}
        id={sub.subMenuId}
        role="menu"
        data-slot="context-menu-sub-content"
        data-tone={tone}
        data-open={sub.open}
        data-dir={pos.dir}
        className={cn("fold-ctx-list fold-overlay-scroll", className)}
        style={{
          ...ctx.layerStyle,
          ...foldVars(ctx.grain, ctx.speed, {
            "--fold-leaves": rows.length,
            left: `${pos.x}px`,
            top: pos.dir === "down" ? `${pos.y}px` : undefined,
            bottom: pos.dir === "up" ? `${Math.max(EDGE, (typeof window !== "undefined" ? window.innerHeight : 800) - pos.y)}px` : undefined,
          } as React.CSSProperties),
          ...style,
        }}
        {...props}
      >
        <Leaves at={leaves} dir={pos.dir} items={rows} />
      </div>
    );

    return mounted ? createPortal(menuNode, document.body) : menuNode;
  },
);
FoldContextMenuSubContent.displayName = "FoldContextMenuSubContent";

export interface FoldContextMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: SheetTone;
}

export const FoldContextMenuContent = React.forwardRef<HTMLDivElement, FoldContextMenuContentProps>(
  function FoldContextMenuContent({ tone = "surface", className, style, children, ...props }, ref) {
    const ctx = useContextMenuCtx("FoldContextMenuContent");
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const [everOpened, setEverOpened] = React.useState(ctx.open);
    if (ctx.open && !everOpened) setEverOpened(true);

    const leaves = React.useRef<Array<HTMLElement | null>>([]);
    const [radioState, setRadioState] = React.useState<Record<string, string>>({});
    const setRadioValue = React.useCallback((k: string, v: string) => {
      setRadioState((s) => ({ ...s, [k]: v }));
    }, []);
    const rows = flattenLeafRows(children, radioState, setRadioValue);
    const [pos, setPos] = React.useState<{ x: number; y: number; dir: "down" | "up" }>({
      x: ctx.point.x,
      y: ctx.point.y,
      dir: "down",
    });

    const { open: menuOpen, point: menuPoint, focusFirstOnOpen, clearFocusFirst, setContentEl, getContentEl } = ctx;
    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        setContentEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [setContentEl, ref],
    );

    const rate = ctx.speed ?? 1;
    useSpring(
      menuOpen ? 1 : 0,
      (p) => {
        if (reduced) {
          for (const el of leaves.current) {
            if (!el) continue;
            el.style.transform = "";
            el.style.visibility = "";
          }
          return;
        }
        const panel = getContentEl();
        if (panel) panel.style.visibility = menuOpen || p >= 0.004 ? "visible" : "hidden";
        unfold(leaves.current, rows.length, p, pos.dir);
      },
      { k: 120 * rate ** 2, c: 20 * rate },
    );

    React.useLayoutEffect(() => {
      if (!menuOpen) return;
      const place = () => {
        const panel = getContentEl();
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        const w = panel?.offsetWidth || 240;
        const h = rows.length * 48;
        const x = Math.max(EDGE, Math.min(menuPoint.x, vw - w - EDGE));
        const fitsBelow = menuPoint.y + h + EDGE <= vh;
        const dir: "down" | "up" = fitsBelow || menuPoint.y < h + EDGE ? "down" : "up";
        const y =
          dir === "down"
            ? Math.max(EDGE, Math.min(menuPoint.y, Math.max(EDGE, vh - h - EDGE)))
            : Math.max(EDGE, Math.min(menuPoint.y, vh - EDGE));
        setPos({ x, y, dir });
      };
      place();
      window.addEventListener("resize", place);
      return () => window.removeEventListener("resize", place);
    }, [menuOpen, menuPoint, getContentEl, rows.length]);

    React.useLayoutEffect(() => {
      if (!menuOpen || !focusFirstOnOpen) return;
      clearFocusFirst();
      focusFirstEnabled(getContentEl());
    }, [menuOpen, focusFirstOnOpen, clearFocusFirst, getContentEl]);

    React.useEffect(() => {
      const panel = getContentEl();
      if (menuOpen && reduced && panel) {
        panel.animate?.([{ opacity: 0 }, { opacity: 1 }], {
          duration: 180 / readCssSpeed(panel),
        });
      }
    }, [menuOpen, reduced, getContentEl]);

    if (!everOpened) return null;

    const menuNode = (
      <div
        ref={setRef}
        id={ctx.menuId}
        role="menu"
        aria-labelledby={ctx.triggerId}
        data-slot="context-menu-content"
        data-tone={tone}
        data-open={ctx.open}
        data-dir={pos.dir}
        inert={!ctx.open}
        aria-hidden={!ctx.open || undefined}
        className={cn(
          "fold-ctx-list fold-overlay-scroll",
          !ctx.open && "pointer-events-none",
          className,
        )}
        style={{
          ...ctx.layerStyle,
          ...foldVars(ctx.grain, ctx.speed, {
            "--fold-leaves": rows.length,
            left: `${pos.x}px`,
            top: pos.dir === "down" ? `${pos.y}px` : undefined,
            bottom:
              pos.dir === "up"
                ? `${Math.max(EDGE, (typeof window !== "undefined" ? window.innerHeight : 800) - pos.y)}px`
                : undefined,
            opacity: reduced ? (ctx.open ? 1 : 0) : undefined,
            visibility: reduced ? (ctx.open ? "visible" : "hidden") : undefined,
            transition: reduced
              ? ctx.open
                ? "opacity 180ms ease"
                : "opacity 180ms ease, visibility 0s linear 180ms"
              : undefined,
          } as React.CSSProperties),
          ...style,
        }}
        {...props}
      >
        <Leaves at={leaves} dir={pos.dir} items={rows} />
      </div>
    );

    return mounted ? createPortal(menuNode, document.body) : menuNode;
  },
);
FoldContextMenuContent.displayName = "FoldContextMenuContent";
