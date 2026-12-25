"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type FoldButtonGroupOrientation = "horizontal" | "vertical";

export interface FoldButtonGroupProps extends React.ComponentPropsWithRef<"div"> {
  /** Axis along which buttons and controls are joined. */
  orientation?: FoldButtonGroupOrientation;
}

export interface FoldButtonGroupTextProps extends React.ComponentPropsWithRef<"div"> {
  /** Render the single child element directly instead of a wrapper div. */
  asChild?: boolean;
}

export interface FoldButtonGroupSeparatorProps
  extends React.ComponentPropsWithRef<"div"> {
  /** Orientation of the crease divider. Defaults to vertical inside horizontal groups. */
  orientation?: FoldButtonGroupOrientation;
}

function setRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(node);
  else (ref as React.MutableRefObject<T | null>).current = node;
}

/**
 * Joins related buttons, toggles, or inputs along one shared 1 px paper crease.
 */
export function FoldButtonGroup({
  className,
  orientation = "horizontal",
  ref,
  ...props
}: FoldButtonGroupProps) {
  return (
    <div
      ref={ref}
      role="group"
      data-slot="button-group"
      data-fold-component="button-group"
      data-orientation={orientation}
      className={cn("fold-button-group", className)}
      {...props}
    />
  );
}

export function FoldButtonGroupText({
  className,
  asChild = false,
  children,
  ref,
  ...props
}: FoldButtonGroupTextProps) {
  const child = asChild && React.isValidElement<Record<string, unknown>>(children) ? children : null;
  const childRef = child ? (child.props as { ref?: React.Ref<HTMLElement> }).ref : undefined;
  const mergedRef = React.useCallback(
    (node: HTMLElement | null) => {
      setRef(ref as React.Ref<HTMLElement> | undefined, node);
      setRef(childRef, node);
    },
    [ref, childRef],
  );

  if (child) {
    const childProps = child.props as { className?: string };
    return React.cloneElement(child, {
      ...props,
      "data-slot": "button-group-text",
      className: cn("fold-button-group-text", className, childProps.className),
      ref: mergedRef,
    });
  }

  return (
    <div
      ref={ref}
      data-slot="button-group-text"
      className={cn("fold-button-group-text", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function FoldButtonGroupSeparator({
  className,
  orientation = "vertical",
  ref,
  ...props
}: FoldButtonGroupSeparatorProps) {
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation={orientation}
      data-slot="button-group-separator"
      data-orientation={orientation}
      className={cn("fold-button-group-separator", className)}
      {...props}
    />
  );
}
