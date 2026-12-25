"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldChartDatum = Record<string, string | number>;

export type FoldChartSeriesType = "bar" | "line";

export type FoldChartSeries = {
  key: string;
  label: string;
  type?: FoldChartSeriesType;
  /** CSS colour token (defaults to the palette cycle). */
  color?: string;
};

export type FoldChartConfig = Record<
  string,
  {
    label: string;
    type?: FoldChartSeriesType;
    color?: string;
  }
>;

const SERIES_COLORS = [
  "var(--fold-accent)",
  "var(--fold-back)",
  "var(--fold-ink)",
  "var(--fold-block-2)",
  "var(--fold-block-3)",
] as const;

export type FoldChartProps = Omit<React.ComponentPropsWithoutRef<"figure">, "title"> & {
  /** Chart title, also used as the screen-reader data table caption. */
  title: string;
  /** Optional short subtitle shown under the title. */
  description?: string;
  data: readonly FoldChartDatum[];
  /** Key in each datum holding the x-axis category label. Defaults to `"label"`. */
  categoryKey?: string;
  /** Explicit series definitions. Falls back to `config` entries when omitted. */
  series?: readonly FoldChartSeries[];
  /** shadcn-style config map keyed by series key. */
  config?: FoldChartConfig;
  /** Controlled active column index. */
  activeIndex?: number;
  /** Initial active column index in uncontrolled mode. */
  defaultActiveIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  /** Controlled list of hidden series keys. */
  hiddenSeries?: readonly string[];
  /** Initial hidden series keys in uncontrolled mode. */
  defaultHiddenSeries?: readonly string[];
  onHiddenSeriesChange?: (keys: string[]) => void;
  /** Show interactive legend toggles. Defaults to `true`. */
  showLegend?: boolean;
  /** Label for the category column in the screen-reader table. */
  categoryLabel?: string;
  /** Custom value formatter for axis ticks, readout, and data table. */
  formatValue?: (value: number, seriesKey: string) => string;
  disabled?: boolean;
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
  /** Fold spring speed multiplier, 0.25 to 4. */
  speed?: number;
};

function defaultFormat(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function niceMax(rawMax: number) {
  if (rawMax <= 0) return 10;
  const exp = Math.floor(Math.log10(rawMax));
  const base = 10 ** exp;
  const frac = rawMax / base;
  const nice =
    frac <= 1
      ? 1
      : frac <= 1.5
        ? 1.5
        : frac <= 2
          ? 2
          : frac <= 3
            ? 3
            : frac <= 4
              ? 4
              : frac <= 5
                ? 5
                : frac <= 6
                  ? 6
                  : frac <= 8
                    ? 8
                    : 10;
  return nice * base;
}

type FoldBarProps = {
  heightPct: number;
  color: string;
  hidden: boolean;
  active: boolean;
  seriesKey: string;
  speed?: number;
};

function FoldBar({ heightPct, color, hidden, active, seriesKey, speed }: FoldBarProps) {
  const barRef = React.useRef<HTMLSpanElement>(null);
  const k = 190 * (speed ?? 1);
  const c = 24 * Math.sqrt(speed ?? 1);

  useSpring(
    hidden ? 0 : 1,
    (p) => {
      const el = barRef.current;
      if (!el) return;
      const t = clamp(p);
      if (still()) {
        el.style.transform = "";
        el.style.opacity = t > 0.5 ? "1" : "0";
        el.style.setProperty("--dim", "0");
        return;
      }
      const angle = (1 - t) * 88;
      el.style.transform = angle < 0.08 ? "" : `rotateX(${angle.toFixed(2)}deg)`;
      el.style.opacity = t < 0.02 ? "0" : "1";
      el.style.setProperty("--dim", (Math.sin((angle * Math.PI) / 180) * 0.38).toFixed(3));
    },
    { k, c },
  );

  return (
    <span className="fold-chart-bar-slot">
      <span
        ref={barRef}
        data-slot="chart-bar"
        data-series={seriesKey}
        data-hidden={hidden ? "true" : "false"}
        data-active={active ? "true" : "false"}
        className="fold-chart-bar"
        style={
          {
            height: `${Math.max(2, heightPct)}%`,
            "--bar-color": color,
          } as React.CSSProperties
        }
      >
        <span className="fold-chart-bar-half" aria-hidden="true" />
      </span>
    </span>
  );
}

type FoldLineLayerProps = {
  series: FoldChartSeries;
  color: string;
  points: readonly { x: number; y: number; value: number }[];
  width: number;
  height: number;
  activeIndex: number;
  hidden: boolean;
  speed?: number;
};

function FoldLineLayer({
  series,
  color,
  points,
  width,
  height,
  activeIndex,
  hidden,
  speed,
}: FoldLineLayerProps) {
  const layerRef = React.useRef<HTMLDivElement>(null);
  const k = 180 * (speed ?? 1);
  const c = 23 * Math.sqrt(speed ?? 1);

  useSpring(
    hidden ? 0 : 1,
    (p) => {
      const el = layerRef.current;
      if (!el) return;
      const t = clamp(p);
      if (still()) {
        el.style.transform = "";
        el.style.opacity = t > 0.5 ? "1" : "0";
        return;
      }
      const angle = (1 - t) * 88;
      el.style.transform = angle < 0.08 ? "" : `rotateX(${angle.toFixed(2)}deg)`;
      el.style.opacity = t < 0.02 ? "0" : "1";
    },
    { k, c },
  );

  const polylinePoints = points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");

  return (
    <div
      ref={layerRef}
      data-slot="chart-line-layer"
      data-series={series.key}
      data-hidden={hidden ? "true" : "false"}
      className="fold-chart-line-layer"
    >
      <svg
        className="fold-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        aria-hidden="true"
      >
        {/* Faceted folded-paper triangles below each segment — flat palette fills, no gradients. */}
        {points.slice(0, -1).map((pt, idx) => {
          const next = points[idx + 1];
          const midX = (pt.x + next.x) / 2;
          const midY = (pt.y + next.y) / 2;
          return (
            <g key={idx}>
              <polygon
                points={`${pt.x.toFixed(1)},${height} ${pt.x.toFixed(1)},${pt.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)} ${midX.toFixed(1)},${height}`}
                fill={color}
                fillOpacity="0.16"
              />
              <polygon
                points={`${midX.toFixed(1)},${height} ${midX.toFixed(1)},${midY.toFixed(1)} ${next.x.toFixed(1)},${next.y.toFixed(1)} ${next.x.toFixed(1)},${height}`}
                fill={color}
                fillOpacity="0.09"
              />
              <line
                x1={midX}
                y1={midY}
                x2={midX}
                y2={height}
                stroke={color}
                strokeOpacity="0.28"
                strokeWidth="1"
              />
            </g>
          );
        })}

        {/* Crisp top crease ridge. */}
        <polyline
          data-slot="chart-line"
          data-series={series.key}
          points={polylinePoints}
          fill="none"
          stroke={color}
          strokeWidth="2.25"
          strokeLinejoin="miter"
          strokeLinecap="square"
        />

        {/* Cut-paper square diamond fold vertices. */}
        {points.map((pt, idx) => {
          const isActive = idx === activeIndex;
          const size = isActive ? 9 : 7;
          const half = size / 2;
          return (
            <rect
              key={idx}
              data-slot="chart-point"
              data-active={isActive ? "true" : "false"}
              x={pt.x - half}
              y={pt.y - half}
              width={size}
              height={size}
              transform={`rotate(45 ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}
              fill={isActive ? "var(--fold-surface)" : color}
              stroke={isActive ? color : "var(--fold-surface)"}
              strokeWidth={isActive ? "2" : "1.5"}
            />
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Cut-paper bar and line chart drawn in pure HTML and SVG with zero chart libraries.
 * Bars and line ridges hinge up from the baseline crease, series toggles fold
 * interruptibly, arrow keys step across columns, and a real semantic data table
 * stays available for screen readers.
 */
export const FoldChart = React.forwardRef<HTMLElement, FoldChartProps>(function FoldChart(
  {
    title,
    description,
    data,
    categoryKey = "label",
    series: explicitSeries,
    config,
    activeIndex: controlledActiveIndex,
    defaultActiveIndex = 0,
    onActiveIndexChange,
    hiddenSeries: controlledHiddenSeries,
    defaultHiddenSeries = [],
    onHiddenSeriesChange,
    showLegend = true,
    categoryLabel = "Category",
    formatValue = defaultFormat,
    disabled = false,
    grain,
    speed,
    className,
    style,
    ...rest
  },
  ref,
) {
  const resolvedSeries = React.useMemo<FoldChartSeries[]>(() => {
    if (explicitSeries && explicitSeries.length > 0) {
      return explicitSeries.map((s, idx) => ({
        ...s,
        type: s.type ?? "bar",
        color: s.color ?? config?.[s.key]?.color ?? SERIES_COLORS[idx % SERIES_COLORS.length],
      }));
    }
    if (config) {
      return Object.entries(config).map(([key, cfg], idx) => ({
        key,
        label: cfg.label,
        type: cfg.type ?? "bar",
        color: cfg.color ?? SERIES_COLORS[idx % SERIES_COLORS.length],
      }));
    }
    return [];
  }, [explicitSeries, config]);

  const [uncontrolledActive, setUncontrolledActive] = React.useState(defaultActiveIndex);
  const rawActive = controlledActiveIndex ?? uncontrolledActive;
  const activeIndex = data.length > 0 ? Math.max(0, Math.min(data.length - 1, rawActive)) : 0;

  const [uncontrolledHidden, setUncontrolledHidden] = React.useState<string[]>(() => [
    ...defaultHiddenSeries,
  ]);
  const hiddenList = controlledHiddenSeries ?? uncontrolledHidden;
  const hiddenSet = React.useMemo(() => new Set(hiddenList), [hiddenList]);

  const plotRef = React.useRef<HTMLDivElement>(null);
  const colRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const [plotSize, setPlotSize] = React.useState({ width: 520, height: 196 });

  React.useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box && box.width > 0 && box.height > 0) {
        setPlotSize({ width: Math.round(box.width), height: Math.round(box.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const barSeries = React.useMemo(
    () => resolvedSeries.filter((s) => s.type !== "line"),
    [resolvedSeries],
  );
  const lineSeries = React.useMemo(
    () => resolvedSeries.filter((s) => s.type === "line"),
    [resolvedSeries],
  );

  const maxVal = React.useMemo(() => {
    let peak = 0;
    for (const row of data) {
      for (const s of resolvedSeries) {
        const v = Number(row[s.key] ?? 0);
        if (Number.isFinite(v) && v > peak) peak = v;
      }
    }
    return niceMax(peak);
  }, [data, resolvedSeries]);

  const ticks = React.useMemo(
    () => [maxVal, Math.round((maxVal * 2) / 3), Math.round(maxVal / 3), 0],
    [maxVal],
  );

  const selectIndex = React.useCallback(
    (next: number) => {
      if (disabled || data.length === 0) return;
      const bounded = Math.max(0, Math.min(data.length - 1, next));
      if (bounded === activeIndex) return;
      if (controlledActiveIndex === undefined) setUncontrolledActive(bounded);
      onActiveIndexChange?.(bounded);
    },
    [activeIndex, controlledActiveIndex, data.length, disabled, onActiveIndexChange],
  );

  const toggleSeries = React.useCallback(
    (key: string) => {
      if (disabled) return;
      const next = hiddenSet.has(key)
        ? hiddenList.filter((k) => k !== key)
        : [...hiddenList, key];
      if (controlledHiddenSeries === undefined) setUncontrolledHidden(next);
      onHiddenSeriesChange?.(next);
    },
    [controlledHiddenSeries, disabled, hiddenList, hiddenSet, onHiddenSeriesChange],
  );

  const onColumnKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (disabled || data.length === 0) return;
    let next = -1;
    if (event.key === "ArrowRight") next = (idx + 1) % data.length;
    else if (event.key === "ArrowLeft") next = (idx - 1 + data.length) % data.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = data.length - 1;
    if (next >= 0) {
      event.preventDefault();
      if (next !== idx) {
        const target = colRefs.current[next];
        if (target) target.focus();
        else selectIndex(next);
      }
    }
  };

  const activeDatum = data[activeIndex];
  const activeCategory = activeDatum ? String(activeDatum[categoryKey] ?? "") : "";

  const vars: React.CSSProperties = {
    ...(grain === undefined ? {} : { "--fold-grain": Math.min(1, Math.max(0, grain)) }),
    ...(speed === undefined ? {} : { "--fold-speed": Math.min(4, Math.max(0.25, speed)) }),
    ...style,
  } as React.CSSProperties;

  const headingId = React.useId();

  return (
    <figure
      ref={ref}
      aria-labelledby={headingId}
      data-slot="chart"
      data-fold-component="chart"
      data-disabled={disabled ? "" : undefined}
      className={cn("fold-chart", className)}
      style={vars}
      {...rest}
    >
      <div className="fold-chart-header">
        <div className="min-w-0">
          <figcaption id={headingId} className="fold-chart-title">
            {title}
          </figcaption>
          {description && <p className="fold-chart-description">{description}</p>}
        </div>

        {activeDatum && (
          <div data-slot="chart-readout" className="fold-chart-readout" aria-live="polite">
            <span className="fold-chart-readout-cat">{activeCategory}</span>
            {resolvedSeries.map((s) => {
              if (hiddenSet.has(s.key)) return null;
              const num = Number(activeDatum[s.key] ?? 0);
              return (
                <span key={s.key} className="fold-chart-readout-item">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "fold-chart-swatch",
                      s.type === "line" && "fold-chart-swatch-line",
                    )}
                    style={{ "--swatch-color": s.color } as React.CSSProperties}
                  />
                  <span className="fold-chart-readout-label">{s.label}</span>
                  <strong className="fold-chart-readout-val">{formatValue(num, s.key)}</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {showLegend && resolvedSeries.length > 0 && (
        <div role="group" aria-label="Series visibility" className="fold-chart-legend">
          {resolvedSeries.map((s) => {
            const visible = !hiddenSet.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                disabled={disabled}
                data-slot="chart-legend-item"
                data-series={s.key}
                aria-pressed={visible}
                onClick={() => toggleSeries(s.key)}
                className="fold-chart-legend-btn"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "fold-chart-swatch",
                    s.type === "line" && "fold-chart-swatch-line",
                  )}
                  style={{ "--swatch-color": s.color } as React.CSSProperties}
                />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="fold-chart-body">
        <div className="fold-chart-yaxis" aria-hidden="true">
          {ticks.map((tick, idx) => (
            <span key={idx} className="fold-chart-ytick">
              {formatValue(tick, resolvedSeries[0]?.key ?? "")}
            </span>
          ))}
        </div>

        <div className="fold-chart-plot-wrap">
          <div ref={plotRef} className="fold-chart-plot">
            {/* Horizontal crease grid lines. */}
            <div className="fold-chart-grid" aria-hidden="true">
              {ticks.map((_, idx) => (
                <span key={idx} className="fold-chart-grid-line" />
              ))}
            </div>

            {/* Folded-paper bar columns + interactive hit targets. */}
            <div className="fold-chart-columns">
              {data.map((row, idx) => {
                const cat = String(row[categoryKey] ?? "");
                const isActive = idx === activeIndex;
                const summary = resolvedSeries
                  .filter((s) => !hiddenSet.has(s.key))
                  .map((s) => `${s.label} ${formatValue(Number(row[s.key] ?? 0), s.key)}`)
                  .join(", ");

                return (
                  <button
                    key={`${cat}-${idx}`}
                    ref={(el) => {
                      colRefs.current[idx] = el;
                    }}
                    type="button"
                    disabled={disabled}
                    tabIndex={isActive ? 0 : -1}
                    data-slot="chart-column"
                    data-active={isActive ? "true" : "false"}
                    aria-pressed={isActive}
                    aria-label={`${cat}: ${summary}`}
                    onClick={() => selectIndex(idx)}
                    onMouseEnter={() => selectIndex(idx)}
                    onFocus={() => selectIndex(idx)}
                    onKeyDown={(e) => onColumnKeyDown(e, idx)}
                    className="fold-chart-column"
                  >
                    <span className="fold-chart-bars" aria-hidden="true">
                      {barSeries.map((s) => {
                        const val = Math.max(0, Number(row[s.key] ?? 0));
                        const pct = maxVal > 0 ? (val / maxVal) * 100 : 0;
                        return (
                          <FoldBar
                            key={s.key}
                            seriesKey={s.key}
                            heightPct={pct}
                            color={s.color ?? SERIES_COLORS[0]}
                            hidden={hiddenSet.has(s.key)}
                            active={isActive}
                            speed={speed}
                          />
                        );
                      })}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Folded-paper SVG line ribbons hinged along the baseline. */}
            {lineSeries.map((s) => {
              const count = Math.max(1, data.length);
              const step = plotSize.width / count;
              const padTop = 8;
              const usableH = Math.max(20, plotSize.height - padTop);
              const pts = data.map((row, idx) => {
                const val = Math.max(0, Number(row[s.key] ?? 0));
                const ratio = maxVal > 0 ? val / maxVal : 0;
                return {
                  x: step * (idx + 0.5),
                  y: padTop + usableH * (1 - ratio),
                  value: val,
                };
              });

              return (
                <FoldLineLayer
                  key={s.key}
                  series={s}
                  color={s.color ?? SERIES_COLORS[0]}
                  points={pts}
                  width={plotSize.width}
                  height={plotSize.height}
                  activeIndex={activeIndex}
                  hidden={hiddenSet.has(s.key)}
                  speed={speed}
                />
              );
            })}
          </div>

          {/* X-axis category labels */}
          <div className="fold-chart-xaxis" aria-hidden="true">
            {data.map((row, idx) => (
              <span
                key={idx}
                data-active={idx === activeIndex ? "true" : "false"}
                className="fold-chart-xlabel"
              >
                {String(row[categoryKey] ?? "")}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Real semantic data table for screen readers. */}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{categoryLabel}</th>
            {resolvedSeries.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr key={idx}>
              <th scope="row">{String(row[categoryKey] ?? "")}</th>
              {resolvedSeries.map((s) => (
                <td key={s.key}>{formatValue(Number(row[s.key] ?? 0), s.key)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
});
