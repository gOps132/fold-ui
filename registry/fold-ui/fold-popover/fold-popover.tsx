"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { claimEscape, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

type PopoverContextValue = {
  id: string;
  open: boolean;
  setOpen: (next: boolean) => void;
  setTriggerNode: (node: HTMLElement | null) => void;
  setAnchorNode: (node: HTMLElement | null) => void;
  getTrigger: () => HTMLElement | null;
  getAnchor: () => HTMLElement | null;
  grain?: number;
  speed?: number;
};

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

  const value = React.useMemo<PopoverContextValue>(
    () => ({
      id,
      open,
      setOpen,
      setTriggerNode,
      setAnchorNode,
      getTrigger,
      getAnchor,
      grain,
      speed,
    }),
    [id, open, setOpen, setTriggerNode, setAnchorNode, getTrigger, getAnchor, grain, speed],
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
    ctx?.setOpen(false);
    ctx?.getTrigger()?.focus();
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
  side?: "bottom" | "top";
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
  const dirRef = React.useRef<"down" | "up">(side === "top" ? "up" : "down");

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
    const resolvedSide =
      side === "bottom"
        ? spaceBelow < pHeight && spaceAbove > spaceBelow
          ? "top"
          : "bottom"
        : spaceAbove < pHeight && spaceBelow > spaceAbove
          ? "bottom"
          : "top";

    dirRef.current = resolvedSide === "top" ? "up" : "down";
    panel.dataset.side = resolvedSide;
    if (leavesRef.current[0]) {
      leavesRef.current[0].dataset.dir = dirRef.current;
    }

    let left =
      align === "start"
        ? aRect.left
        : align === "end"
          ? aRect.right - pWidth
          : aRect.left + (aRect.width - pWidth) / 2;
    left = Math.max(pad, Math.min(vw - pWidth - pad, left));

    let top =
      resolvedSide === "bottom"
        ? aRect.bottom + sideOffset
        : aRect.top - pHeight - sideOffset;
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

  // Escape & outside pointerdown
  React.useEffect(() => {
    if (!open || !ctx) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTop() && claimEscape(e)) {
        ctx.setOpen(false);
        ctx.getTrigger()?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (ctx.getTrigger()?.contains(target)) return;
      ctx.setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [open, ctx, isTop]);

  if (!isClient) return null;

  const panel = (
    <div
      ref={panelRef}
      data-slot="popover-panel"
      data-state={open ? "open" : "closed"}
      data-side={side}
      inert={!open}
      style={foldVars(ctx?.grain, ctx?.speed, { ...layerStyle, visibility: open ? "visible" : "hidden" })}
      className={cn("fold-popover-panel", reduced && "fold-popover-reduced")}
    >
      <Leaves
        at={leavesRef}
        dir={side === "top" ? "up" : "down"}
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
