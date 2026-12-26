"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Crease } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

type CollapsibleContextValue = {
  open: boolean;
  disabled: boolean;
  edge: "top" | "bottom";
  speed?: number;
  contentId: string;
  toggle: () => void;
};

const CollapsibleContext = React.createContext<CollapsibleContextValue | null>(null);

function useCollapsibleContext(part: string) {
  const ctx = React.useContext(CollapsibleContext);
  if (!ctx) {
    throw new Error(`${part} must be used inside FoldCollapsible.`);
  }
  return ctx;
}

function assignRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref && typeof ref === "object") {
    (ref as React.MutableRefObject<T | null>).current = node;
  }
}

export type FoldCollapsibleProps = React.ComponentPropsWithoutRef<"div"> & {
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state in uncontrolled mode. */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Which crease edge the content hinges from. */
  edge?: "top" | "bottom";
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
  /** Fold spring speed multiplier, 0.25 to 4. */
  speed?: number;
};

/**
 * Expandable disclosure panel that hinges open along a single paper crease.
 * Interruptible mid-fold, layout-coupled via `<Crease mode="hinge">`, and
 * cross-fades in 180 ms under reduced motion.
 */
export const FoldCollapsible = React.forwardRef<HTMLDivElement, FoldCollapsibleProps>(
  function FoldCollapsible(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      disabled = false,
      edge = "top",
      grain,
      speed,
      className,
      style,
      children,
      ...rest
    },
    ref,
  ) {
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isControlled = controlledOpen !== undefined;
    const open = isControlled ? controlledOpen : uncontrolledOpen;
    const contentId = React.useId();

    const toggle = React.useCallback(() => {
      if (disabled) return;
      const next = !open;
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    }, [disabled, isControlled, onOpenChange, open]);

    const value = React.useMemo<CollapsibleContextValue>(
      () => ({ open, disabled, edge, speed, contentId, toggle }),
      [open, disabled, edge, speed, contentId, toggle],
    );

    const vars: React.CSSProperties = {
      ...(grain === undefined ? {} : { "--fold-grain": Math.min(1, Math.max(0, grain)) }),
      ...(speed === undefined ? {} : { "--fold-speed": Math.min(4, Math.max(0.25, speed)) }),
      ...style,
    } as React.CSSProperties;

    return (
      <CollapsibleContext.Provider value={value}>
        <div
          ref={ref}
          data-slot="collapsible"
          data-fold-component="collapsible"
          data-state={open ? "open" : "closed"}
          data-disabled={disabled ? "" : undefined}
          className={cn("fold-collapsible", className)}
          style={vars}
          {...rest}
        >
          {children}
        </div>
      </CollapsibleContext.Provider>
    );
  },
);

export type FoldCollapsibleTriggerProps = React.ComponentPropsWithoutRef<"button"> & {
  /** Render trigger attributes and toggle handler onto its single child element. */
  asChild?: boolean;
};

export const FoldCollapsibleTrigger = React.forwardRef<
  HTMLButtonElement,
  FoldCollapsibleTriggerProps
>(function FoldCollapsibleTrigger(
  { asChild = false, disabled: triggerDisabled, onClick, className, children, ...rest },
  ref,
) {
  const ctx = useCollapsibleContext("FoldCollapsibleTrigger");
  const isDisabled = ctx.disabled || Boolean(triggerDisabled);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented && !isDisabled) {
      ctx.toggle();
    }
  };

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childProps = children.props;
    const childRef = childProps.ref as React.Ref<HTMLButtonElement> | undefined;
    const childClassName = childProps.className as string | undefined;
    const childOnClick = childProps.onClick as
      | ((e: React.MouseEvent<HTMLButtonElement>) => void)
      | undefined;

    return React.cloneElement(children, {
      ...rest,
      ...childProps,
      ref: (node: HTMLButtonElement | null) => {
        assignRef(ref, node);
        assignRef(childRef, node);
      },
      disabled: isDisabled || Boolean(childProps.disabled),
      "data-slot": "collapsible-trigger",
      "data-state": ctx.open ? "open" : "closed",
      "data-disabled": isDisabled ? "" : undefined,
      "aria-expanded": ctx.open,
      "aria-controls": ctx.contentId,
      className: cn("fold-collapsible-trigger", className, childClassName),
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        childOnClick?.(event);
        handleClick(event);
      },
    });
  }

  return (
    <button
      ref={ref}
      type="button"
      disabled={isDisabled}
      data-slot="collapsible-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-disabled={isDisabled ? "" : undefined}
      aria-expanded={ctx.open}
      aria-controls={ctx.contentId}
      className={cn("fold-collapsible-trigger", className)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  );
});

export type FoldCollapsibleContentProps = React.ComponentPropsWithoutRef<"div">;

export const FoldCollapsibleContent = React.forwardRef<
  HTMLDivElement,
  FoldCollapsibleContentProps
>(function FoldCollapsibleContent({ className, children, ...rest }, ref) {
  const ctx = useCollapsibleContext("FoldCollapsibleContent");

  return (
    <Crease
      mode="hinge"
      open={ctx.open}
      edge={ctx.edge}
      speed={ctx.speed}
      spring={{ damping: 1, response: 0.36 }}
      creaseOpacity={0.28}
      className="fold-collapsible-crease"
    >
      <div
        ref={ref}
        id={ctx.contentId}
        data-slot="collapsible-content"
        data-state={ctx.open ? "open" : "closed"}
        className={cn("fold-collapsible-content", className)}
        {...rest}
      >
        {children}
      </div>
    </Crease>
  );
});
