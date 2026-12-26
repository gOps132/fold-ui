"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldKbdProps = React.ComponentPropsWithoutRef<"kbd"> & {
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
};

/**
 * Pressed cut-paper keycap using semantic `<kbd>` with a crisp zero-blur edge.
 */
export const FoldKbd = React.forwardRef<HTMLElement, FoldKbdProps>(function FoldKbd(
  { grain, className, style, children, ...rest },
  ref,
) {
  const vars =
    grain === undefined
      ? style
      : ({ "--fold-grain": Math.min(1, Math.max(0, grain)), ...style } as React.CSSProperties);

  return (
    <kbd
      ref={ref}
      data-slot="kbd"
      data-fold-component="kbd"
      className={cn("fold-kbd", className)}
      style={vars}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center gap-1">{children}</span>
    </kbd>
  );
});

export type FoldKbdGroupProps = React.ComponentPropsWithoutRef<"kbd">;

export const FoldKbdGroup = React.forwardRef<HTMLElement, FoldKbdGroupProps>(function FoldKbdGroup(
  { className, ...rest },
  ref,
) {
  return (
    <kbd
      ref={ref}
      data-slot="kbd-group"
      className={cn("fold-kbd-group", className)}
      {...rest}
    />
  );
});
