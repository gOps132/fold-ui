"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldAspectRatioProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Width-to-height ratio (for example `16 / 9`, `4 / 3`, or `1`). Defaults to `16 / 9`. */
  ratio?: number;
  /** Draws a crisp square-cornered paper frame around the content. Defaults to `true`. */
  framed?: boolean;
  /** Mutes the frame visually. */
  disabled?: boolean;
};

/**
 * Static cut-paper frame that holds media or artwork at a fixed width-to-height ratio.
 */
export const FoldAspectRatio = React.forwardRef<HTMLDivElement, FoldAspectRatioProps>(
  function FoldAspectRatio(
    {
      ratio = 16 / 9,
      framed = true,
      disabled = false,
      style,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9;

    return (
      <div
        ref={ref}
        data-fold-component="aspect-ratio"
        data-framed={framed ? "true" : "false"}
        data-disabled={disabled ? "true" : undefined}
        aria-disabled={disabled ? "true" : undefined}
        className={cn("fold-aspect", className)}
        style={
          {
            "--fold-aspect-ratio": String(safeRatio),
            ...style,
          } as React.CSSProperties
        }
        {...rest}
      >
        <div className="fold-aspect-inner">{children}</div>
      </div>
    );
  },
);
