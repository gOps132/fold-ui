"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type FoldItemVariant = "default" | "outline" | "muted";
export type FoldItemSize = "default" | "sm" | "xs";
export type FoldItemMediaVariant = "default" | "icon" | "image";

const ItemGroupContext = React.createContext(false);

function setRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(node);
  else (ref as React.MutableRefObject<T | null>).current = node;
}

export type FoldItemGroupProps = React.ComponentPropsWithRef<"div">;
export type FoldItemSeparatorProps = React.ComponentPropsWithRef<"div">;

export interface FoldItemProps extends React.ComponentPropsWithRef<"div"> {
  /** Paper surface style. */
  variant?: FoldItemVariant;
  /** Row padding density. */
  size?: FoldItemSize;
  /** Render the single child element (such as an anchor or button) directly. */
  asChild?: boolean;
  /** Visually marks the item disabled. */
  disabled?: boolean;
}

export interface FoldItemMediaProps extends React.ComponentPropsWithRef<"div"> {
  /** Visual framing for icons or thumbnails. */
  variant?: FoldItemMediaVariant;
}

export type FoldItemContentProps = React.ComponentPropsWithRef<"div">;
export type FoldItemTitleProps = React.ComponentPropsWithRef<"div">;
export type FoldItemDescriptionProps = React.ComponentPropsWithRef<"p">;
export type FoldItemActionsProps = React.ComponentPropsWithRef<"div">;
export type FoldItemHeaderProps = React.ComponentPropsWithRef<"div">;
export type FoldItemFooterProps = React.ComponentPropsWithRef<"div">;

/**
 * Groups related paper item slips into an accessible list.
 */
export function FoldItemGroup({
  className,
  children,
  ref,
  ...props
}: FoldItemGroupProps) {
  return (
    <ItemGroupContext.Provider value={true}>
      <div
        ref={ref}
        role="list"
        data-slot="item-group"
        className={cn("fold-item-group", className)}
        {...props}
      >
        {children}
      </div>
    </ItemGroupContext.Provider>
  );
}

export function FoldItemSeparator({
  className,
  ref,
  ...props
}: FoldItemSeparatorProps) {
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="horizontal"
      data-slot="item-separator"
      className={cn("fold-item-separator", className)}
      {...props}
    />
  );
}

/**
 * Square paper list slip with media, content, actions, header, and footer slots.
 */
export function FoldItem({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  disabled,
  role,
  children,
  ref,
  ...props
}: FoldItemProps) {
  const insideGroup = React.useContext(ItemGroupContext);
  const child =
    asChild && React.isValidElement<Record<string, unknown>>(children)
      ? children
      : null;
  const childRef = child
    ? (child.props as { ref?: React.Ref<HTMLElement> }).ref
    : undefined;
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
      ...(role !== undefined ? { role } : {}),
      "data-slot": "item",
      "data-fold-component": "item",
      "data-variant": variant,
      "data-size": size,
      "data-disabled": disabled ? "true" : undefined,
      className: cn("fold-item", className, childProps.className),
      ref: mergedRef,
    });
  }

  return (
    <div
      ref={ref}
      role={role ?? (insideGroup ? "listitem" : undefined)}
      data-slot="item"
      data-fold-component="item"
      data-variant={variant}
      data-size={size}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-item", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function FoldItemMedia({
  className,
  variant = "default",
  ref,
  ...props
}: FoldItemMediaProps) {
  return (
    <div
      ref={ref}
      data-slot="item-media"
      data-variant={variant}
      className={cn("fold-item-media", className)}
      {...props}
    />
  );
}

export function FoldItemContent({
  className,
  ref,
  ...props
}: FoldItemContentProps) {
  return (
    <div
      ref={ref}
      data-slot="item-content"
      className={cn("fold-item-content", className)}
      {...props}
    />
  );
}

export function FoldItemTitle({
  className,
  ref,
  ...props
}: FoldItemTitleProps) {
  return (
    <div
      ref={ref}
      data-slot="item-title"
      className={cn("fold-item-title", className)}
      {...props}
    />
  );
}

export function FoldItemDescription({
  className,
  ref,
  ...props
}: FoldItemDescriptionProps) {
  return (
    <p
      ref={ref}
      data-slot="item-description"
      className={cn("fold-item-description", className)}
      {...props}
    />
  );
}

export function FoldItemActions({
  className,
  ref,
  ...props
}: FoldItemActionsProps) {
  return (
    <div
      ref={ref}
      data-slot="item-actions"
      className={cn("fold-item-actions", className)}
      {...props}
    />
  );
}

export function FoldItemHeader({
  className,
  ref,
  ...props
}: FoldItemHeaderProps) {
  return (
    <div
      ref={ref}
      data-slot="item-header"
      className={cn("fold-item-header", className)}
      {...props}
    />
  );
}

export function FoldItemFooter({
  className,
  ref,
  ...props
}: FoldItemFooterProps) {
  return (
    <div
      ref={ref}
      data-slot="item-footer"
      className={cn("fold-item-footer", className)}
      {...props}
    />
  );
}
