"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import {
  claimEscape,
  useBodyScrollLock,
  useOverlayDepth,
  useOverlayTop,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

type AlertDialogContextValue = {
  id: string;
  titleId: string;
  descriptionId: string;
  open: boolean;
  setOpen: (next: boolean) => void;
  setTriggerNode: (node: HTMLElement | null) => void;
  getTrigger: () => HTMLElement | null;
  setCancelNode: (node: HTMLElement | null) => void;
  getCancel: () => HTMLElement | null;
  grain?: number;
  speed?: number;
};

const AlertDialogContext = React.createContext<AlertDialogContextValue | null>(null);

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

export interface FoldAlertDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  grain?: number;
  speed?: number;
  children: React.ReactNode;
}

export function FoldAlertDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  grain,
  speed,
  children,
}: FoldAlertDialogProps) {
  const id = React.useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const isControlled = controlledOpen !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(defaultOpen);
  const open = isControlled ? controlledOpen : innerOpen;

  const triggerRef = React.useRef<HTMLElement | null>(null);
  const cancelRef = React.useRef<HTMLElement | null>(null);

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
  const getTrigger = React.useCallback(() => triggerRef.current, []);
  const setCancelNode = React.useCallback((node: HTMLElement | null) => {
    cancelRef.current = node;
  }, []);
  const getCancel = React.useCallback(() => cancelRef.current, []);

  const value = React.useMemo<AlertDialogContextValue>(
    () => ({
      id,
      titleId,
      descriptionId,
      open,
      setOpen,
      setTriggerNode,
      getTrigger,
      setCancelNode,
      getCancel,
      grain,
      speed,
    }),
    [id, titleId, descriptionId, open, setOpen, setTriggerNode, getTrigger, setCancelNode, getCancel, grain, speed],
  );

  return <AlertDialogContext.Provider value={value}>{children}</AlertDialogContext.Provider>;
}

export interface FoldAlertDialogTriggerProps extends React.ComponentPropsWithRef<"button"> {
  asChild?: boolean;
}

export function FoldAlertDialogTrigger({
  asChild = false,
  className,
  onClick,
  disabled,
  children,
  ref,
  ...rest
}: FoldAlertDialogTriggerProps) {
  const ctx = React.useContext(AlertDialogContext);

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (disabled) return;
    ctx?.setOpen(true);
    (onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
  };

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childOnClick = children.props.onClick as React.MouseEventHandler<HTMLElement> | undefined;
    const childRef = children.props.ref as React.Ref<HTMLElement> | undefined;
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
      data-slot="alert-dialog-trigger"
      data-state={ctx?.open ? "open" : "closed"}
      className={cn("fold-alert-dialog-trigger", className)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
}

export function FoldAlertDialogHeader({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      data-slot="alert-dialog-header"
      className={cn("fold-alert-dialog-header", className)}
      {...rest}
    />
  );
}

export function FoldAlertDialogFooter({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      data-slot="alert-dialog-footer"
      className={cn("fold-alert-dialog-footer", className)}
      {...rest}
    />
  );
}

export function FoldAlertDialogTitle({
  className,
  id,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"h2">) {
  const ctx = React.useContext(AlertDialogContext);
  return (
    <h2
      ref={ref}
      id={id ?? ctx?.titleId}
      data-slot="alert-dialog-title"
      className={cn("fold-alert-dialog-title", className)}
      {...rest}
    />
  );
}

export function FoldAlertDialogDescription({
  className,
  id,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"p">) {
  const ctx = React.useContext(AlertDialogContext);
  return (
    <p
      ref={ref}
      id={id ?? ctx?.descriptionId}
      data-slot="alert-dialog-description"
      className={cn("fold-alert-dialog-description", className)}
      {...rest}
    />
  );
}

export interface FoldAlertDialogActionProps extends React.ComponentPropsWithRef<"button"> {
  variant?: "default" | "destructive";
  asChild?: boolean;
}

export function FoldAlertDialogAction({
  variant = "default",
  asChild = false,
  className,
  onClick,
  children,
  ref,
  ...rest
}: FoldAlertDialogActionProps) {
  const ctx = React.useContext(AlertDialogContext);

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    (onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
    if (!e.defaultPrevented) {
      ctx?.setOpen(false);
    }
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
      "data-slot": "alert-dialog-action",
      "data-variant": variant,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(e);
        if (!e.defaultPrevented) handleClick(e);
      },
    });
  }

  return (
    <button
      ref={ref}
      type="button"
      data-slot="alert-dialog-action"
      data-variant={variant}
      className={cn("fold-alert-dialog-action", className)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface FoldAlertDialogCancelProps extends React.ComponentPropsWithRef<"button"> {
  asChild?: boolean;
}

export function FoldAlertDialogCancel({
  asChild = false,
  className,
  onClick,
  children,
  ref,
  ...rest
}: FoldAlertDialogCancelProps) {
  const ctx = React.useContext(AlertDialogContext);

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    (onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
    if (!e.defaultPrevented) {
      ctx?.setOpen(false);
    }
  };

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childOnClick = children.props.onClick as React.MouseEventHandler<HTMLElement> | undefined;
    const childRef = children.props.ref as React.Ref<HTMLElement> | undefined;
    return React.cloneElement(children, {
      ...rest,
      ref: (node: HTMLElement | null) => {
        ctx?.setCancelNode(node);
        assignRef(ref as React.Ref<HTMLElement>, node);
        assignRef(childRef, node);
      },
      "data-slot": "alert-dialog-cancel",
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(e);
        if (!e.defaultPrevented) handleClick(e);
      },
    });
  }

  return (
    <button
      ref={(node) => {
        ctx?.setCancelNode(node);
        assignRef(ref, node);
      }}
      type="button"
      data-slot="alert-dialog-cancel"
      className={cn("fold-alert-dialog-cancel", className)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
}

export type FoldAlertDialogContentProps = React.ComponentPropsWithRef<"div">;

export function FoldAlertDialogContent({
  className,
  style,
  children,
  ref,
  ...rest
}: FoldAlertDialogContentProps) {
  const ctx = React.useContext(AlertDialogContext);
  const open = ctx?.open ?? false;
  const id = ctx?.id ?? "fold-alert-dialog";
  const isClient = useIsClient();
  const reduced = useReducedMotion();
  useBodyScrollLock(open);
  const isTop = useOverlayTop(id, open);
  const depth = useOverlayDepth(id);

  const overlayRef = React.useRef<HTMLDivElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const leavesRef = React.useRef<(HTMLElement | null)[]>([]);
  const wasOpenRef = React.useRef(false);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);

  const fast = Math.max(0.25, Math.min(4, ctx?.speed ?? 1));

  // Separate body vs footer into two hinged leaves for a 2-leaf paper unfold.
  const childArray = React.Children.toArray(children);
  const footerNodes: React.ReactNode[] = [];
  const bodyNodes: React.ReactNode[] = [];
  for (const child of childArray) {
    if (React.isValidElement(child) && child.type === FoldAlertDialogFooter) {
      footerNodes.push(child);
    } else {
      bodyNodes.push(child);
    }
  }
  const leafItems: React.ReactNode[] = [
    <div key="body" className="fold-sheet fold-alert-dialog-body">
      {bodyNodes}
    </div>,
    <div key="foot" className="fold-sheet fold-alert-dialog-foot">
      {footerNodes}
    </div>,
  ];

  useSpring(
    open ? 1 : 0,
    (p) => {
      const overlay = overlayRef.current;
      const clamped = clamp(p);
      if (still()) {
        for (const leaf of leavesRef.current) {
          if (!leaf) continue;
          leaf.style.transform = "";
          leaf.style.visibility = open ? "visible" : "hidden";
          leaf.style.opacity = open ? "1" : "0";
        }
        if (overlay) {
          overlay.style.visibility = open ? "visible" : "hidden";
          overlay.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${open ? "0.45" : "0"})`;
        }
        return;
      }
      for (const leaf of leavesRef.current) {
        if (leaf) leaf.style.opacity = "";
      }
      unfold(leavesRef.current, leafItems.length, clamped, "down");
      if (open) {
        for (const leaf of leavesRef.current) {
          if (leaf) leaf.style.visibility = "visible";
        }
      }
      if (overlay) {
        overlay.style.visibility = clamped < 0.004 && !open ? "hidden" : "visible";
        overlay.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${(0.45 * clamped).toFixed(3)})`;
      }
    },
    { k: 130 * fast * fast, c: 20 * fast },
  );

  // Make overlay and leaves visible immediately on open so focus succeeds on the same tick.
  React.useLayoutEffect(() => {
    if (open && overlayRef.current) {
      overlayRef.current.style.visibility = "visible";
      overlayRef.current.querySelectorAll<HTMLElement>(".fold-leaf").forEach((leaf) => {
        leaf.style.visibility = "visible";
      });
    }
  }, [open, isClient]);

  // Focus Cancel (least destructive) on open; return focus to trigger on close.
  React.useEffect(() => {
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        const active = document.activeElement;
        lastFocusedRef.current =
          active instanceof HTMLElement && active !== document.body ? active : null;
      }
      const cancel = ctx?.getCancel();
      if (cancel && cancel.isConnected) {
        cancel.focus();
      } else {
        const first = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
        (first ?? dialogRef.current)?.focus();
      }
      return;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target =
        (lastFocusedRef.current?.isConnected ? lastFocusedRef.current : null) ??
        ctx?.getTrigger();
      lastFocusedRef.current = null;
      target?.focus();
    }
  }, [open, ctx]);

  // Escape & focus trap (backdrop click intentionally ignored per WAI-ARIA alertdialog).
  React.useEffect(() => {
    if (!open || !ctx) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTop()) return;
      if (claimEscape(e)) {
        ctx.setOpen(false);
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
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
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, ctx, isTop]);

  if (!isClient) return null;

  const zStyle = depth > 0 ? { zIndex: 60 + depth } : undefined;

  const overlay = (
    <div
      ref={overlayRef}
      data-slot="alert-dialog-overlay"
      data-state={open ? "open" : "closed"}
      aria-hidden={!open || undefined}
      inert={!open}
      style={foldVars(ctx?.grain, ctx?.speed, {
        ...zStyle,
        visibility: open ? "visible" : "hidden",
      })}
      className={cn(
        "fold-alert-dialog-overlay",
        !open && "pointer-events-none",
        reduced && "fold-alert-dialog-reduced",
      )}
    >
      <div
        ref={(node) => {
          dialogRef.current = node;
          assignRef(ref, node);
        }}
        id={id}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={ctx?.titleId}
        aria-describedby={ctx?.descriptionId}
        tabIndex={-1}
        data-slot="alert-dialog-content"
        style={style}
        className={cn("fold-alert-dialog-content", className)}
        {...rest}
      >
        <Leaves at={leavesRef} dir="down" items={leafItems} />
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
