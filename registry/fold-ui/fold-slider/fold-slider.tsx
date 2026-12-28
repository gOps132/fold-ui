"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export interface FoldSliderProps
  extends Omit<React.ComponentPropsWithRef<"div">, "defaultValue" | "onChange"> {
  value?: number[];
  defaultValue?: number[];
  onValueChange?: (value: number[]) => void;
  onValueCommit?: (value: number[]) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  orientation?: "horizontal" | "vertical";
  name?: string;
  label?: string;
  formatValue?: (value: number) => string;
  grain?: number;
  speed?: number;
}

function decimals(step: number): number {
  const s = String(step);
  const dot = s.indexOf(".");
  return dot < 0 ? 0 : s.length - dot - 1;
}

function snap(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const clamped = Math.min(max, Math.max(min, raw));
  const steps = Math.round((clamped - min) / safeStep);
  const snapped = Math.min(max, Math.max(min, min + steps * safeStep));
  const d = decimals(safeStep);
  return d > 0 ? Number(snapped.toFixed(d)) : Math.round(snapped);
}

interface ThumbProps {
  index: number;
  count: number;
  val: number;
  min: number;
  max: number;
  lo: number;
  hi: number;
  step: number;
  disabled: boolean;
  orientation: "horizontal" | "vertical";
  label?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  formatValue?: (value: number) => string;
  dragging: boolean;
  onKeyMove: (index: number, next: number) => void;
  onPointerStart: (index: number, e: React.PointerEvent<HTMLSpanElement>) => void;
}

function SliderThumb({
  index,
  count,
  val,
  min,
  max,
  lo,
  hi,
  step,
  disabled,
  orientation,
  label,
  ariaLabel,
  ariaLabelledBy,
  formatValue,
  dragging,
  onKeyMove,
  onPointerStart,
}: ThumbProps) {
  const reduced = useReducedMotion();
  const [focused, setFocused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const showTag = !disabled && (focused || hovered || dragging);

  const tagRef = React.useRef<HTMLSpanElement>(null);
  useSpring(
    showTag ? 1 : 0,
    (p) => {
      const el = tagRef.current;
      if (!el) return;
      if (still()) {
        el.style.transform = "";
        el.style.opacity = showTag ? "1" : "0";
        el.style.visibility = showTag ? "visible" : "hidden";
        return;
      }
      const t = clamp(p);
      const a = (1 - t) * 176;
      el.style.transform = a > 0.1 ? `rotateX(${a.toFixed(2)}deg)` : "";
      el.style.opacity = "";
      el.style.visibility = t < 0.004 ? "hidden" : "visible";
    },
    { k: 210, c: 24 },
  );

  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  const posStyle: React.CSSProperties =
    orientation === "vertical"
      ? { bottom: `${pct}%` }
      : { left: `${pct}%` };

  const baseName = ariaLabel ?? label;
  const computedLabel =
    baseName && count > 1 ? `${baseName} ${index + 1}` : baseName;
  const valueText = formatValue ? formatValue(val) : String(val);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    if (disabled) return;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = val + step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = val - step;
    else if (e.key === "PageUp") next = val + step * 10;
    else if (e.key === "PageDown") next = val - step * 10;
    else if (e.key === "Home") next = lo;
    else if (e.key === "End") next = hi;
    if (next === null) return;
    e.preventDefault();
    const clamped = snap(Math.min(hi, Math.max(lo, next)), min, max, step);
    if (clamped !== val) onKeyMove(index, clamped);
  };

  return (
    <span
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={val}
      aria-valuetext={formatValue ? valueText : undefined}
      aria-orientation={orientation}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabelledBy ? undefined : computedLabel}
      aria-labelledby={ariaLabelledBy}
      data-slot="slider-thumb"
      data-active={showTag ? "true" : "false"}
      style={posStyle}
      className="fold-slider-thumb"
      onKeyDown={handleKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={(e) => onPointerStart(index, e)}
    >
      <span className="fold-slider-square" aria-hidden="true" />
      <span className="fold-slider-tag-stage" aria-hidden="true">
        <span
          ref={tagRef}
          data-fold-paper=""
          data-open={showTag ? "true" : "false"}
          className={cn(
            "fold-slider-tag",
            reduced && "transition-[opacity] duration-[180ms]",
          )}
        >
          <span className="fold-slider-tag-front">{valueText}</span>
          <i className="fold-slider-tag-back" />
        </span>
      </span>
    </span>
  );
}

export function FoldSlider({
  value: controlledValue,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  orientation = "horizontal",
  name,
  label,
  formatValue,
  grain,
  speed,
  className,
  style,
  ref,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...rest
}: FoldSliderProps) {
  const labelId = React.useId();
  const isControlled = controlledValue !== undefined;
  const [innerValue, setInnerValue] = React.useState<number[]>(() =>
    (defaultValue ?? [min]).map((v) => snap(v, min, max, step)),
  );
  const values = React.useMemo(
    () => (isControlled ? controlledValue : innerValue).map((v) => snap(v, min, max, step)),
    [isControlled, controlledValue, innerValue, min, max, step],
  );

  const trackRef = React.useRef<HTMLDivElement>(null);
  const dragIndexRef = React.useRef<number | null>(null);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const latestRef = React.useRef(values);
  React.useEffect(() => {
    latestRef.current = values;
  }, [values]);

  const commit = React.useCallback(
    (next: number[], final: boolean) => {
      const prev = latestRef.current;
      const changed = next.length !== prev.length || next.some((v, i) => v !== prev[i]);
      if (changed) {
        latestRef.current = next;
        if (!isControlled) setInnerValue(next);
        onValueChange?.(next);
      }
      if (final) onValueCommit?.(next);
    },
    [isControlled, onValueChange, onValueCommit],
  );

  const valueFromPointer = React.useCallback(
    (clientX: number, clientY: number) => {
      const track = trackRef.current;
      if (!track) return min;
      const rect = track.getBoundingClientRect();
      const ratio =
        orientation === "vertical"
          ? rect.height > 0
            ? (rect.bottom - clientY) / rect.height
            : 0
          : rect.width > 0
            ? (clientX - rect.left) / rect.width
            : 0;
      return snap(min + clamp(ratio) * (max - min), min, max, step);
    },
    [min, max, step, orientation],
  );

  const updateIndex = React.useCallback(
    (index: number, raw: number, final: boolean) => {
      const curr = latestRef.current;
      const lo = index > 0 ? (curr[index - 1] ?? min) : min;
      const hi = index < curr.length - 1 ? (curr[index + 1] ?? max) : max;
      const clamped = snap(Math.min(hi, Math.max(lo, raw)), min, max, step);
      const next = curr.map((v, i) => (i === index ? clamped : v));
      commit(next, final);
    },
    [min, max, step, commit],
  );

  const startDrag = (index: number, e: React.PointerEvent<HTMLElement>) => {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    dragIndexRef.current = index;
    setDragIndex(index);
    try {
      trackRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // jsdom does not implement pointer capture
    }
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const raw = valueFromPointer(e.clientX, e.clientY);
    const curr = latestRef.current;
    let best = 0;
    let bestDist = Infinity;
    curr.forEach((v, i) => {
      const d = Math.abs(v - raw);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    dragIndexRef.current = best;
    setDragIndex(best);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // jsdom does not implement pointer capture
    }
    updateIndex(best, raw, false);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const idx = dragIndexRef.current;
    if (idx === null || disabled) return;
    updateIndex(idx, valueFromPointer(e.clientX, e.clientY), false);
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const idx = dragIndexRef.current;
    if (idx === null) return;
    dragIndexRef.current = null;
    setDragIndex(null);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    onValueCommit?.(latestRef.current);
  };

  const handleKeyMove = React.useCallback(
    (index: number, nextVal: number) => {
      updateIndex(index, nextVal, true);
    },
    [updateIndex],
  );

  const span = max - min || 1;
  const firstVal = values[0] ?? min;
  const lastVal = values[values.length - 1] ?? min;
  const startPct = values.length > 1 ? ((firstVal - min) / span) * 100 : 0;
  const endPct = ((lastVal - min) / span) * 100;
  const rangeStyle: React.CSSProperties =
    orientation === "vertical"
      ? { bottom: `${startPct}%`, height: `${Math.max(0, endPct - startPct)}%` }
      : { left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` };

  const effectiveLabelledBy = ariaLabelledBy ?? (label ? labelId : undefined);

  return (
    <div
      ref={ref}
      data-slot="slider"
      data-orientation={orientation}
      data-disabled={disabled ? "true" : undefined}
      style={foldVars(grain, speed, style)}
      className={cn("fold-slider", className)}
      {...rest}
    >
      {label ? (
        <div className="fold-slider-head">
          <span id={labelId} className="fold-slider-label">
            {label}
          </span>
          <span className="fold-slider-readout">
            {values.map((v) => (formatValue ? formatValue(v) : String(v))).join(" to ")}
          </span>
        </div>
      ) : null}

      <div
        ref={trackRef}
        data-slot="slider-track"
        className="fold-slider-track-hit"
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
      >
        <div className="fold-slider-track">
          <div data-slot="slider-range" className="fold-slider-range" style={rangeStyle} />
        </div>
        {values.map((val, i) => (
          <SliderThumb
            key={i}
            index={i}
            count={values.length}
            val={val}
            min={min}
            max={max}
            lo={i > 0 ? (values[i - 1] ?? min) : min}
            hi={i < values.length - 1 ? (values[i + 1] ?? max) : max}
            step={step}
            disabled={disabled}
            orientation={orientation}
            label={label}
            ariaLabel={ariaLabel}
            ariaLabelledBy={effectiveLabelledBy}
            formatValue={formatValue}
            dragging={dragIndex === i}
            onKeyMove={handleKeyMove}
            onPointerStart={startDrag}
          />
        ))}
      </div>

      {name
        ? values.map((val, i) => (
            <input key={i} type="hidden" name={name} value={String(val)} />
          ))
        : null}
    </div>
  );
}
