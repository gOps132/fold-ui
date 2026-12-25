"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export type FoldBubbleVariant =
  | "default"
  | "primary"
  | "secondary"
  | "muted"
  | "outline"
  | "destructive"
  | "ghost";

export type FoldBubbleSide = "start" | "end";

const BubbleGroupContext = React.createContext<FoldBubbleSide | undefined>(undefined);
const BubbleSideContext = React.createContext<FoldBubbleSide>("start");

const VARIANT_TONE: Partial<Record<FoldBubbleVariant, SheetTone>> = {
  default: "surface",
  primary: "ink",
  secondary: "celadon",
  muted: "stage",
  destructive: "accent",
};

export type FoldBubbleGroupProps = React.HTMLAttributes<HTMLDivElement> & {
  side?: FoldBubbleSide;
};

/**
 * Groups consecutive message bubbles from the same sender with shared alignment.
 */
export const FoldBubbleGroup = React.forwardRef<HTMLDivElement, FoldBubbleGroupProps>(
  function FoldBubbleGroup({ side = "start", className, ...rest }, ref) {
    return (
      <BubbleGroupContext.Provider value={side}>
        <div
          ref={ref}
          data-fold-component="bubble-group"
          data-side={side}
          className={cn(
            "fold-bubble-group flex min-w-0 flex-col gap-1.5",
            side === "end" ? "items-end" : "items-start",
            className,
          )}
          {...rest}
        />
      </BubbleGroupContext.Provider>
    );
  },
);

export type FoldBubbleProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: FoldBubbleVariant;
  side?: FoldBubbleSide;
  tone?: SheetTone;
  grain?: number;
  disabled?: boolean;
};

/**
 * Framed cut-paper conversational surface. Static paper look with square
 * corners, thin crease rules, and a folded corner mark oriented to the sender.
 */
export const FoldBubble = React.forwardRef<HTMLDivElement, FoldBubbleProps>(
  function FoldBubble(
    {
      variant = "default",
      side,
      tone,
      grain,
      disabled = false,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const groupSide = React.useContext(BubbleGroupContext);
    const resolvedSide: FoldBubbleSide = side ?? groupSide ?? "start";
    const resolvedTone = tone ?? VARIANT_TONE[variant];
    const isTransparent = variant === "outline" || variant === "ghost";

    const content = (
      <BubbleSideContext.Provider value={resolvedSide}>
        {children}
      </BubbleSideContext.Provider>
    );

    if (isTransparent) {
      return (
        <div
          ref={ref}
          data-fold-component="bubble"
          data-variant={variant}
          data-side={resolvedSide}
          data-disabled={disabled ? "true" : undefined}
          aria-disabled={disabled || undefined}
          className={cn(
            "fold-bubble relative min-w-0 max-w-full px-3.5 py-2.5 text-sm leading-relaxed text-[var(--fold-ink)]",
            variant === "outline" && "border border-[var(--fold-rule-strong)] bg-transparent",
            variant === "ghost" && "border border-transparent bg-transparent",
            disabled && "opacity-55",
            className,
          )}
          {...rest}
        >
          {content}
        </div>
      );
    }

    return (
      <div
        ref={ref}
        data-fold-component="bubble"
        data-variant={variant}
        data-side={resolvedSide}
        data-disabled={disabled ? "true" : undefined}
        aria-disabled={disabled || undefined}
        className={cn("min-w-0 max-w-full", disabled && "opacity-55", className)}
        {...rest}
      >
        <Sheet
          tone={resolvedTone ?? "surface"}
          grain={grain}
          data-variant={variant}
          data-side={resolvedSide}
          className={cn(
            "fold-bubble relative min-w-0 max-w-full border px-3.5 py-2.5 text-sm leading-relaxed",
            variant === "default" && "border-[var(--fold-rule)]",
            variant === "muted" && "border-[var(--fold-rule)]",
            variant === "primary" && "border-[var(--fold-block-ink)]",
            variant === "secondary" && "border-[var(--fold-rule)]",
            variant === "destructive" && "border-[var(--fold-accent)]",
          )}
        >
          {content}
        </Sheet>
      </div>
    );
  },
);

export type FoldBubbleContentProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldBubbleContent = React.forwardRef<HTMLDivElement, FoldBubbleContentProps>(
  function FoldBubbleContent({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-fold-bubble-content=""
        className={cn("min-w-0 break-words", className)}
        {...rest}
      />
    );
  },
);

export type FoldBubbleReactionsProps = React.HTMLAttributes<HTMLDivElement> & {
  align?: FoldBubbleSide;
};

/**
 * Reaction strip anchored along the lower crease of a bubble.
 */
export const FoldBubbleReactions = React.forwardRef<HTMLDivElement, FoldBubbleReactionsProps>(
  function FoldBubbleReactions(
    { align, role = "group", "aria-label": ariaLabel = "Reactions", className, ...rest },
    ref,
  ) {
    const bubbleSide = React.useContext(BubbleSideContext);
    const resolvedAlign = align ?? bubbleSide;
    return (
      <div
        ref={ref}
        role={role}
        aria-label={ariaLabel}
        data-fold-bubble-reactions=""
        data-align={resolvedAlign}
        className={cn(
          "fold-bubble-reactions mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--sheet-rule,var(--fold-rule))] pt-1.5 text-xs",
          resolvedAlign === "end" ? "justify-end" : "justify-start",
          className,
        )}
        {...rest}
      />
    );
  },
);
