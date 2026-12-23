"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Crease } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export type FoldFieldProps = {
  /** Optional explicit input ID. Automatically generated with `useId()` when omitted. */
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
  children: (ariaProps: {
    id: string;
    "aria-invalid": boolean | undefined;
    "aria-describedby": string | undefined;
    required: boolean | undefined;
  }) => React.ReactNode;
};

/**
 * Form field wrapper with a hinged validation slip that unfolds directly
 * beneath the input baseline when `error` is present. Automatically wires
 * unique `id`, `aria-invalid`, and `aria-describedby` attributes.
 */
export function FoldField({
  id: providedId,
  label,
  hint,
  error,
  required,
  speed,
  className,
  children,
}: FoldFieldProps) {
  const generatedId = React.useId();
  const id = providedId ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div
      data-fold-component="field"
      data-invalid={error ? "true" : "false"}
      className={cn("min-w-0", className)}
    >
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="min-w-0 break-words text-sm font-semibold text-[var(--sheet-fg,var(--fold-ink))]">
          {label}
          {required && (
            <span className="ml-1 font-mono text-xs text-[var(--fold-accent)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint && (
          <span id={hintId} className="text-xs text-[var(--sheet-muted,var(--fold-ink-muted))]">
            {hint}
          </span>
        )}
      </div>

      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        required,
      })}

      <Crease
        mode="hinge"
        edge="top"
        open={Boolean(error)}
        speed={speed}
        spring={{ damping: 1, response: 0.28 }}
        creaseOpacity={0.22}
      >
        <p
          id={errorId}
          role="status"
          aria-live="polite"
          className="break-words border border-t-0 border-[var(--fold-accent)] bg-[var(--fold-accent)] px-3 py-1.5 text-xs font-medium text-[var(--fold-accent-ink)]"
        >
          {error ?? ""}
        </p>
      </Crease>
    </div>
  );
}
