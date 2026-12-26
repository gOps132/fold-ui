"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export interface FoldPaginationProps extends React.ComponentPropsWithRef<"nav"> {
  grain?: number;
  speed?: number;
}

export function FoldPagination({
  grain,
  speed,
  className,
  style,
  ref,
  ...rest
}: FoldPaginationProps) {
  return (
    <nav
      ref={ref}
      role="navigation"
      aria-label="pagination"
      data-slot="pagination"
      style={foldVars(grain, speed, style)}
      className={cn("fold-pagination", className)}
      {...rest}
    />
  );
}

export function FoldPaginationContent({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"ul">) {
  return (
    <ul
      ref={ref}
      data-slot="pagination-content"
      className={cn("fold-pagination-list", className)}
      {...rest}
    />
  );
}

export function FoldPaginationItem({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"li">) {
  return (
    <li
      ref={ref}
      data-slot="pagination-item"
      className={cn("fold-pagination-item", className)}
      {...rest}
    />
  );
}

export interface FoldPaginationLinkProps {
  isActive?: boolean;
  disabled?: boolean;
  href?: string;
  className?: string;
  children?: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLElement>;
  "aria-label"?: string;
  ref?: React.Ref<HTMLAnchorElement | HTMLButtonElement>;
}

export function FoldPaginationLink({
  isActive = false,
  disabled = false,
  href,
  className,
  children,
  onClick,
  ref,
  ...rest
}: FoldPaginationLinkProps) {
  const reduced = useReducedMotion();
  const flapRef = React.useRef<HTMLSpanElement>(null);

  useSpring(
    isActive ? 1 : 0,
    (p) => {
      const el = flapRef.current;
      if (!el) return;
      if (still()) {
        el.style.transform = "";
        return;
      }
      const a = clamp(p) * 180;
      el.style.transform = a > 0.1 ? `rotateY(-${a.toFixed(2)}deg)` : "";
    },
    { k: 210, c: 24 },
  );

  const inner = (
    <>
      <span className="fold-pagination-stage" aria-hidden="true">
        <span
          ref={flapRef}
          data-fold-paper=""
          data-active={isActive ? "true" : "false"}
          className={cn(
            "fold-pagination-flap",
            reduced && "transition-[opacity] duration-[180ms]",
          )}
        >
          <i className="fold-pagination-front" />
          <i className="fold-pagination-back" />
        </span>
      </span>
      <span className="fold-pagination-label">{children}</span>
    </>
  );

  if (href !== undefined) {
    return (
      <a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={disabled ? undefined : href}
        aria-current={isActive ? "page" : undefined}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        data-slot="pagination-link"
        data-active={isActive ? "true" : "false"}
        data-disabled={disabled ? "true" : undefined}
        className={cn("fold-pagination-link", className)}
        onClick={(e) => {
          if (disabled) {
            e.preventDefault();
            return;
          }
          onClick?.(e);
        }}
        {...rest}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type="button"
      disabled={disabled}
      aria-current={isActive ? "page" : undefined}
      data-slot="pagination-link"
      data-active={isActive ? "true" : "false"}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-pagination-link", className)}
      onClick={(e) => {
        if (disabled) return;
        onClick?.(e);
      }}
      {...rest}
    >
      {inner}
    </button>
  );
}

export function FoldPaginationPrevious({
  className,
  children,
  ...rest
}: FoldPaginationLinkProps) {
  return (
    <FoldPaginationLink
      aria-label="Go to previous page"
      className={cn("fold-pagination-nav", className)}
      {...rest}
    >
      <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
      <span>{children ?? "Previous"}</span>
    </FoldPaginationLink>
  );
}

export function FoldPaginationNext({
  className,
  children,
  ...rest
}: FoldPaginationLinkProps) {
  return (
    <FoldPaginationLink
      aria-label="Go to next page"
      className={cn("fold-pagination-nav", className)}
      {...rest}
    >
      <span>{children ?? "Next"}</span>
      <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
    </FoldPaginationLink>
  );
}

export function FoldPaginationEllipsis({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"span">) {
  return (
    <span
      ref={ref}
      data-slot="pagination-ellipsis"
      className={cn("fold-pagination-ellipsis", className)}
      {...rest}
    >
      <MoreHorizontal className="size-4" aria-hidden="true" />
      <span className="sr-only">More pages</span>
    </span>
  );
}
