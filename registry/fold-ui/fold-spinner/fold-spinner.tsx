"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldSpinnerSize = "sm" | "md" | "lg";

export type FoldSpinnerProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Current status text announced in the polite live region. */
  status?: string;
  /** Numeric progress value (0 to `max`). Advances the four paper folds continuously. */
  value?: number;
  /** Upper bound for `value`. Defaults to `100`. */
  max?: number;
  /** Discrete step count (0 to `steps`). Used when `value` is omitted. */
  step?: number;
  /** Total number of discrete steps. Defaults to `4`. */
  steps?: number;
  /** Hides the status label visually while keeping it accessible to screen readers. */
  hideLabel?: boolean;
  /** Size of the four-flap square glyph. */
  size?: FoldSpinnerSize;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  /** Mutes the indicator visually. */
  disabled?: boolean;
};

const RAD = Math.PI / 180;

// Each quadrant turns 180° in place clockwise (top-left, top-right, bottom-right, bottom-left).
const FLAP_AXES: Array<{ axis: "X" | "Y"; sign: 1 | -1 }> = [
  { axis: "X", sign: -1 }, // top-left turns vertically
  { axis: "Y", sign: -1 }, // top-right turns horizontally
  { axis: "X", sign: 1 },  // bottom-right turns vertically
  { axis: "Y", sign: 1 },  // bottom-left turns horizontally
];

/**
 * Non-looping progress indicator built from four hinged paper flaps.
 * Folds advance only when `value`, `step`, or `status` changes, paired with
 * a clear polite status readout.
 */
export const FoldSpinner = React.forwardRef<HTMLDivElement, FoldSpinnerProps>(
  function FoldSpinner(
    {
      status = "Waiting",
      value,
      max = 100,
      step,
      steps = 4,
      hideLabel = false,
      size = "md",
      speed,
      disabled = false,
      className,
      ...rest
    },
    ref,
  ) {
    const [statusTrack, setStatusTrack] = React.useState(() => ({
      last: status,
      count: 0,
    }));

    if (status !== statusTrack.last) {
      setStatusTrack({
        last: status,
        count: status ? statusTrack.count + 1 : statusTrack.count,
      });
    }

    const safeMax = max > 0 ? max : 100;
    const safeSteps = steps > 0 ? steps : 4;

    const hasNumeric = value !== undefined;
    const hasStep = step !== undefined;

    const derivedStep = hasStep
      ? clamp(step, 0, safeSteps)
      : statusTrack.count % (safeSteps + 1);

    const targetProgress = hasNumeric
      ? clamp(value / safeMax, 0, 1)
      : clamp(derivedStep / safeSteps, 0, 1);

    const flapsRef = React.useRef<(HTMLSpanElement | null)[]>([]);
    const kScale = speed && speed > 0 ? Math.min(4, Math.max(0.25, speed)) : 1;

    useSpring(
      targetProgress,
      (raw) => {
        const p = clamp(raw, 0, 1);
        const reduced = still();
        for (let i = 0; i < 4; i++) {
          const el = flapsRef.current[i];
          if (!el) continue;
          const local = clamp(p * 4 - i, 0, 1);
          el.dataset.folded = local >= 0.5 ? "true" : "false";
          if (reduced) {
            el.style.transform = "";
            el.style.setProperty("--dim", "0");
            el.style.setProperty("--fold-flap-fade", local >= 0.5 ? "1" : "0");
          } else {
            const angle = local * 180;
            const flapAxis = FLAP_AXES[i];
            if (!flapAxis) continue;
            const { axis, sign } = flapAxis;
            el.style.transform =
              angle > 0.1 ? `rotate${axis}(${(sign * angle).toFixed(2)}deg)` : "";
            el.style.setProperty("--dim", (Math.sin(angle * RAD) * 0.3).toFixed(3));
            el.style.removeProperty("--fold-flap-fade");
          }
        }
      },
      { k: 185 * kScale * kScale, c: 25 * kScale },
    );

    const roundedProgress = Number(targetProgress.toFixed(4));

    return (
      <div
        ref={ref}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-fold-component="spinner"
        data-size={size}
        data-progress={String(roundedProgress)}
        data-step={String(hasNumeric ? Math.round(targetProgress * 4) : derivedStep)}
        data-disabled={disabled ? "true" : undefined}
        className={cn("fold-spinner", className)}
        {...rest}
      >
        <span className="fold-spinner-sheet" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="fold-spinner-cell" data-quadrant={i}>
              <span
                ref={(el) => {
                  flapsRef.current[i] = el;
                }}
                className="fold-spinner-flap"
                data-quadrant={i}
                data-folded={targetProgress * 4 - i >= 0.5 ? "true" : "false"}
              >
                <span className="fold-spinner-face" />
                <span className="fold-spinner-back" />
              </span>
            </span>
          ))}
        </span>
        <span className={cn("fold-spinner-label", hideLabel && "sr-only")}>
          {status}
        </span>
      </div>
    );
  },
);
