"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldTextDirection = "ltr" | "rtl";

type DirectionContextValue = {
  dir: FoldTextDirection;
  setDir: (next: FoldTextDirection) => void;
  toggleDir: () => void;
  disabled: boolean;
};

const FoldDirectionContext = React.createContext<DirectionContextValue | null>(null);

export type FoldDirectionProps = Omit<React.HTMLAttributes<HTMLDivElement>, "dir"> & {
  /** Controlled reading direction. */
  dir?: FoldTextDirection;
  /** Alias for `dir` matching Base UI / shadcn direction providers. */
  direction?: FoldTextDirection;
  /** Initial direction when uncontrolled. */
  defaultDir?: FoldTextDirection;
  /** Called when the reading direction changes. */
  onDirChange?: (dir: FoldTextDirection) => void;
  /** Prevents direction updates via context controls. */
  disabled?: boolean;
};

/**
 * Provides right-to-left or left-to-right layout direction to descendants via
 * both the native HTML `dir` attribute and React context.
 */
export const FoldDirection = React.forwardRef<HTMLDivElement, FoldDirectionProps>(
  function FoldDirection(
    {
      dir: controlledDir,
      direction: controlledDirection,
      defaultDir = "ltr",
      onDirChange,
      disabled = false,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const controlled = controlledDir ?? controlledDirection;
    const [uncontrolled, setUncontrolled] = React.useState<FoldTextDirection>(defaultDir);
    const resolved: FoldTextDirection = controlled ?? uncontrolled;

    const setDir = React.useCallback(
      (next: FoldTextDirection) => {
        if (disabled || next === resolved) return;
        if (controlled === undefined) setUncontrolled(next);
        onDirChange?.(next);
      },
      [controlled, disabled, onDirChange, resolved],
    );

    const toggleDir = React.useCallback(() => {
      setDir(resolved === "rtl" ? "ltr" : "rtl");
    }, [resolved, setDir]);

    const value = React.useMemo<DirectionContextValue>(
      () => ({ dir: resolved, setDir, toggleDir, disabled }),
      [resolved, setDir, toggleDir, disabled],
    );

    return (
      <FoldDirectionContext.Provider value={value}>
        <div
          ref={ref}
          dir={resolved}
          data-fold-component="direction"
          data-dir={resolved}
          data-disabled={disabled ? "true" : undefined}
          aria-disabled={disabled ? "true" : undefined}
          className={cn("fold-dir", className)}
          {...rest}
        >
          {children}
        </div>
      </FoldDirectionContext.Provider>
    );
  },
);

export const FoldDirectionProvider = FoldDirection;

/** Returns the active reading direction (`"ltr"` or `"rtl"`). */
export function useFoldDirection(localDir?: FoldTextDirection): FoldTextDirection {
  const ctx = React.useContext(FoldDirectionContext);
  return localDir ?? ctx?.dir ?? "ltr";
}

export const useDirection = useFoldDirection;

/** Returns the active reading direction along with setters for interactive controls. */
export function useFoldDirectionControl(): DirectionContextValue {
  const ctx = React.useContext(FoldDirectionContext);
  if (ctx) return ctx;
  return {
    dir: "ltr",
    setDir: () => {},
    toggleDir: () => {},
    disabled: false,
  };
}
