"use client";

import * as React from "react";
import { AlertCircle, AlertTriangle, Check, CircleDashed, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

const ease = (t: number) => t * t * (3 - 2 * t);

export type FoldToastVariant = "default" | "success" | "error" | "info" | "warning" | "loading";

export type FoldSonnerPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type FoldToastAction = {
  label: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

export type FoldToastCancel = {
  label: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

export type FoldToastOptions = {
  id?: string;
  description?: React.ReactNode;
  duration?: number;
  action?: FoldToastAction;
  cancel?: FoldToastCancel;
  dismissible?: boolean;
  onDismiss?: (toast: FoldToastRecord) => void;
  onAutoClose?: (toast: FoldToastRecord) => void;
  className?: string;
};

export type FoldToastRecord = {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  variant: FoldToastVariant;
  duration?: number;
  action?: FoldToastAction;
  cancel?: FoldToastCancel;
  dismissible: boolean;
  closing: boolean;
  onDismiss?: (toast: FoldToastRecord) => void;
  onAutoClose?: (toast: FoldToastRecord) => void;
  className?: string;
  seq: number;
};

export type FoldPromiseData<T> = {
  loading: React.ReactNode;
  success: React.ReactNode | ((data: T) => React.ReactNode);
  error: React.ReactNode | ((error: unknown) => React.ReactNode);
  description?: React.ReactNode;
  duration?: number;
  action?: FoldToastAction;
  cancel?: FoldToastCancel;
  id?: string;
};

type Listener = () => void;

const listeners = new Set<Listener>();
const removeTimers = new Map<string, ReturnType<typeof setTimeout>>();
let records: FoldToastRecord[] = [];
let nextId = 1;
let nextSeq = 1;

function emit() {
  listeners.forEach((fn) => fn());
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return records;
}

const EMPTY_RECORDS: FoldToastRecord[] = [];
function getServerSnapshot() {
  return EMPTY_RECORDS;
}

function removeRecord(id: string) {
  const timer = removeTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    removeTimers.delete(id);
  }
  const next = records.filter((item) => item.id !== id);
  if (next.length !== records.length) {
    records = next;
    emit();
  }
}

function scheduleRemove(id: string, delayMs = 360) {
  const existing = removeTimers.get(id);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    removeTimers.delete(id);
    removeRecord(id);
  }, delayMs);
  removeTimers.set(id, timer);
}

function pushRecord(
  title: React.ReactNode,
  variant: FoldToastVariant,
  options: FoldToastOptions = {},
): string {
  const id = options.id ?? `fold-toast-${nextId++}`;
  const seq = nextSeq++;
  const existingTimer = removeTimers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    removeTimers.delete(id);
  }
  const existingIdx = records.findIndex((item) => item.id === id);
  const nextRecord: FoldToastRecord = {
    id,
    title,
    description: options.description,
    variant,
    duration: options.duration ?? (variant === "loading" ? Infinity : undefined),
    action: options.action,
    cancel: options.cancel,
    dismissible: options.dismissible ?? true,
    closing: false,
    onDismiss: options.onDismiss,
    onAutoClose: options.onAutoClose,
    className: options.className,
    seq,
  };
  if (existingIdx >= 0) {
    const copy = records.slice();
    copy[existingIdx] = nextRecord;
    records = copy;
  } else {
    records = [nextRecord, ...records];
  }
  emit();
  return id;
}

function dismissRecord(id?: string, reason: "manual" | "auto" = "manual") {
  let changed = false;
  const toNotify: FoldToastRecord[] = [];
  const next = records.map((item) => {
    if (id !== undefined && item.id !== id) return item;
    if (item.closing) return item;
    changed = true;
    const updated = { ...item, closing: true };
    toNotify.push(updated);
    scheduleRemove(item.id);
    return updated;
  });
  if (!changed) return;
  records = next;
  emit();
  for (const item of toNotify) {
    if (reason === "auto") item.onAutoClose?.(item);
    else item.onDismiss?.(item);
  }
}

function clearRecords() {
  for (const timer of removeTimers.values()) clearTimeout(timer);
  removeTimers.clear();
  if (records.length > 0) {
    records = [];
    emit();
  }
}

export type FoldToastFn = ((title: React.ReactNode, options?: FoldToastOptions) => string) & {
  success: (title: React.ReactNode, options?: FoldToastOptions) => string;
  error: (title: React.ReactNode, options?: FoldToastOptions) => string;
  info: (title: React.ReactNode, options?: FoldToastOptions) => string;
  warning: (title: React.ReactNode, options?: FoldToastOptions) => string;
  loading: (title: React.ReactNode, options?: FoldToastOptions) => string;
  promise: <T>(promise: Promise<T> | (() => Promise<T>), data: FoldPromiseData<T>) => string;
  dismiss: (id?: string) => void;
  clear: () => void;
};

/**
 * Imperative toast trigger for FoldSonner. Pushes paper slips into the active
 * toaster stack without any external toast library.
 */
export const toast: FoldToastFn = Object.assign(
  (title: React.ReactNode, options?: FoldToastOptions) => pushRecord(title, "default", options),
  {
    success: (title: React.ReactNode, options?: FoldToastOptions) =>
      pushRecord(title, "success", options),
    error: (title: React.ReactNode, options?: FoldToastOptions) =>
      pushRecord(title, "error", options),
    info: (title: React.ReactNode, options?: FoldToastOptions) =>
      pushRecord(title, "info", options),
    warning: (title: React.ReactNode, options?: FoldToastOptions) =>
      pushRecord(title, "warning", options),
    loading: (title: React.ReactNode, options?: FoldToastOptions) =>
      pushRecord(title, "loading", options),
    promise<T>(promise: Promise<T> | (() => Promise<T>), data: FoldPromiseData<T>) {
      const id = pushRecord(data.loading, "loading", {
        id: data.id,
        description: data.description,
        duration: Infinity,
      });
      const task = typeof promise === "function" ? promise() : promise;
      Promise.resolve(task)
        .then((value) => {
          const msg = typeof data.success === "function" ? data.success(value) : data.success;
          pushRecord(msg, "success", {
            id,
            description: data.description,
            duration: data.duration,
            action: data.action,
            cancel: data.cancel,
          });
        })
        .catch((err) => {
          const msg = typeof data.error === "function" ? data.error(err) : data.error;
          pushRecord(msg, "error", {
            id,
            description: data.description,
            duration: data.duration,
            action: data.action,
            cancel: data.cancel,
          });
        });
      return id;
    },
    dismiss: (id?: string) => dismissRecord(id, "manual"),
    clear: () => clearRecords(),
  },
);

function VariantIcon({ variant }: { variant: FoldToastVariant }) {
  if (variant === "success") return <Check className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (variant === "error") return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (variant === "info") return <Info className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (variant === "warning") return <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (variant === "loading") return <CircleDashed className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return null;
}

type SonnerSlipProps = {
  record: FoldToastRecord;
  index: number;
  expanded: boolean;
  paused: boolean;
  defaultDuration: number;
  closeButton: boolean;
  isTopPosition: boolean;
  reduced: boolean;
  speed?: number;
};

function SonnerSlip({
  record,
  index,
  expanded,
  paused,
  defaultDuration,
  closeButton,
  isTopPosition,
  reduced,
  speed,
}: SonnerSlipProps) {
  const shown = !record.closing;
  const duration = record.duration ?? defaultDuration;
  const timed = Number.isFinite(duration) && duration > 0;
  const marks = timed ? clamp(Math.round(duration / 1000), 1, 10) : 0;

  const [on, setOn] = React.useState(marks);
  const [tracked, setTracked] = React.useState({ seq: record.seq, marks });
  if (tracked.seq !== record.seq || tracked.marks !== marks) {
    setTracked({ seq: record.seq, marks });
    setOn(marks);
  }

  const leftRef = React.useRef(timed ? duration : Infinity);
  React.useEffect(() => {
    leftRef.current = timed ? duration : Infinity;
  }, [record.seq, duration, timed]);

  React.useEffect(() => {
    if (!shown || !timed || paused) return;
    const started = performance.now();
    const step = duration / Math.max(1, marks);
    let timer: ReturnType<typeof setTimeout>;
    const tick = (remaining: number) => {
      const count = Math.max(1, Math.ceil(remaining / step));
      const delay = Math.max(1, remaining - (count - 1) * step);
      timer = setTimeout(() => {
        const now = leftRef.current - (performance.now() - started);
        if (now <= 1) {
          dismissRecord(record.id, "auto");
          return;
        }
        setOn(Math.ceil(now / step));
        tick(now);
      }, delay);
    };
    tick(leftRef.current);
    return () => {
      clearTimeout(timer);
      leftRef.current = Math.max(0, leftRef.current - (performance.now() - started));
    };
  }, [shown, timed, paused, duration, marks, record.id, record.seq]);

  const slipRef = React.useRef<HTMLDivElement | null>(null);
  const turnRef = React.useRef<HTMLDivElement | null>(null);
  const enteredRef = React.useRef(false);

  const effSpeed = speed ?? 1;
  const motion = useSpring(
    shown ? 1 : 0,
    (p) => {
      const sheet = slipRef.current;
      if (!sheet) return;
      if (reduced) {
        sheet.style.visibility = "visible";
        sheet.style.transform = "";
        if (turnRef.current) turnRef.current.style.transform = "";
        return;
      }
      sheet.style.visibility = p >= 0.004 ? "visible" : "hidden";
      const dirSign = isTopPosition ? -1 : 1;
      sheet.style.transform = `rotateX(${(dirSign * (1 - ease(clamp(p / 0.6))) * 92).toFixed(2)}deg)`;
      if (turnRef.current) {
        turnRef.current.style.transform = `rotateY(${(-(1 - ease(clamp((p - 0.45) / 0.55))) * 179).toFixed(2)}deg)`;
      }
      if (!shown && p <= 0.004) {
        removeRecord(record.id);
      }
    },
    { k: 120 * effSpeed ** 2, c: 21 * effSpeed },
  );

  React.useLayoutEffect(() => {
    if (enteredRef.current) return;
    enteredRef.current = true;
    if (!reduced && shown) {
      motion.set(0);
      motion.to(1);
    }
  }, [motion, reduced, shown]);

  const urgent = record.variant === "error" || record.variant === "warning";
  const collapsedOffset = !expanded && index > 0 ? index * 8 : 0;
  const collapsedScale = !expanded && index > 0 ? Math.max(0.92, 1 - index * 0.03) : 1;

  const itemStyle: React.CSSProperties = reduced
    ? {
        opacity: shown ? 1 : 0,
        transition: "opacity 180ms ease",
      }
    : {
        perspective: 900,
        transform:
          !expanded && index > 0
            ? `translateY(${isTopPosition ? collapsedOffset : -collapsedOffset}px) scale(${collapsedScale})`
            : undefined,
      };

  return (
    <li
      data-slot="sonner-toast"
      data-state={shown ? "open" : "closed"}
      data-variant={record.variant}
      data-index={index}
      data-expanded={expanded ? "true" : "false"}
      inert={!shown || undefined}
      aria-hidden={shown ? undefined : true}
      className={cn("fold-sonner-item", record.className)}
      style={itemStyle}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !record.dismissible) return;
        e.preventDefault();
        e.stopPropagation();
        dismissRecord(record.id, "manual");
      }}
    >
      <div
        role={urgent ? "alert" : "status"}
        aria-live={urgent ? "assertive" : "polite"}
        aria-atomic="true"
        className="sr-only"
      >
        {shown ? (
          <>
            {record.title}
            {record.description ? `. ${typeof record.description === "string" ? record.description : ""}` : null}
          </>
        ) : null}
      </div>

      <div
        ref={slipRef}
        data-fold-flap=""
        data-origin={isTopPosition ? "top" : "bottom"}
        className="fold-sonner-slip"
      >
        <div className="fold-sonner-body" data-variant={record.variant}>
          <Grain />
          <div className="fold-sonner-row">
            <VariantIcon variant={record.variant} />
            <div className="fold-sonner-copy">
              <div className="fold-sonner-title">{record.title}</div>
              {record.description && (
                <div className="fold-sonner-desc">{record.description}</div>
              )}
            </div>
            {closeButton && record.dismissible && (
              <button
                type="button"
                data-slot="sonner-close"
                aria-label="Close notification"
                className="fold-sonner-close"
                onClick={() => dismissRecord(record.id, "manual")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {record.cancel && (
            <div className="fold-sonner-controls">
              <button
                type="button"
                data-slot="sonner-cancel"
                className="fold-sonner-cancel"
                onClick={(e) => {
                  record.cancel?.onClick?.(e);
                  dismissRecord(record.id, "manual");
                }}
              >
                {record.cancel.label}
              </button>
            </div>
          )}

          {timed && marks > 0 && (
            <span data-fold-toast-time="" className="fold-sonner-time" aria-hidden="true">
              {Array.from({ length: marks }, (_, i) => (
                <i
                  key={i}
                  data-on={i < on}
                  className={cn(
                    "fold-sonner-tick",
                    reduced ? i >= on && "opacity-0" : i >= on && "fold-sonner-tick-off",
                  )}
                />
              ))}
            </span>
          )}
        </div>

        {record.action && (
          <div ref={turnRef} className="fold-sonner-turn">
            <button
              type="button"
              data-slot="sonner-action"
              className="fold-sonner-action"
              onClick={(e) => {
                record.action?.onClick(e);
                dismissRecord(record.id, "manual");
              }}
            >
              {record.action.label}
            </button>
            {!reduced && <i aria-hidden="true" className="fold-sonner-turn-back" />}
          </div>
        )}
      </div>
    </li>
  );
}

export type FoldSonnerProps = Omit<React.ComponentPropsWithoutRef<"section">, "children"> & {
  position?: FoldSonnerPosition;
  visibleToasts?: number;
  duration?: number;
  closeButton?: boolean;
  expand?: boolean;
  disabled?: boolean;
  /** Accessible name for the notifications region. */
  ariaLabel?: string;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
};

/**
 * Stacked paper notification slips driven by the imperative `toast()` call.
 * Built on FoldToast's paper slip and hinged action flap with zero external
 * toast dependencies.
 */
export const FoldSonner = React.forwardRef<HTMLElement, FoldSonnerProps>(function FoldSonner(
  {
    position = "bottom-right",
    visibleToasts = 3,
    duration = 5000,
    closeButton = false,
    expand = false,
    disabled = false,
    ariaLabel = "Notifications",
    grain,
    speed,
    className,
    style,
    ...props
  },
  ref,
) {
  const all = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const reduced = useReducedMotion();
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);

  const visible = React.useMemo(
    () => (disabled ? EMPTY_RECORDS : all.slice(0, Math.max(1, visibleToasts))),
    [all, disabled, visibleToasts],
  );

  const hasOpen = visible.some((item) => !item.closing);
  if (!hasOpen && (hovered || focused)) {
    setHovered(false);
    setFocused(false);
  }

  const isTopPosition = position.startsWith("top-");
  const isExpanded = expand || hovered || focused;
  const paused = hovered || focused;

  return (
    <section
      ref={ref}
      aria-label={ariaLabel}
      tabIndex={-1}
      data-slot="sonner"
      data-fold-component="sonner"
      data-position={position}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-sonner", className)}
      style={{ ...foldVars(grain, speed), ...style }}
      {...props}
    >
      <ol
        data-slot="sonner-list"
        data-expanded={isExpanded ? "true" : "false"}
        data-position={position}
        className="fold-sonner-list"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setFocused(false);
          }
        }}
      >
        {visible.map((record, index) => (
          <SonnerSlip
            key={record.id}
            record={record}
            index={index}
            expanded={isExpanded}
            paused={paused}
            defaultDuration={duration}
            closeButton={closeButton}
            isTopPosition={isTopPosition}
            reduced={reduced}
            speed={speed}
          />
        ))}
      </ol>
    </section>
  );
});

export const FoldToaster = FoldSonner;
