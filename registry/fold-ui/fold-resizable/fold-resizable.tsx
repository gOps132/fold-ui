"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldResizableOrientation = "horizontal" | "vertical";

type PanelSpec = {
  id: string;
  defaultSize?: number;
  minSize: number;
  maxSize: number;
  collapsible: boolean;
  collapsedSize: number;
};

type ResizableContextValue = {
  orientation: FoldResizableOrientation;
  sizes: number[];
  specs: PanelSpec[];
  disabled: boolean;
  speed?: number;
  groupRef: React.RefObject<HTMLDivElement | null>;
  resizePair: (handleIndex: number, nextBefore: number) => void;
  togglePair: (handleIndex: number) => void;
};

const ResizableContext = React.createContext<ResizableContextValue | null>(null);
const PanelSlotContext = React.createContext<number>(-1);
const HandleSlotContext = React.createContext<number>(-1);

function isRtlElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  const closest = el.closest("[dir]");
  if (closest) return closest.getAttribute("dir")?.toLowerCase() === "rtl";
  if (typeof getComputedStyle === "function") {
    return getComputedStyle(el).direction === "rtl";
  }
  return false;
}

function normalizeSizes(specs: PanelSpec[], requested?: number[]): number[] {
  const count = specs.length;
  if (count === 0) return [];
  if (requested && requested.length === count) {
    const sum = requested.reduce((acc, v) => acc + Math.max(0, v), 0);
    if (sum > 0) return requested.map((v) => (Math.max(0, v) / sum) * 100);
  }
  const explicit = specs.map((s) => (typeof s.defaultSize === "number" ? Math.max(0, s.defaultSize) : null));
  const used = explicit.reduce<number>((acc, v) => acc + (v ?? 0), 0);
  const unset = explicit.filter((v) => v === null).length;
  const fallback = unset > 0 ? Math.max(0, 100 - used) / unset : 0;
  const raw = explicit.map((v) => (v === null ? fallback : v));
  const sum = raw.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return specs.map(() => 100 / count);
  return raw.map((v) => (v / sum) * 100);
}

export type FoldResizableProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Axis along which panels sit. Defaults to `"horizontal"`. */
  orientation?: FoldResizableOrientation;
  /** Alias for `orientation` matching react-resizable-panels. */
  direction?: FoldResizableOrientation;
  /** Controlled panel sizes in percent (summing to 100). */
  layout?: number[];
  /** Initial panel sizes in percent when uncontrolled. */
  defaultLayout?: number[];
  /** Called with updated panel percentages whenever a crease moves. */
  onLayoutChange?: (sizes: number[]) => void;
  /** Disables pointer and keyboard resizing across all handles. */
  disabled?: boolean;
  /** Spring speed multiplier for the hinged crease tab (0.25 to 4). */
  speed?: number;
};

/**
 * Split-panel container joined by creased paper handles. Supports 1:1 pointer
 * dragging, WAI-ARIA window splitter keyboard controls, RTL horizontal layout,
 * and responsive percentage sizing.
 */
export const FoldResizable = React.forwardRef<HTMLDivElement, FoldResizableProps>(
  function FoldResizable(
    {
      orientation: orientationProp,
      direction: directionProp,
      layout: controlledLayout,
      defaultLayout,
      onLayoutChange,
      disabled = false,
      speed,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const orientation: FoldResizableOrientation = orientationProp ?? directionProp ?? "horizontal";
    const groupRef = React.useRef<HTMLDivElement | null>(null);
    const baseId = React.useId();
    const restoreRef = React.useRef<Record<number, number>>({});

    const setGroupNode = React.useCallback(
      (node: HTMLDivElement | null) => {
        groupRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref && "current" in ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref],
    );

    const { items, specs } = React.useMemo(() => {
      const childList = React.Children.toArray(children);
      const panelSpecs: PanelSpec[] = [];
      let panelCursor = 0;

      for (const child of childList) {
        if (React.isValidElement<FoldResizablePanelProps>(child) && child.type === FoldResizablePanel) {
          const idx = panelCursor++;
          panelSpecs.push({
            id: child.props.id ?? `${baseId}-panel-${idx}`,
            defaultSize: child.props.defaultSize,
            minSize: child.props.minSize ?? 10,
            maxSize: child.props.maxSize ?? 90,
            collapsible: Boolean(child.props.collapsible),
            collapsedSize: child.props.collapsedSize ?? 0,
          });
        }
      }
      return { items: childList, specs: panelSpecs };
    }, [children, baseId]);

    const [internalSizes, setInternalSizes] = React.useState<number[]>(() =>
      normalizeSizes(specs, defaultLayout),
    );

    const sizes = React.useMemo(() => {
      if (controlledLayout && controlledLayout.length === specs.length) {
        return controlledLayout;
      }
      if (internalSizes.length === specs.length) return internalSizes;
      return normalizeSizes(specs, defaultLayout);
    }, [controlledLayout, internalSizes, specs, defaultLayout]);

    const sizesRef = React.useRef(sizes);
    sizesRef.current = sizes;

    const specsRef = React.useRef(specs);
    specsRef.current = specs;

    const commitSizes = React.useCallback(
      (next: number[]) => {
        if (controlledLayout === undefined) setInternalSizes(next);
        onLayoutChange?.(next);
      },
      [controlledLayout, onLayoutChange],
    );

    const resizePair = React.useCallback(
      (handleIndex: number, desiredBefore: number) => {
        if (disabled) return;
        const current = sizesRef.current;
        const list = specsRef.current;
        if (handleIndex < 0 || handleIndex + 1 >= current.length) return;
        const a = list[handleIndex];
        const b = list[handleIndex + 1];
        const curA = current[handleIndex];
        const curB = current[handleIndex + 1];
        if (!a || !b || curA === undefined || curB === undefined) return;
        const pairTotal = curA + curB;

        const floorA = a.collapsible ? a.collapsedSize : a.minSize;
        const minBefore = Math.max(floorA, pairTotal - b.maxSize);
        const maxBefore = Math.min(a.maxSize, pairTotal - (b.collapsible ? b.collapsedSize : b.minSize));
        let nextA = clamp(desiredBefore, minBefore, maxBefore);

        if (a.collapsible && nextA < a.minSize) {
          const mid = (a.collapsedSize + a.minSize) / 2;
          nextA = nextA < mid ? a.collapsedSize : a.minSize;
        }
        const nextB = pairTotal - nextA;
        if (Math.abs(nextA - curA) < 0.01) return;

        const next = current.slice();
        next[handleIndex] = Number(nextA.toFixed(2));
        next[handleIndex + 1] = Number(nextB.toFixed(2));
        commitSizes(next);
      },
      [commitSizes, disabled],
    );

    const togglePair = React.useCallback(
      (handleIndex: number) => {
        if (disabled) return;
        const current = sizesRef.current;
        const list = specsRef.current;
        if (handleIndex < 0 || handleIndex + 1 >= current.length) return;
        const a = list[handleIndex];
        const b = list[handleIndex + 1];
        const curA = current[handleIndex];
        const curB = current[handleIndex + 1];
        if (!a || !b || curA === undefined || curB === undefined) return;
        const pairTotal = curA + curB;
        const floorA = a.collapsible ? a.collapsedSize : a.minSize;
        const minBefore = Math.max(floorA, pairTotal - b.maxSize);

        if (curA <= minBefore + 0.5) {
          const target = restoreRef.current[handleIndex] ?? a.defaultSize ?? pairTotal / 2;
          resizePair(handleIndex, Math.max(target, a.minSize));
        } else {
          restoreRef.current[handleIndex] = curA;
          resizePair(handleIndex, minBefore);
        }
      },
      [disabled, resizePair],
    );

    const ctxValue = React.useMemo<ResizableContextValue>(
      () => ({
        orientation,
        sizes,
        specs,
        disabled,
        speed,
        groupRef,
        resizePair,
        togglePair,
      }),
      [orientation, sizes, specs, disabled, speed, resizePair, togglePair],
    );

    let pIdx = 0;
    let hIdx = 0;

    return (
      <ResizableContext.Provider value={ctxValue}>
        <div
          ref={setGroupNode}
          data-fold-component="resizable"
          data-orientation={orientation}
          data-disabled={disabled ? "true" : undefined}
          className={cn("fold-resize", className)}
          {...rest}
        >
          {items.map((child, idx) => {
            if (React.isValidElement(child) && child.type === FoldResizablePanel) {
              const slot = pIdx++;
              return (
                <PanelSlotContext.Provider key={child.key ?? `p-${idx}`} value={slot}>
                  {child}
                </PanelSlotContext.Provider>
              );
            }
            if (React.isValidElement(child) && child.type === FoldResizableHandle) {
              const slot = hIdx++;
              return (
                <HandleSlotContext.Provider key={child.key ?? `h-${idx}`} value={slot}>
                  {child}
                </HandleSlotContext.Provider>
              );
            }
            return child;
          })}
        </div>
      </ResizableContext.Provider>
    );
  },
);

export const FoldResizablePanelGroup = FoldResizable;

export type FoldResizablePanelProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Initial percentage size when uncontrolled. */
  defaultSize?: number;
  /** Minimum percentage size (default `10`). */
  minSize?: number;
  /** Maximum percentage size (default `90`). */
  maxSize?: number;
  /** Allows collapsing below `minSize` down to `collapsedSize`. */
  collapsible?: boolean;
  /** Size when collapsed (default `0`). */
  collapsedSize?: number;
};

/**
 * Single panel inside `FoldResizable`.
 */
export const FoldResizablePanel = React.forwardRef<HTMLDivElement, FoldResizablePanelProps>(
  function FoldResizablePanel(
    {
      defaultSize: _defaultSize,
      minSize: _minSize,
      maxSize: _maxSize,
      collapsible: _collapsible,
      collapsedSize: _collapsedSize,
      id: idProp,
      style,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    void _defaultSize;
    void _minSize;
    void _maxSize;
    void _collapsible;
    void _collapsedSize;

    const ctx = React.useContext(ResizableContext);
    const index = React.useContext(PanelSlotContext);
    const size = ctx && index >= 0 ? ctx.sizes[index] : undefined;
    const spec = ctx && index >= 0 ? ctx.specs[index] : undefined;
    const collapsed = spec ? Boolean(spec.collapsible && (size ?? 100) <= spec.collapsedSize + 0.5) : false;

    return (
      <div
        ref={ref}
        id={idProp ?? spec?.id}
        data-fold-resize-panel=""
        data-collapsed={collapsed ? "true" : undefined}
        className={cn("fold-resize-panel", className)}
        style={{
          ...(size !== undefined
            ? size <= 0.01
              ? { flexBasis: "0%", flexGrow: 0, flexShrink: 0 }
              : { flexBasis: "0%", flexGrow: size, flexShrink: 1 }
            : undefined),
          ...style,
        }}
        {...rest}
      >
        {children}
      </div>
    );
  },
);

export type FoldResizableHandleProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Renders the visible hinged paper crease tab in the middle of the seam. Defaults to `true`. */
  withHandle?: boolean;
  /** Accessible name for the splitter control. */
  label?: string;
  /** Disables this handle independently. */
  disabled?: boolean;
};

const RAD = Math.PI / 180;

/**
 * Draggable and keyboard-accessible WAI-ARIA window splitter between two
 * `FoldResizablePanel` panes. Lifts a hinged paper crease tab while active.
 */
export const FoldResizableHandle = React.forwardRef<HTMLDivElement, FoldResizableHandleProps>(
  function FoldResizableHandle(
    {
      withHandle = true,
      label = "Resize panels",
      disabled: handleDisabled = false,
      className,
      onKeyDown,
      onFocus,
      onBlur,
      onPointerDown,
      ...rest
    },
    ref,
  ) {
    const ctx = React.useContext(ResizableContext);
    const index = React.useContext(HandleSlotContext);
    const seamRef = React.useRef<HTMLSpanElement>(null);
    const [active, setActive] = React.useState(false);
    const [focused, setFocused] = React.useState(false);

    const orientation = ctx?.orientation ?? "horizontal";
    const isHorizontalGroup = orientation === "horizontal";
    const disabled = Boolean(ctx?.disabled || handleDisabled);

    const beforeSize = ctx && index >= 0 ? ctx.sizes[index] ?? 50 : 50;
    const afterSize = ctx && index >= 0 ? ctx.sizes[index + 1] ?? 50 : 50;
    const beforeSpec = ctx && index >= 0 ? ctx.specs[index] : undefined;
    const afterSpec = ctx && index >= 0 ? ctx.specs[index + 1] : undefined;

    const pairTotal = beforeSize + afterSize;
    const minVal = beforeSpec
      ? Math.round(
          Math.max(
            beforeSpec.collapsible ? beforeSpec.collapsedSize : beforeSpec.minSize,
            pairTotal - (afterSpec?.maxSize ?? 90),
          ),
        )
      : 10;
    const maxVal = beforeSpec
      ? Math.round(
          Math.min(
            beforeSpec.maxSize,
            pairTotal - (afterSpec?.collapsible ? afterSpec.collapsedSize : (afterSpec?.minSize ?? 10)),
          ),
        )
      : 90;

    const kScale = ctx?.speed && ctx.speed > 0 ? Math.min(4, Math.max(0.25, ctx.speed)) : 1;

    useSpring(
      active ? 1 : focused ? 0.55 : 0,
      (raw) => {
        const p = clamp(raw, 0, 1);
        const seam = seamRef.current;
        if (!seam) return;
        if (still()) {
          seam.style.transform = "";
          seam.style.setProperty("--dim", "0");
        } else {
          const angle = p * 34;
          seam.style.transform =
            angle > 0.1
              ? isHorizontalGroup
                ? `rotateY(${angle.toFixed(2)}deg)`
                : `rotateX(${(-angle).toFixed(2)}deg)`
              : "";
          seam.style.setProperty("--dim", (Math.sin(angle * RAD) * 0.22).toFixed(3));
        }
      },
      { k: 240 * kScale * kScale, c: 26 * kScale },
    );

    // Ends a drag that is still running when the handle unmounts.
    const endDragRef = React.useRef<(() => void) | null>(null);
    React.useEffect(() => () => endDragRef.current?.(), []);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerDown?.(e);
      if (disabled || !ctx || index < 0) return;
      const groupEl = ctx.groupRef.current;
      if (!groupEl) return;
      e.preventDefault();

      const rect = groupEl.getBoundingClientRect();
      const span = Math.max(1, isHorizontalGroup ? rect.width : rect.height);
      const startCoord = isHorizontalGroup ? e.clientX : e.clientY;
      const startBefore = ctx.sizes[index] ?? 50;
      const rtl = isHorizontalGroup && isRtlElement(groupEl);
      const axisSign = rtl ? -1 : 1;

      setActive(true);
      e.currentTarget.focus();

      const onMove = (ev: PointerEvent) => {
        const deltaPx = (isHorizontalGroup ? ev.clientX : ev.clientY) - startCoord;
        const deltaPct = ((deltaPx * axisSign) / span) * 100;
        ctx.resizePair(index, startBefore + deltaPct);
      };

      const onUp = () => {
        setActive(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        endDragRef.current = null;
      };
      endDragRef.current = onUp;

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      if (disabled || !ctx || index < 0) return;
      const step = e.shiftKey ? 15 : 5;
      const rtl = isHorizontalGroup && isRtlElement(ctx.groupRef.current);
      const axisSign = rtl ? -1 : 1;

      if (isHorizontalGroup && e.key === "ArrowRight") {
        e.preventDefault();
        ctx.resizePair(index, beforeSize + step * axisSign);
      } else if (isHorizontalGroup && e.key === "ArrowLeft") {
        e.preventDefault();
        ctx.resizePair(index, beforeSize - step * axisSign);
      } else if (!isHorizontalGroup && e.key === "ArrowDown") {
        e.preventDefault();
        ctx.resizePair(index, beforeSize + step);
      } else if (!isHorizontalGroup && e.key === "ArrowUp") {
        e.preventDefault();
        ctx.resizePair(index, beforeSize - step);
      } else if (e.key === "Home") {
        e.preventDefault();
        ctx.resizePair(index, minVal);
      } else if (e.key === "End") {
        e.preventDefault();
        ctx.resizePair(index, maxVal);
      } else if (e.key === "Enter") {
        e.preventDefault();
        ctx.togglePair(index);
      }
    };

    return (
      <div
        ref={ref}
        role="separator"
        aria-orientation={isHorizontalGroup ? "vertical" : "horizontal"}
        aria-label={label}
        aria-valuenow={Math.round(beforeSize)}
        aria-valuemin={minVal}
        aria-valuemax={maxVal}
        aria-controls={beforeSpec?.id}
        aria-disabled={disabled ? "true" : undefined}
        tabIndex={disabled ? -1 : 0}
        data-fold-resize-handle=""
        data-orientation={orientation}
        data-active={active ? "true" : "false"}
        data-disabled={disabled ? "true" : undefined}
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={cn("fold-resize-handle", className)}
        {...rest}
      >
        <span className="fold-resize-line" aria-hidden="true" />
        {withHandle ? (
          <span ref={seamRef} className="fold-resize-seam" aria-hidden="true">
            <span className="fold-resize-grip" />
            <span className="fold-resize-grip" />
          </span>
        ) : null}
      </div>
    );
  },
);
