"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldMessageAlign = "start" | "end";

type MessageContextValue = {
  align: FoldMessageAlign;
  disabled: boolean;
};

const MessageContext = React.createContext<MessageContextValue>({
  align: "start",
  disabled: false,
});

export type FoldMessageProps = React.HTMLAttributes<HTMLElement> & {
  align?: FoldMessageAlign;
  disabled?: boolean;
};

/**
 * Single conversation turn row with avatar slot, header, body, footer, and
 * action bar. Static paper layout that composes with FoldBubble and FoldAttachment.
 */
export const FoldMessage = React.forwardRef<HTMLElement, FoldMessageProps>(
  function FoldMessage({ align = "start", disabled = false, className, ...rest }, ref) {
    const ctx = React.useMemo(() => ({ align, disabled }), [align, disabled]);
    return (
      <MessageContext.Provider value={ctx}>
        <article
          ref={ref}
          data-fold-component="message"
          data-align={align}
          data-disabled={disabled ? "true" : undefined}
          aria-disabled={disabled || undefined}
          className={cn(
            "fold-message flex min-w-0 max-w-full items-start gap-3",
            align === "end" && "flex-row-reverse",
            disabled && "opacity-55",
            className,
          )}
          {...rest}
        />
      </MessageContext.Provider>
    );
  },
);

export type FoldMessageAvatarProps = React.HTMLAttributes<HTMLDivElement> & {
  src?: string;
  alt?: string;
  fallback?: React.ReactNode;
};

/**
 * Square cut-paper avatar stamp for a message author.
 */
export const FoldMessageAvatar = React.forwardRef<HTMLDivElement, FoldMessageAvatarProps>(
  function FoldMessageAvatar({ src, alt = "", fallback, className, children, ...rest }, ref) {
    const [failed, setFailed] = React.useState(false);
    React.useEffect(() => {
      setFailed(false);
    }, [src]);

    const showImage = Boolean(src) && !failed;

    return (
      <div
        ref={ref}
        data-fold-message-avatar=""
        className={cn(
          "fold-message-avatar flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-[var(--fold-rule)] bg-[var(--fold-stage)] text-xs font-semibold tracking-wider text-[var(--fold-ink)]",
          className,
        )}
        {...rest}
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          (children ?? fallback ?? (alt ? alt.slice(0, 2).toUpperCase() : null))
        )}
      </div>
    );
  },
);

export type FoldMessageContentProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldMessageContent = React.forwardRef<HTMLDivElement, FoldMessageContentProps>(
  function FoldMessageContent({ className, ...rest }, ref) {
    const { align } = React.useContext(MessageContext);
    return (
      <div
        ref={ref}
        data-fold-message-content=""
        data-align={align}
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-1.5",
          align === "end" ? "items-end" : "items-start",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldMessageHeaderProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldMessageHeader = React.forwardRef<HTMLDivElement, FoldMessageHeaderProps>(
  function FoldMessageHeader({ className, ...rest }, ref) {
    const { align } = React.useContext(MessageContext);
    return (
      <div
        ref={ref}
        data-fold-message-header=""
        data-align={align}
        className={cn(
          "flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-[var(--fold-ink-muted)]",
          align === "end" && "flex-row-reverse",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldMessageFooterProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldMessageFooter = React.forwardRef<HTMLDivElement, FoldMessageFooterProps>(
  function FoldMessageFooter({ className, ...rest }, ref) {
    const { align } = React.useContext(MessageContext);
    return (
      <div
        ref={ref}
        data-fold-message-footer=""
        data-align={align}
        className={cn(
          "flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--fold-ink-muted)]",
          align === "end" ? "justify-end" : "justify-start",
          className,
        )}
        {...rest}
      />
    );
  },
);

export type FoldMessageActionsProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Toolbar for per-message controls such as copy or retry.
 */
export const FoldMessageActions = React.forwardRef<HTMLDivElement, FoldMessageActionsProps>(
  function FoldMessageActions(
    { role = "toolbar", "aria-label": ariaLabel = "Message actions", className, ...rest },
    ref,
  ) {
    const { align } = React.useContext(MessageContext);
    return (
      <div
        ref={ref}
        role={role}
        aria-label={ariaLabel}
        data-fold-message-actions=""
        data-align={align}
        className={cn(
          "fold-message-actions flex flex-wrap items-center gap-1 pt-0.5",
          align === "end" ? "justify-end" : "justify-start",
          className,
        )}
        {...rest}
      />
    );
  },
);
