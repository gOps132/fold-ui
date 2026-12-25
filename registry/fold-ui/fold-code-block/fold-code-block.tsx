"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

type CodeBlockContextValue = {
  codeRef: React.RefObject<string>;
};

const CodeBlockContext = React.createContext<CodeBlockContextValue | null>(null);

export type FoldCodeBlockProps = React.ComponentPropsWithoutRef<"div"> & {
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
  /** Fold spring speed multiplier, 0.25 to 4. */
  speed?: number;
};

/**
 * Cut-paper code sheet with header, line numbers, diff highlighting,
 * horizontal scrolling on small screens, and a two-sided turning copy slip.
 */
export const FoldCodeBlock = React.forwardRef<HTMLDivElement, FoldCodeBlockProps>(
  function FoldCodeBlock({ grain, speed, className, style, children, ...rest }, ref) {
    const codeRef = React.useRef("");
    const ctx = React.useMemo(() => ({ codeRef }), []);
    const vars: React.CSSProperties = {
      ...(grain === undefined ? {} : { "--fold-grain": Math.min(1, Math.max(0, grain)) }),
      ...(speed === undefined ? {} : { "--fold-speed": Math.min(4, Math.max(0.25, speed)) }),
      ...style,
    } as React.CSSProperties;

    return (
      <CodeBlockContext.Provider value={ctx}>
        <div
          ref={ref}
          data-slot="code-block"
          data-fold-component="code-block"
          className={cn("fold-code-block", className)}
          style={vars}
          {...rest}
        >
          {children}
        </div>
      </CodeBlockContext.Provider>
    );
  },
);

export type FoldCodeBlockHeaderProps = React.ComponentPropsWithoutRef<"div">;

export const FoldCodeBlockHeader = React.forwardRef<HTMLDivElement, FoldCodeBlockHeaderProps>(
  function FoldCodeBlockHeader({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="code-block-header"
        className={cn("fold-code-block-header", className)}
        {...rest}
      />
    );
  },
);

export type FoldCodeBlockTitleProps = React.ComponentPropsWithoutRef<"div">;

export const FoldCodeBlockTitle = React.forwardRef<HTMLDivElement, FoldCodeBlockTitleProps>(
  function FoldCodeBlockTitle({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="code-block-title"
        className={cn("fold-code-block-title", className)}
        {...rest}
      />
    );
  },
);

export type FoldCodeBlockActionsProps = React.ComponentPropsWithoutRef<"div">;

export const FoldCodeBlockActions = React.forwardRef<HTMLDivElement, FoldCodeBlockActionsProps>(
  function FoldCodeBlockActions({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="code-block-actions"
        className={cn("fold-code-block-actions", className)}
        {...rest}
      />
    );
  },
);

export type FoldCodeBlockCopyButtonProps = Omit<
  React.ComponentPropsWithoutRef<"button">,
  "onCopy"
> & {
  /** Text copied to the clipboard. Defaults to the plain text inside `FoldCodeBlockContent`. */
  value?: string;
  /** Controlled copied state. */
  copied?: boolean;
  /** Initial copied state in uncontrolled mode. */
  defaultCopied?: boolean;
  onCopiedChange?: (copied: boolean) => void;
  onCopy?: (value: string) => void;
  /** Milliseconds before the slip turns back in uncontrolled mode. */
  timeout?: number;
  label?: string;
  copiedLabel?: string;
};

export const FoldCodeBlockCopyButton = React.forwardRef<
  HTMLButtonElement,
  FoldCodeBlockCopyButtonProps
>(function FoldCodeBlockCopyButton(
  {
    value,
    copied: controlledCopied,
    defaultCopied = false,
    onCopiedChange,
    onCopy,
    timeout = 2000,
    label = "Copy",
    copiedLabel = "Copied",
    disabled = false,
    onClick,
    className,
    ...rest
  },
  ref,
) {
  const ctx = React.useContext(CodeBlockContext);
  const [uncontrolledCopied, setUncontrolledCopied] = React.useState(defaultCopied);
  const isControlled = controlledCopied !== undefined;
  const isCopied = isControlled ? controlledCopied : uncontrolledCopied;

  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const leafRef = React.useRef<HTMLSpanElement>(null);

  useSpring(
    isCopied ? 1 : 0,
    (p) => {
      const leaf = leafRef.current;
      if (!leaf) return;
      const clamped = clamp(p);
      if (still()) {
        leaf.style.transform = "";
        leaf.style.setProperty("--dim", "0");
        return;
      }
      const angle = clamped * 180;
      leaf.style.transform = angle < 0.05 ? "" : `rotateX(${angle.toFixed(2)}deg)`;
      const shade = Math.sin(clamped * Math.PI) * 0.28;
      leaf.style.setProperty("--dim", shade.toFixed(3));
    },
    { k: 220, c: 24 },
  );

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || disabled) return;

    const text = value ?? ctx?.codeRef.current ?? "";
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    onCopy?.(text);

    if (!isControlled) setUncontrolledCopied(true);
    onCopiedChange?.(true);

    if (timerRef.current !== null) clearTimeout(timerRef.current);
    if (!isControlled && timeout > 0) {
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setUncontrolledCopied(false);
        onCopiedChange?.(false);
      }, timeout);
    }
  };

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      data-slot="code-block-copy"
      data-copied={isCopied ? "true" : "false"}
      aria-label={isCopied ? copiedLabel : `${label} code`}
      className={cn("fold-code-block-copy", className)}
      onClick={handleClick}
      {...rest}
    >
      <span className="fold-code-block-copy-stage" aria-hidden="true">
        <span ref={leafRef} className="fold-code-block-copy-leaf">
          <span className="fold-code-block-copy-front">
            <Copy className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </span>
          <span className="fold-code-block-copy-back">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{copiedLabel}</span>
          </span>
        </span>
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {isCopied ? copiedLabel : ""}
      </span>
    </button>
  );
});

export type FoldCodeBlockContentProps = React.ComponentPropsWithoutRef<"div"> & {
  showLineNumbers?: boolean;
  wrap?: boolean;
};

export const FoldCodeBlockContent = React.forwardRef<HTMLDivElement, FoldCodeBlockContentProps>(
  function FoldCodeBlockContent(
    { showLineNumbers = false, wrap = false, className, children, ...rest },
    ref,
  ) {
    const ctx = React.useContext(CodeBlockContext);
    const codeElRef = React.useRef<HTMLElement>(null);

    React.useLayoutEffect(() => {
      if (!ctx) return;
      if (typeof children === "string") {
        ctx.codeRef.current = children;
      } else if (codeElRef.current) {
        ctx.codeRef.current = codeElRef.current.textContent ?? "";
      }
    }, [ctx, children]);

    const body =
      typeof children === "string" && showLineNumbers
        ? children.split("\n").map((line, idx) => (
            <FoldCodeBlockLine key={idx} lineNumber={idx + 1}>
              {line.length ? line : " "}
            </FoldCodeBlockLine>
          ))
        : children;

    return (
      <div
        ref={ref}
        dir="ltr"
        data-slot="code-block-content"
        data-line-numbers={showLineNumbers ? "true" : "false"}
        data-wrap={wrap ? "true" : "false"}
        className={cn("fold-code-block-content", className)}
        {...rest}
      >
        <pre className="fold-code-block-pre">
          <code ref={codeElRef} className="fold-code-block-code">
            {body}
          </code>
        </pre>
      </div>
    );
  },
);

export type FoldCodeBlockLineVariant = "default" | "added" | "removed" | "highlight";

export type FoldCodeBlockLineProps = React.ComponentPropsWithoutRef<"span"> & {
  lineNumber?: number;
  variant?: FoldCodeBlockLineVariant;
};

export const FoldCodeBlockLine = React.forwardRef<HTMLSpanElement, FoldCodeBlockLineProps>(
  function FoldCodeBlockLine(
    { lineNumber, variant = "default", className, children, ...rest },
    ref,
  ) {
    const marker = variant === "added" ? "+" : variant === "removed" ? "-" : null;

    return (
      <span
        ref={ref}
        data-slot="code-block-line"
        data-variant={variant}
        className={cn("fold-code-block-line", className)}
        {...rest}
      >
        {lineNumber !== undefined && (
          <span
            aria-hidden="true"
            data-slot="code-block-line-number"
            className="fold-code-block-gutter"
          >
            {lineNumber}
          </span>
        )}
        {marker && (
          <span aria-hidden="true" className="fold-code-block-diff-mark">
            {marker}
          </span>
        )}
        <span className="fold-code-block-line-text">{children}</span>
      </span>
    );
  },
);

export type FoldCodeBlockFooterProps = React.ComponentPropsWithoutRef<"div">;

export const FoldCodeBlockFooter = React.forwardRef<HTMLDivElement, FoldCodeBlockFooterProps>(
  function FoldCodeBlockFooter({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="code-block-footer"
        className={cn("fold-code-block-footer", className)}
        {...rest}
      />
    );
  },
);
