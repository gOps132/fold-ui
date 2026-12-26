"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldAlertVariant = "default" | "destructive";

export interface FoldAlertProps extends React.ComponentPropsWithRef<"div"> {
  variant?: FoldAlertVariant;
  grain?: number;
}

export function FoldAlert({
  variant = "default",
  grain,
  role = "alert",
  className,
  style,
  ref,
  ...rest
}: FoldAlertProps) {
  return (
    <div
      ref={ref}
      role={role}
      data-slot="alert"
      data-variant={variant}
      style={foldVars(grain, undefined, style)}
      className={cn("fold-sheet fold-alert", className)}
      {...rest}
    />
  );
}

export function FoldAlertTitle({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      data-slot="alert-title"
      className={cn("fold-alert-title", className)}
      {...rest}
    />
  );
}

export function FoldAlertDescription({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      data-slot="alert-description"
      className={cn("fold-alert-desc", className)}
      {...rest}
    />
  );
}

export function FoldAlertAction({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      data-slot="alert-action"
      className={cn("fold-alert-action", className)}
      {...rest}
    />
  );
}
