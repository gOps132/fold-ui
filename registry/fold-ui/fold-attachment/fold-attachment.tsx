"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldAttachmentOrientation = "horizontal" | "vertical";
export type FoldAttachmentSize = "sm" | "md" | "lg";
export type FoldAttachmentStatus = "idle" | "uploading" | "processing" | "error" | "done";

type AttachmentContextValue = {
  orientation: FoldAttachmentOrientation;
  size: FoldAttachmentSize;
  status: FoldAttachmentStatus;
  disabled: boolean;
};

const AttachmentContext = React.createContext<AttachmentContextValue>({
  orientation: "horizontal",
  size: "md",
  status: "idle",
  disabled: false,
});

const AttachmentGroupContext = React.createContext(false);

export type FoldAttachmentGroupProps = React.HTMLAttributes<HTMLDivElement> & {
  orientation?: FoldAttachmentOrientation;
};

/**
 * Arranges multiple attachments in a row or stack with consistent spacing.
 */
export const FoldAttachmentGroup = React.forwardRef<HTMLDivElement, FoldAttachmentGroupProps>(
  function FoldAttachmentGroup({ orientation = "horizontal", className, role = "list", ...rest }, ref) {
    return (
      <AttachmentGroupContext.Provider value={role === "list"}>
        <div
          ref={ref}
          role={role}
          data-fold-component="attachment-group"
          data-orientation={orientation}
          className={cn(
            "fold-attachment-group flex min-w-0 gap-3",
            orientation === "vertical" ? "flex-col" : "flex-wrap items-stretch",
            className,
          )}
          {...rest}
        />
      </AttachmentGroupContext.Provider>
    );
  },
);

export type FoldAttachmentProps = React.HTMLAttributes<HTMLDivElement> & {
  orientation?: FoldAttachmentOrientation;
  size?: FoldAttachmentSize;
  status?: FoldAttachmentStatus;
  /** Upload progress from 0 to 100. Shown as a folded ribbon while uploading. */
  progress?: number;
  /** Error message. Hinges open on a paper slip beneath the attachment. */
  error?: React.ReactNode;
  disabled?: boolean;
  tone?: SheetTone;
  grain?: number;
  speed?: number;
};

/**
 * Cut-paper attachment card for files and images. Upload progress folds along
 * the bottom crease and errors hinge down on a separate paper slip.
 */
export const FoldAttachment = React.forwardRef<HTMLDivElement, FoldAttachmentProps>(
  function FoldAttachment(
    {
      orientation = "horizontal",
      size = "md",
      status = "idle",
      progress,
      error,
      disabled = false,
      tone = "surface",
      grain,
      speed = 1,
      className,
      children,
      role,
      ...rest
    },
    ref,
  ) {
    const inList = React.useContext(AttachmentGroupContext);
    const reduced = useReducedMotion();
    const hasError = Boolean(error);
    const [lastError, setLastError] = React.useState<React.ReactNode>(error ?? null);
    if (error && error !== lastError) setLastError(error);

    const pct = progress === undefined ? undefined : Math.round(clamp(progress, 0, 100));
    const showBar = status === "uploading" && pct !== undefined;
    const fillRef = React.useRef<HTMLSpanElement>(null);
    const fast = clamp(speed, 0.25, 4);

    const spring = useSpring(
      showBar ? pct / 100 : 0,
      (v) => {
        if (fillRef.current) {
          fillRef.current.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(4)})`;
        }
      },
      { k: 160 * fast * fast, c: 22 * fast, eps: 0.002 },
    );

    React.useLayoutEffect(() => {
      if (!fillRef.current) return;
      if (reduced) {
        fillRef.current.style.transform = `scaleX(${showBar ? pct / 100 : 0})`;
      } else {
        fillRef.current.style.transform = `scaleX(${clamp(spring.get(), 0, 1).toFixed(4)})`;
      }
    }, [reduced, showBar, pct, spring]);

    const ctx = React.useMemo<AttachmentContextValue>(
      () => ({ orientation, size, status, disabled }),
      [orientation, size, status, disabled],
    );

    return (
      <AttachmentContext.Provider value={ctx}>
        <div
          ref={ref}
          role={role ?? (inList ? "listitem" : undefined)}
          data-fold-component="attachment"
          data-orientation={orientation}
          data-size={size}
          data-status={status}
          data-disabled={disabled ? "true" : undefined}
          aria-disabled={disabled || undefined}
          className={cn(
            "fold-attachment min-w-0 max-w-full",
            orientation === "vertical" ? "w-56" : "w-full",
            className,
          )}
          {...rest}
        >
          <Sheet
            tone={tone}
            grain={grain}
            speed={speed}
            className={cn(
              "fold-attachment-card relative flex min-w-0 border border-[var(--sheet-rule,var(--fold-rule))]",
              orientation === "vertical" ? "flex-col" : "items-center",
              size === "sm" && "gap-2.5 p-2.5",
              size === "md" && "gap-3 p-3",
              size === "lg" && "gap-4 p-4",
              status === "error" && "border-[var(--fold-accent)]",
              disabled && "opacity-60",
            )}
          >
            {children}
            {showBar && (
              <div
                role="progressbar"
                aria-label="Upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="fold-attachment-progress"
              >
                <span ref={fillRef} className="fold-attachment-progress-fill" />
              </div>
            )}
          </Sheet>

          {lastError !== null && (
            <Crease mode="hinge" edge="top" open={hasError} speed={speed} className="w-full">
              <div
                role={hasError ? "alert" : undefined}
                className="fold-attachment-slip border-x border-b border-[var(--fold-accent)] bg-[var(--fold-accent)] px-3 py-2 text-xs font-medium text-[var(--fold-accent-ink)]"
              >
                {lastError}
              </div>
            </Crease>
          )}
        </div>
      </AttachmentContext.Provider>
    );
  },
);

export type FoldAttachmentMediaProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: "file" | "image";
};

/**
 * Square media preview or file badge slot on the attachment sheet.
 */
export const FoldAttachmentMedia = React.forwardRef<HTMLDivElement, FoldAttachmentMediaProps>(
  function FoldAttachmentMedia({ variant = "file", className, ...rest }, ref) {
    const { orientation, size } = React.useContext(AttachmentContext);
    return (
      <div
        ref={ref}
        data-fold-attachment-media=""
        data-variant={variant}
        className={cn(
          "fold-attachment-media relative flex shrink-0 items-center justify-center overflow-hidden border border-[var(--sheet-rule,var(--fold-rule))] bg-[var(--fold-stage)] text-xs font-medium text-[var(--sheet-muted,var(--fold-ink-muted))]",
          orientation === "vertical"
            ? variant === "image"
              ? "aspect-[4/3] w-full"
              : "h-24 w-full"
            : size === "sm"
              ? "h-10 w-10"
              : size === "lg"
                ? "h-14 w-14"
                : "h-12 w-12",
          variant === "image" && "[&>img]:h-full [&>img]:w-full [&>img]:object-cover",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldAttachmentContentProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldAttachmentContent = React.forwardRef<HTMLDivElement, FoldAttachmentContentProps>(
  function FoldAttachmentContent({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-fold-attachment-content=""
        className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}
        {...rest}
      />
    );
  },
);

export type FoldAttachmentTitleProps = React.HTMLAttributes<HTMLParagraphElement>;

export const FoldAttachmentTitle = React.forwardRef<HTMLParagraphElement, FoldAttachmentTitleProps>(
  function FoldAttachmentTitle({ className, ...rest }, ref) {
    const { size } = React.useContext(AttachmentContext);
    return (
      <p
        ref={ref}
        data-fold-attachment-title=""
        className={cn(
          "truncate font-medium text-[var(--sheet-fg,var(--fold-ink))]",
          size === "sm" ? "text-xs" : size === "lg" ? "text-base" : "text-sm",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldAttachmentDescriptionProps = React.HTMLAttributes<HTMLParagraphElement>;

export const FoldAttachmentDescription = React.forwardRef<
  HTMLParagraphElement,
  FoldAttachmentDescriptionProps
>(function FoldAttachmentDescription({ className, ...rest }, ref) {
  return (
    <p
      ref={ref}
      data-fold-attachment-description=""
      className={cn("truncate text-xs text-[var(--sheet-muted,var(--fold-ink-muted))]", className)}
      {...rest}
    />
  );
});

export type FoldAttachmentActionsProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldAttachmentActions = React.forwardRef<HTMLDivElement, FoldAttachmentActionsProps>(
  function FoldAttachmentActions({ className, ...rest }, ref) {
    const { orientation } = React.useContext(AttachmentContext);
    return (
      <div
        ref={ref}
        data-fold-attachment-actions=""
        className={cn(
          "relative z-10 flex shrink-0 items-center gap-1",
          orientation === "vertical" && "mt-auto justify-end pt-1",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldAttachmentActionProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Inline action button inside an attachment. Keeps a 44px minimum touch target
 * and stays independently clickable above a full-card trigger.
 */
export const FoldAttachmentAction = React.forwardRef<HTMLButtonElement, FoldAttachmentActionProps>(
  function FoldAttachmentAction({ type = "button", disabled, className, onClick, ...rest }, ref) {
    const ctx = React.useContext(AttachmentContext);
    const isDisabled = disabled || ctx.disabled;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        data-fold-attachment-action=""
        className={cn(
          "fold-attachment-action inline-flex min-h-11 min-w-11 items-center justify-center border border-transparent px-2.5 text-xs font-medium text-[var(--sheet-fg,var(--fold-ink))] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:pointer-events-none disabled:opacity-45",
          className,
        )}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.(e);
        }}
        {...rest}
      />
    );
  },
);

export type FoldAttachmentTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Full-card interactive trigger. Covers the attachment sheet while leaving
 * sibling actions above it independently clickable.
 */
export const FoldAttachmentTrigger = React.forwardRef<
  HTMLButtonElement,
  FoldAttachmentTriggerProps
>(function FoldAttachmentTrigger({ type = "button", disabled, className, ...rest }, ref) {
  const ctx = React.useContext(AttachmentContext);
  const isDisabled = disabled || ctx.disabled;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-fold-attachment-trigger=""
      className={cn(
        "fold-attachment-trigger absolute inset-0 z-0 min-h-11 min-w-11 cursor-pointer overflow-hidden bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed",
        className,
      )}
      {...rest}
    />
  );
});
