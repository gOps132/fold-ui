"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldFieldProps = {
  /** Optional explicit input ID. Automatically generated with `useId()` when omitted. */
  id?: string;
  label: React.ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  /** How complete the answer is, 0 to 1. When given, the end of the strip folds over as it rises and shows a tick at 1. */
  progress?: number;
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

/** The slip is at least this tall; a longer message makes a taller one. */
const SLIP = 52;

/**
 * A strip of paper to write on. A wrong answer unfolds a slip beneath it, and
 * `progress` turns the end of the strip over. Automatically wires unique `id`,
 * `aria-invalid`, and `aria-describedby` attributes.
 */
export function FoldField({
  id: providedId,
  label,
  hint,
  error,
  required,
  progress,
  speed = 1,
  className,
  children,
}: FoldFieldProps) {
  const generatedId = React.useId();
  const id = providedId ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const reduced = useReducedMotion();
  const fast = Math.max(0.25, Math.min(4, speed));

  // The words stay on the slip while it folds away.
  const [words, setWords] = React.useState(error ?? "");
  if (error && error !== words) setWords(error);
  const [height, setHeight] = React.useState(SLIP);
  const text = React.useRef<HTMLSpanElement>(null);
  const room = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const measure = () => setHeight(Math.max(SLIP, (text.current?.offsetHeight ?? 0) + 16));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The spacer under the strip is as wide as the field, so it tells when the words rewrap.
    const watch = new ResizeObserver(measure);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, [words]);

  const tail = React.useRef<HTMLElement>(null);
  const turn = useSpring(
    (progress ?? 0) * 180,
    (a) => {
      if (tail.current) tail.current.style.transform = reduced ? "" : `rotateY(${-Math.max(0, Math.min(a, 180))}deg)`;
    },
    { k: 120 * fast * fast, c: 17 * fast, eps: 0.05 },
  );
  const slip = React.useRef<(HTMLElement | null)[]>([]);
  const drawSlip = (p: number) => {
    unfold(slip.current, 1, p);
    if (room.current) room.current.style.height = `${Math.max(0, p) * height}px`;
  };
  const drop = useSpring(error ? 1 : 0, drawSlip, { k: 190 * fast * fast, c: 25 * fast });
  React.useLayoutEffect(() => drawSlip(drop.get()));
  React.useLayoutEffect(() => {
    if (tail.current && reduced) tail.current.style.transform = "";
    else turn.set(turn.get());
  }, [reduced, turn]);

  return (
    <div
      data-fold-component="field"
      data-invalid={error ? "true" : "false"}
      className={cn("fold-field min-w-0", className)}
      style={{ "--fold-leaf": `${height}px` } as React.CSSProperties}
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="min-w-0 break-words text-2xl font-medium text-[var(--sheet-fg,var(--fold-ink))]">
          {label}
          {required && (
            <span className="ml-1 text-base text-[var(--fold-accent)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint && (
          <span id={hintId} className="text-sm text-[var(--sheet-muted,var(--fold-ink-muted))]">
            {hint}
          </span>
        )}
      </div>

      <div className="fold-field-strip" data-tail={progress === undefined ? undefined : "true"}>
        {children({
          id,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
          required,
        })}
        {progress !== undefined && (
          <span className="fold-field-tailbox" aria-hidden="true">
            <i ref={tail} className="fold-field-tail" data-done={progress >= 1}>
              <i />
              <i>
                <Check size={28} />
              </i>
            </i>
          </span>
        )}
        <div className="fold-field-slip" aria-hidden="true">
          <Leaves
            at={slip}
            items={[
              <span key="words" ref={text}>
                {words}
              </span>,
            ]}
          />
        </div>
      </div>
      <div ref={room} />
      <p id={errorId} role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </p>
    </div>
  );
}
