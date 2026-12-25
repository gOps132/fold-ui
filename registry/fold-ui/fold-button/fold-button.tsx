"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { Flap, peeler, still } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldButtonVariant = "primary" | "ink" | "indigo" | "secondary" | "ghost";
export type FoldButtonSize = "lg" | "md" | "sm";

export type FoldButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Visual role on cut paper. `"indigo"` is an alias for `"ink"`. */
  variant?: FoldButtonVariant;
  /** `"sm"`, default `"md"`, or large `"lg"` tactile press scale. */
  size?: FoldButtonSize;
  /** What is on the other side. It shows as the corner lifts, and a press turns the sheet over before `onClick`, and any submit or reset, happens. */
  turned?: React.ReactNode;
  /** Colour of the other side. */
  turnedVariant?: FoldButtonVariant;
};

/**
 * Tactile cut-paper action button with sharp `0px` edges and a two-sided
 * corner that lifts toward the pointer and on keyboard focus.
 */
export const FoldButton = React.forwardRef<HTMLButtonElement, FoldButtonProps>(
  function FoldButton(
    { variant = "primary", size = "md", className, type = "button", turned, turnedVariant, children, ...rest },
    ref,
  ) {
    const box = React.useRef<HTMLButtonElement>(null);
    const under = React.useRef<HTMLSpanElement>(null);
    const flap = React.useRef<SVGSVGElement>(null);
    const peel = React.useRef<ReturnType<typeof peeler> | null>(null);
    /** Set while the press is replayed, once the sheet has turned. */
    const turnedOver = React.useRef(false);
    React.useImperativeHandle(ref, () => box.current!, []);
    React.useEffect(() => {
      const next = peeler(box.current!, under.current!, flap.current!);
      peel.current = next;
      return next.stop;
    }, []);

    const lean = (e: React.PointerEvent<HTMLButtonElement>, press = false) => {
      if (e.pointerType !== "mouse" || rest.disabled) return;
      const r = e.currentTarget.getBoundingClientRect();
      peel.current?.lean(e.clientX - r.left, e.clientY - r.top, press);
    };

    return (
      <button
        ref={box}
        type={type}
        data-fold-component="button"
        data-fold-peel=""
        data-variant={variant}
        data-size={size}
        className={cn(
          "fold-btn min-w-0",
          size === "sm" && "min-h-11 px-3.5 py-2 text-sm",
          className,
        )}
        {...rest}
        onPointerMove={(e) => { rest.onPointerMove?.(e); lean(e); }}
        onPointerDown={(e) => { rest.onPointerDown?.(e); lean(e, true); }}
        onPointerUp={(e) => { rest.onPointerUp?.(e); lean(e); }}
        onPointerLeave={(e) => { rest.onPointerLeave?.(e); peel.current?.rest(); }}
        onBlur={(e) => { rest.onBlur?.(e); peel.current?.rest(); }}
        onFocus={(e) => {
          rest.onFocus?.(e);
          if (!rest.disabled && e.currentTarget.matches(":focus-visible")) peel.current?.pull([1, 0], [-28, 20]);
        }}
        onClick={(e) => {
          const button = e.currentTarget;
          // Without another side, or without motion or layout, the press lands at once. So does
          // a submit the browser is going to refuse: the sheet should not turn over to "Sent".
          const refused = type === "submit" && !button.formNoValidate && !button.form?.noValidate && Array.from((button.form?.elements ?? []) as ArrayLike<HTMLInputElement>).some((f) => f.willValidate && !f.validity.valid);
          if (turnedOver.current || turned === undefined || still() || refused || !button.getClientRects().length) return rest.onClick?.(e);
          // Hold this press back, then click for real, so submit, reset and `preventDefault` work as usual.
          e.preventDefault();
          e.stopPropagation();
          peel.current?.sweep(() => {
            turnedOver.current = true;
            flushSync(() => button.click());
            turnedOver.current = false;
          });
        }}
      >
        {children}
        <span ref={under} className="fold-btn-under" data-variant={turnedVariant ?? variant} aria-hidden="true">
          {turned}
        </span>
        <Flap ref={flap} />
      </button>
    );
  },
);
