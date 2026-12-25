"use client";

import * as React from "react";
import { AlertCircle, Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export type FoldTraceStatus = "default" | "running" | "done" | "error";

type TraceContextValue = {
  disabled: boolean;
  speed: number;
};

type TraceLineContextValue = {
  status: FoldTraceStatus;
};

type TraceCollapsibleContextValue = {
  open: boolean;
  disabled: boolean;
  speed: number;
  triggerId: string;
  panelId: string;
  toggle: () => void;
};

const TraceContext = React.createContext<TraceContextValue>({
  disabled: false,
  speed: 1,
});

const TraceLineContext = React.createContext<TraceLineContextValue>({
  status: "default",
});

const TraceCollapsibleContext = React.createContext<TraceCollapsibleContextValue | null>(null);

export type FoldTraceProps = React.OlHTMLAttributes<HTMLOListElement> & {
  disabled?: boolean;
  speed?: number;
};

/**
 * Sequential log of agent steps, tool calls, and reasoning along a vertical
 * paper crease rail. Collapsible entries hinge open from the crease.
 */
export const FoldTrace = React.forwardRef<HTMLOListElement, FoldTraceProps>(
  function FoldTrace({ disabled = false, speed = 1, className, ...rest }, ref) {
    const ctx = React.useMemo(() => ({ disabled, speed }), [disabled, speed]);
    return (
      <TraceContext.Provider value={ctx}>
        <ol
          ref={ref}
          data-fold-component="trace"
          data-disabled={disabled ? "true" : undefined}
          className={cn(
            "fold-trace flex min-w-0 max-w-full list-none flex-col gap-1.5 pl-0",
            disabled && "opacity-60",
            className,
          )}
          {...rest}
        />
      </TraceContext.Provider>
    );
  },
);

export type FoldTraceLineProps = React.LiHTMLAttributes<HTMLLIElement> & {
  status?: FoldTraceStatus;
};

export const FoldTraceLine = React.forwardRef<HTMLLIElement, FoldTraceLineProps>(
  function FoldTraceLine({ status = "default", className, ...rest }, ref) {
    const ctx = React.useMemo(() => ({ status }), [status]);
    return (
      <TraceLineContext.Provider value={ctx}>
        <li
          ref={ref}
          data-fold-trace-line=""
          data-status={status}
          className={cn(
            "fold-trace-line relative flex min-w-0 items-center gap-2.5 border border-transparent px-1 py-1 text-sm text-[var(--fold-ink)]",
            className,
          )}
          {...rest}
        />
      </TraceLineContext.Provider>
    );
  },
);

export type FoldTraceIconProps = React.HTMLAttributes<HTMLSpanElement> & {
  status?: FoldTraceStatus;
};

/**
 * Square cut-paper node along the trace spine. Uses static status marks with
 * no looping motion.
 */
export const FoldTraceIcon = React.forwardRef<HTMLSpanElement, FoldTraceIconProps>(
  function FoldTraceIcon({ status, className, children, ...rest }, ref) {
    const lineCtx = React.useContext(TraceLineContext);
    const resolved = status ?? lineCtx.status;

    const glyph =
      children ??
      (resolved === "done" ? (
        <Check size={12} strokeWidth={2.5} aria-hidden="true" />
      ) : resolved === "error" ? (
        <AlertCircle size={12} strokeWidth={2.2} aria-hidden="true" />
      ) : resolved === "running" ? (
        <span
          aria-hidden="true"
          className="block h-2 w-2 rotate-45 bg-[var(--fold-accent)]"
        />
      ) : (
        <span
          aria-hidden="true"
          className="block h-1.5 w-1.5 bg-[var(--fold-ink-muted)]"
        />
      ));

    return (
      <span
        ref={ref}
        data-fold-trace-icon=""
        data-status={resolved}
        className={cn(
          "fold-trace-icon relative z-10 inline-flex h-6 w-6 shrink-0 items-center justify-center border",
          resolved === "done" &&
            "border-[var(--fold-block-ink)] bg-[var(--fold-block-ink)] text-[var(--fold-on-ink)]",
          resolved === "error" &&
            "border-[var(--fold-accent)] bg-[var(--fold-accent)] text-[var(--fold-accent-ink)]",
          resolved === "running" &&
            "border-[var(--fold-accent)] bg-[var(--fold-surface)] text-[var(--fold-accent)]",
          resolved === "default" &&
            "border-[var(--fold-rule)] bg-[var(--fold-stage)] text-[var(--fold-ink-muted)]",
          className,
        )}
        {...rest}
      >
        {glyph}
      </span>
    );
  },
);

export type FoldTraceTitleProps = React.HTMLAttributes<HTMLSpanElement>;

export const FoldTraceTitle = React.forwardRef<HTMLSpanElement, FoldTraceTitleProps>(
  function FoldTraceTitle({ className, ...rest }, ref) {
    return (
      <span
        ref={ref}
        data-fold-trace-title=""
        className={cn("min-w-0 flex-1 break-words text-sm leading-snug text-[var(--fold-ink)]", className)}
        {...rest}
      />
    );
  },
);

export type FoldTraceCollapsibleProps = React.LiHTMLAttributes<HTMLLIElement> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  status?: FoldTraceStatus;
  disabled?: boolean;
  speed?: number;
};

/**
 * Collapsible trace entry whose detail panel hinges open from its top crease.
 */
export const FoldTraceCollapsible = React.forwardRef<HTMLLIElement, FoldTraceCollapsibleProps>(
  function FoldTraceCollapsible(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      status = "default",
      disabled = false,
      speed,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const trace = React.useContext(TraceContext);
    const idBase = React.useId();
    const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
    const open = controlledOpen ?? internalOpen;
    const isDisabled = disabled || trace.disabled;
    const resolvedSpeed = speed ?? trace.speed;

    const toggle = React.useCallback(() => {
      if (isDisabled) return;
      const next = !open;
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    }, [controlledOpen, isDisabled, onOpenChange, open]);

    const collapsibleCtx = React.useMemo<TraceCollapsibleContextValue>(
      () => ({
        open,
        disabled: isDisabled,
        speed: resolvedSpeed,
        triggerId: `${idBase}-trigger`,
        panelId: `${idBase}-panel`,
        toggle,
      }),
      [idBase, isDisabled, open, resolvedSpeed, toggle],
    );

    const lineCtx = React.useMemo<TraceLineContextValue>(() => ({ status }), [status]);

    return (
      <TraceLineContext.Provider value={lineCtx}>
        <TraceCollapsibleContext.Provider value={collapsibleCtx}>
          <li
            ref={ref}
            data-fold-trace-collapsible=""
            data-open={open ? "true" : "false"}
            data-status={status}
            data-disabled={isDisabled ? "true" : undefined}
            className={cn("fold-trace-collapsible flex min-w-0 flex-col", className)}
            {...rest}
          >
            {children}
          </li>
        </TraceCollapsibleContext.Provider>
      </TraceLineContext.Provider>
    );
  },
);

export type FoldTraceCollapsibleTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const FoldTraceCollapsibleTrigger = React.forwardRef<
  HTMLButtonElement,
  FoldTraceCollapsibleTriggerProps
>(function FoldTraceCollapsibleTrigger(
  { type = "button", disabled, className, onClick, children, ...rest },
  ref,
) {
  const ctx = React.useContext(TraceCollapsibleContext);
  const isDisabled = disabled || Boolean(ctx?.disabled);
  const open = Boolean(ctx?.open);

  return (
    <button
      ref={ref}
      id={ctx?.triggerId}
      type={type}
      disabled={isDisabled}
      aria-expanded={open}
      aria-controls={ctx?.panelId}
      data-fold-trace-trigger=""
      data-open={open ? "true" : "false"}
      className={cn(
        "fold-trace-trigger flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 border border-transparent px-1 py-1 text-left text-sm text-[var(--fold-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) ctx?.toggle();
      }}
      {...rest}
    >
      {children}
      <ChevronRight
        size={15}
        aria-hidden="true"
        className="fold-trace-chevron ml-auto shrink-0 text-[var(--fold-ink-muted)]"
        data-open={open ? "true" : "false"}
      />
    </button>
  );
});

export type FoldTraceCollapsibleContentProps = React.HTMLAttributes<HTMLDivElement> & {
  tone?: SheetTone;
  grain?: number;
};

/**
 * Hinged paper detail panel for a collapsible trace entry. Automatically sets
 * `inert` when folded shut so hidden controls cannot receive focus.
 */
export const FoldTraceCollapsibleContent = React.forwardRef<
  HTMLDivElement,
  FoldTraceCollapsibleContentProps
>(function FoldTraceCollapsibleContent({ tone = "stage", grain, className, children, ...rest }, ref) {
  const ctx = React.useContext(TraceCollapsibleContext);
  const open = Boolean(ctx?.open);

  return (
    <Crease mode="hinge" edge="top" open={open} speed={ctx?.speed ?? 1} className="w-full">
      <div
        ref={ref}
        id={ctx?.panelId}
        role="region"
        aria-labelledby={ctx?.triggerId}
        data-fold-trace-content=""
        className={cn("fold-trace-content ml-4 border-l border-[var(--fold-rule)] pl-[22px] pt-1 pb-2", className)}
        {...rest}
      >
        <Sheet
          tone={tone}
          grain={grain}
          className="border border-[var(--fold-rule)] p-3 text-xs leading-relaxed text-[var(--sheet-fg,var(--fold-ink))]"
        >
          {children}
        </Sheet>
      </div>
    </Crease>
  );
});
