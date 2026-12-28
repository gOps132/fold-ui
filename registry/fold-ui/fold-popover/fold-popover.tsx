"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring, type LeafDir } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { claimEscape, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldPopoverSide = "top" | "right" | "bottom" | "left";

type PopoverContextValue = {
  id: string;
  open: boolean;
  setOpen: (next: boolean) => void;
  setTriggerNode: (node: HTMLElement | null) => void;
  setAnchorNode: (node: HTMLElement | null) => void;
  getTrigger: () => HTMLElement | null;
  getAnchor: () => HTMLElement | null;
  setSuppressReturnFocus: (suppress: boolean) => void;
  consumeSuppressReturnFocus: () => boolean;
  grain?: number;
  speed?: number;
};

function sideToDir(side: FoldPopoverSide): LeafDir {
  if (side === "top") return "up";
  if (side === "bottom") return "down";
  return side;
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null);

const subscribeNoop = () => () => {};
const useIsClient = () => React.useSyncExternalStore(subscribeNoop, () => true, () => false);

function assignRef<T>(target: React.Ref<T> | undefined, node: T | null) {
  if (typeof target === "function") target(node);
  else if (target && typeof target === "object") {
    (target as React.MutableRefObject<T | null>).current = node;
  }
}

const FOCUSABLE =
  'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';

export interface FoldPopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  grain?: number;
  speed?: number;
  children: React.ReactNode;
}

export function FoldPopover({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  grain,
  speed,
  children,
}: FoldPopoverProps) {
  const id = React.useId();
  const isControlled = controlledOpen !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(defaultOpen);
  const open = isControlled ? controlledOpen : innerOpen;
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const anchorRef = React.useRef<HTMLElement | null>(null);
  const suppressReturnFocusRef = React.useRef(false);

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setInnerOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const setTriggerNode = React.useCallback((node: HTMLElement | null) => {
    triggerRef.current = node;
  }, []);
  const setAnchorNode = React.useCallback((node: HTMLElement | null) => {
    anchorRef.current = node;
  }, []);
  const getTrigger = React.useCallback(() => triggerRef.current, []);
  const getAnchor = React.useCallback(() => anchorRef.current, []);
  const setSuppressReturnFocus = React.useCallback((suppress: boolean) => {
    suppressReturnFocusRef.current = suppress;
  }, []);
  const consumeSuppressReturnFocus = React.useCallback(() => {
    const value = suppressReturnFocusRef.current;
    suppressReturnFocusRef.current = false;
    return value;
  }, []);

  const value = React.useMemo<PopoverContextValue>(
    () => ({
      id,
      open,
      setOpen,
      setTriggerNode,
      setAnchorNode,
      getTrigger,
      getAnchor,
      setSuppressReturnFocus,
      consumeSuppressReturnFocus,
      grain,
      speed,
    }),
    [
      id,
      open,
      setOpen,
      setTriggerNode,
      setAnchorNode,
      getTrigger,
      getAnchor,
      setSuppressReturnFocus,
      consumeSuppressReturnFocus,
      grain,
      speed,
    ],
  );

  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

export interface FoldPopoverTriggerProps extends React.ComponentPropsWithRef<"button"> {
  asChild?: boolean;
}

export function FoldPopoverTrigger({
  asChild = false,
  className,
  onClick,
  disabled,
  children,
  ref,
  ...rest
}: FoldPopoverTriggerProps) {
  const ctx = React.useContext(PopoverContext);

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (disabled) return;
    ctx?.setSuppressReturnFocus(false);
    ctx?.setOpen(!ctx.open);
    (onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
  };

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childProps = children.props;
    const childOnClick = childProps.onClick as React.MouseEventHandler<HTMLElement> | undefined;
    const childRef = childProps.ref as React.Ref<HTMLElement> | undefined;
    return React.cloneElement(children, {
      ...rest,
      ref: (node: HTMLElement | null) => {
        ctx?.setTriggerNode(node);
        assignRef(ref as React.Ref<HTMLElement>, node);
        assignRef(childRef, node);
      },
      "aria-expanded": ctx?.open ?? false,
      "aria-haspopup": "dialog",
      "aria-controls": ctx?.open ? ctx.id : undefined,
      "data-state": ctx?.open ? "open" : "closed",
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(e);
        if (!e.defaultPrevented) handleClick(e);
      },
    });
  }

  return (
    <button
      ref={(node) => {
        ctx?.setTriggerNode(node);
        assignRef(ref, node);
      }}
      type="button"
      disabled={disabled}
      aria-expanded={ctx?.open ?? false}
      aria-haspopup="dialog"
      aria-controls={ctx?.open ? ctx.id : undefined}
      data-slot="popover-trigger"
      data-state={ctx?.open ? "open" : "closed"}
      className={cn("fold-popover-trigger", className)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
}

export function FoldPopoverAnchor({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"span">) {
  const ctx = React.useContext(PopoverContext);
  return (
    <span
      ref={(node) => {
        ctx?.setAnchorNode(node);
        assignRef(ref, node);
      }}
      data-slot="popover-anchor"
      className={cn("inline-block", className)}
      {...rest}
    />
  );
}

export interface FoldPopoverCloseProps extends React.ComponentPropsWithRef<"button"> {
  asChild?: boolean;
}

export function FoldPopoverClose({
  asChild = false,
  className,
  onClick,
  children,
  ref,
  ...rest
}: FoldPopoverCloseProps) {
  const ctx = React.useContext(PopoverContext);

  const handleClose = (e: React.MouseEvent<HTMLElement>) => {
    ctx?.setSuppressReturnFocus(false);
    ctx?.setOpen(false);
    (onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
  };

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childOnClick = children.props.onClick as React.MouseEventHandler<HTMLElement> | undefined;
    const childRef = children.props.ref as React.Ref<HTMLElement> | undefined;
    return React.cloneElement(children, {
      ...rest,
      ref: (node: HTMLElement | null) => {
        assignRef(ref as React.Ref<HTMLElement>, node);
        assignRef(childRef, node);
      },
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(e);
        if (!e.defaultPrevented) handleClose(e);
      },
    });
  }

  return (
    <button
      ref={ref}
      type="button"
      data-slot="popover-close"
      className={cn("fold-popover-close", className)}
      onClick={handleClose}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface FoldPopoverContentProps extends React.ComponentPropsWithRef<"div"> {
  side?: FoldPopoverSide;
  align?: "start" | "center" | "end";
  sideOffset?: number;
}

export function FoldPopoverContent({
  side = "bottom",
  align = "center",
  sideOffset = 6,
  className,
  style,
  children,
  ref,
  ...rest
}: FoldPopoverContentProps) {
  const ctx = React.useContext(PopoverContext);
  const open = ctx?.open ?? false;
  const id = ctx?.id ?? "fold-popover";
  const isClient = useIsClient();
  const reduced = useReducedMotion();
  const isTop = useOverlayTop(id, open);
  const layerStyle = useLayerStyle(id, open);

  const panelRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const leavesRef = React.useRef<(HTMLElement | null)[]>([]);
  const [prevSide, setPrevSide] = React.useState<FoldPopoverSide>(side);
  const [resolvedSide, setResolvedSide] = React.useState<FoldPopoverSide>(side);
  if (prevSide !== side) {
    setPrevSide(side);
    setResolvedSide(side);
  }
  const dirRef = React.useRef<LeafDir>(sideToDir(side));
  const wasOpenRef = React.useRef(false);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const pointerInsideRef = React.useRef(false);
  const triggerPointerDownRef = React.useRef(false);
  const ctxRef = React.useRef(ctx);

  React.useLayoutEffect(() => {
    ctxRef.current = ctx;
    dirRef.current = sideToDir(resolvedSide);
  }, [ctx, resolvedSide]);

  const place = React.useCallback(() => {
    const panel = panelRef.current;
    const anchor = ctx?.getAnchor() ?? ctx?.getTrigger();
    if (!panel || !anchor) return;
    const aRect = anchor.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const pad = 8;
    const pWidth = Math.min(panel.offsetWidth || contentRef.current?.offsetWidth || 280, vw - pad * 2);
    const pHeight = Math.min(panel.offsetHeight || contentRef.current?.offsetHeight || 160, vh - pad * 2);

    const spaceBelow = vh - aRect.bottom - sideOffset - pad;
    const spaceAbove = aRect.top - sideOffset - pad;
    const spaceRight = vw - aRect.right - sideOffset - pad;
    const spaceLeft = aRect.left - sideOffset - pad;

    let nextSide: FoldPopoverSide = side;
    if (side === "bottom") {
      if (spaceBelow < pHeight && spaceAbove > spaceBelow) nextSide = "top";
    } else if (side === "top") {
      if (spaceAbove < pHeight && spaceBelow > spaceAbove) nextSide = "bottom";
    } else if (side === "right") {
      if (spaceRight < pWidth && spaceLeft > spaceRight) nextSide = "left";
    } else if (side === "left") {
      if (spaceLeft < pWidth && spaceRight > spaceLeft) nextSide = "right";
    }

    const nextDir = sideToDir(nextSide);
    dirRef.current = nextDir;
    panel.dataset.side = nextSide;
    const firstLeaf = leavesRef.current[0];
    if (firstLeaf) {
      firstLeaf.dataset.dir = nextDir;
    }
    setResolvedSide((prev) => (prev === nextSide ? prev : nextSide));

    let left: number;
    let top: number;
    if (nextSide === "bottom" || nextSide === "top") {
      left =
        align === "start"
          ? aRect.left
          : align === "end"
            ? aRect.right - pWidth
            : aRect.left + (aRect.width - pWidth) / 2;
      top =
        nextSide === "bottom"
          ? aRect.bottom + sideOffset
          : aRect.top - pHeight - sideOffset;
    } else {
      left =
        nextSide === "right"
          ? aRect.right + sideOffset
          : aRect.left - pWidth - sideOffset;
      top =
        align === "start"
          ? aRect.top
          : align === "end"
            ? aRect.bottom - pHeight
            : aRect.top + (aRect.height - pHeight) / 2;
    }

    left = Math.max(pad, Math.min(vw - pWidth - pad, left));
    top = Math.max(pad, Math.min(vh - pHeight - pad, top));

    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  }, [ctx, side, align, sideOffset]);

  useSpring(
    open ? 1 : 0,
    (p) => {
      const panel = panelRef.current;
      const leaf = leavesRef.current[0];
      if (still()) {
        if (leaf) {
          leaf.style.transform = "";
          leaf.style.visibility = open ? "visible" : "hidden";
          leaf.style.opacity = open ? "1" : "0";
        }
        if (panel) panel.style.visibility = open ? "visible" : "hidden";
        return;
      }
      if (leaf) leaf.style.opacity = "";
      unfold(leavesRef.current, 1, clamp(p), dirRef.current);
      if (open && leaf) leaf.style.visibility = "visible";
      if (panel) panel.style.visibility = p < 0.004 && !open ? "hidden" : "visible";
    },
    { k: 200, c: 24 },
  );

  const restoreFocus = React.useCallback((currentCtx: PopoverContextValue | null) => {
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    const suppress = currentCtx?.consumeSuppressReturnFocus() ?? false;
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (!suppress) {
      const trigger = currentCtx?.getTrigger();
      const target =
        (trigger?.isConnected ? trigger : null) ??
        (prev?.isConnected ? prev : null);
      target?.focus();
    }
  }, []);

  // Capture focus before opening, and return focus on close unless suppressed (tab-out / outside pointerdown).
  React.useLayoutEffect(() => {
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        ctx?.setSuppressReturnFocus(false);
        const active = document.activeElement;
        previousFocusRef.current =
          active instanceof HTMLElement &&
          active !== document.body &&
          !panelRef.current?.contains(active)
            ? active
            : null;
      }
      return;
    }

    restoreFocus(ctx);
  }, [open, ctx, restoreFocus]);

  // Return focus if the popover unmounts while open.
  React.useEffect(() => {
    return () => restoreFocus(ctxRef.current);
  }, [restoreFocus]);

  React.useLayoutEffect(() => {
    if (!open) return;
    if (panelRef.current) {
      panelRef.current.style.visibility = "visible";
      panelRef.current.querySelectorAll<HTMLElement>(".fold-leaf").forEach((leaf) => {
        leaf.style.visibility = "visible";
      });
    }
    place();
    const onReflow = () => place();
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && panelRef.current) {
      ro = new ResizeObserver(onReflow);
      ro.observe(panelRef.current);
    }
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, place]);

  // Focus first focusable on open
  React.useEffect(() => {
    if (!open) return;
    const node = contentRef.current;
    if (!node) return;
    const first = node.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node).focus();
  }, [open]);

  // Escape & pointerdown tracking
  React.useEffect(() => {
    if (!open || !ctx) return;
    let clearTimer: number | undefined;
    const cancelClearTimer = () => {
      if (clearTimer !== undefined) {
        window.clearTimeout(clearTimer);
        clearTimer = undefined;
      }
    };
    const clearPointerFlags = () => {
      cancelClearTimer();
      pointerInsideRef.current = false;
      triggerPointerDownRef.current = false;
    };
    const scheduleClearPointerFlags = () => {
      cancelClearTimer();
      clearTimer = window.setTimeout(clearPointerFlags, 0);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      clearPointerFlags();
      if (isTop() && claimEscape(e)) {
        ctx.setSuppressReturnFocus(false);
        ctx.setOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      cancelClearTimer();
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) {
        pointerInsideRef.current = true;
        triggerPointerDownRef.current = false;
        return;
      }
      if (ctx.getTrigger()?.contains(target)) {
        pointerInsideRef.current = false;
        triggerPointerDownRef.current = true;
        return;
      }
      clearPointerFlags();
      ctx.setSuppressReturnFocus(true);
      ctx.setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", scheduleClearPointerFlags, true);
    document.addEventListener("pointercancel", clearPointerFlags, true);
    return () => {
      clearPointerFlags();
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", scheduleClearPointerFlags, true);
      document.removeEventListener("pointercancel", clearPointerFlags, true);
    };
  }, [open, ctx, isTop]);

  const handlePanelBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!open || !ctx || !isTop()) return;
    const next = e.relatedTarget as Node | null;
    if (next && panelRef.current?.contains(next)) return;
    if (next && ctx.getTrigger()?.contains(next) && triggerPointerDownRef.current) return;
    if (!next && (pointerInsideRef.current || triggerPointerDownRef.current)) return;
    ctx.setSuppressReturnFocus(true);
    ctx.setOpen(false);
  };

  if (!isClient) return null;

  const panel = (
    <div
      ref={panelRef}
      data-slot="popover-panel"
      data-state={open ? "open" : "closed"}
      data-side={resolvedSide}
      inert={!open}
      onBlur={handlePanelBlur}
      style={foldVars(ctx?.grain, ctx?.speed, { ...layerStyle, visibility: open ? "visible" : "hidden" })}
      className={cn("fold-popover-panel", reduced && "fold-popover-reduced")}
    >
      <Leaves
        at={leavesRef}
        dir={sideToDir(resolvedSide)}
        items={[
          <div
            key="body"
            ref={(node) => {
              contentRef.current = node;
              assignRef(ref, node);
            }}
            id={id}
            role="dialog"
            tabIndex={-1}
            data-slot="popover-content"
            style={style}
            className={cn("fold-sheet fold-popover-content", className)}
            {...rest}
          >
            {children}
          </div>,
        ]}
      />
    </div>
  );

  return createPortal(panel, document.body);
}
