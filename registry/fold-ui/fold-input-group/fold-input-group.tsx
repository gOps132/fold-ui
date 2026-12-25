"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type FoldInputGroupAddonAlign =
  | "inline-start"
  | "inline-end"
  | "block-start"
  | "block-end";

export type FoldInputGroupButtonVariant = "ghost" | "secondary" | "ink" | "primary";
export type FoldInputGroupButtonSize = "xs" | "sm" | "icon-xs" | "icon-sm";

export interface FoldInputGroupProps extends React.ComponentPropsWithRef<"div"> {
  /** Visually marks the entire group as disabled. */
  disabled?: boolean;
}

export interface FoldInputGroupAddonProps extends React.ComponentPropsWithRef<"div"> {
  /** Placement of the addon relative to the input or textarea. */
  align?: FoldInputGroupAddonAlign;
}

export interface FoldInputGroupButtonProps extends React.ComponentPropsWithRef<"button"> {
  /** Visual variant inside the paper strip. */
  variant?: FoldInputGroupButtonVariant;
  /** Compact size preset; keeps a 44 px minimum touch target. */
  size?: FoldInputGroupButtonSize;
}

export type FoldInputGroupTextProps = React.ComponentPropsWithRef<"span">;
export type FoldInputGroupInputProps = React.ComponentPropsWithRef<"input">;
export type FoldInputGroupTextareaProps = React.ComponentPropsWithRef<"textarea">;

/**
 * Unified square paper strip combining an input or textarea with prefix,
 * suffix, header, footer, or inline button addons.
 */
export function FoldInputGroup({
  className,
  disabled,
  ref,
  ...props
}: FoldInputGroupProps) {
  return (
    <div
      ref={ref}
      role="group"
      data-slot="input-group"
      data-fold-component="input-group"
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-input-group", className)}
      {...props}
    />
  );
}

export function FoldInputGroupAddon({
  className,
  align = "inline-start",
  onClick,
  ref,
  ...props
}: FoldInputGroupAddonProps) {
  return (
    <div
      ref={ref}
      data-slot="input-group-addon"
      data-align={align}
      className={cn("fold-input-group-addon", className)}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest("button, a, input, textarea, select")) return;
        const control = event.currentTarget
          .closest('[data-slot="input-group"]')
          ?.querySelector<HTMLElement>('[data-slot="input-group-control"]');
        control?.focus();
      }}
      {...props}
    />
  );
}

export function FoldInputGroupButton({
  className,
  type = "button",
  variant = "ghost",
  size = "sm",
  ref,
  ...props
}: FoldInputGroupButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      data-slot="input-group-button"
      data-variant={variant}
      data-size={size}
      className={cn("fold-input-group-button", className)}
      {...props}
    />
  );
}

export function FoldInputGroupText({
  className,
  ref,
  ...props
}: FoldInputGroupTextProps) {
  return (
    <span
      ref={ref}
      data-slot="input-group-text"
      className={cn("fold-input-group-text", className)}
      {...props}
    />
  );
}

export function FoldInputGroupInput({
  className,
  type = "text",
  ref,
  ...props
}: FoldInputGroupInputProps) {
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input-group-control"
      className={cn("fold-input-group-input", className)}
      {...props}
    />
  );
}

export function FoldInputGroupTextarea({
  className,
  ref,
  ...props
}: FoldInputGroupTextareaProps) {
  return (
    <textarea
      ref={ref}
      data-slot="input-group-control"
      className={cn("fold-input-group-textarea", className)}
      {...props}
    />
  );
}
