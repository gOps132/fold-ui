"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldAvatarLoadingStatus = "idle" | "loading" | "loaded" | "error";
export type FoldAvatarSize = "sm" | "default" | "lg";

type AvatarContextValue = {
  status: FoldAvatarLoadingStatus;
  setStatus: (status: FoldAvatarLoadingStatus) => void;
};

const AvatarContext = React.createContext<AvatarContextValue | null>(null);

function useAvatarContext() {
  return React.useContext(AvatarContext);
}

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      else if (ref && typeof ref === "object") {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    }
  };
}

export type FoldAvatarProps = React.ComponentPropsWithoutRef<"span"> & {
  size?: FoldAvatarSize;
  /** Paper fibre grain opacity on the fallback stock, 0 to 1. */
  grain?: number;
};

/**
 * Square cut-paper portrait with image loading state, turned-back fallback stock,
 * optional corner badge, and overlapping group stack.
 */
export const FoldAvatar = React.forwardRef<HTMLSpanElement, FoldAvatarProps>(
  function FoldAvatar({ size = "default", grain, className, style, children, ...rest }, ref) {
    const [status, setStatus] = React.useState<FoldAvatarLoadingStatus>("idle");
    const value = React.useMemo(() => ({ status, setStatus }), [status]);
    const vars =
      grain === undefined
        ? style
        : ({ "--fold-grain": Math.min(1, Math.max(0, grain)), ...style } as React.CSSProperties);

    return (
      <AvatarContext.Provider value={value}>
        <span
          ref={ref}
          data-slot="avatar"
          data-fold-component="avatar"
          data-size={size}
          className={cn("fold-avatar", className)}
          style={vars}
          {...rest}
        >
          {children}
        </span>
      </AvatarContext.Provider>
    );
  },
);

export type FoldAvatarImageProps = React.ComponentPropsWithoutRef<"img"> & {
  onLoadingStatusChange?: (status: FoldAvatarLoadingStatus) => void;
};

export const FoldAvatarImage = React.forwardRef<HTMLImageElement, FoldAvatarImageProps>(
  function FoldAvatarImage(
    { src, alt = "", className, onLoad, onError, onLoadingStatusChange, ...rest },
    ref,
  ) {
    const ctx = useAvatarContext();
    const imgRef = React.useRef<HTMLImageElement>(null);
    const [tracked, setTracked] = React.useState<{
      src: typeof src;
      status: FoldAvatarLoadingStatus;
    }>(() => ({ src, status: src ? "loading" : "error" }));

    if (tracked.src !== src) {
      setTracked({ src, status: src ? "loading" : "error" });
    }

    const status = tracked.status;
    const setContextStatus = ctx?.setStatus;
    const onStatusRef = React.useRef(onLoadingStatusChange);
    React.useLayoutEffect(() => {
      onStatusRef.current = onLoadingStatusChange;
    });

    const updateStatus = React.useCallback(
      (next: FoldAvatarLoadingStatus) => {
        setTracked((prev) => (prev.status === next ? prev : { src: prev.src, status: next }));
        setContextStatus?.(next);
        onStatusRef.current?.(next);
      },
      [setContextStatus],
    );

    React.useEffect(() => {
      if (!src) {
        setContextStatus?.("error");
        onStatusRef.current?.("error");
        return;
      }
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const frame = requestAnimationFrame(() => updateStatus("loaded"));
        return () => cancelAnimationFrame(frame);
      }
      setContextStatus?.("loading");
      onStatusRef.current?.("loading");
      return () => {
        setContextStatus?.("idle");
      };
    }, [src, setContextStatus, updateStatus]);

    if (!src || status === "error") return null;

    const loaded = status === "loaded";

    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        ref={mergeRefs(imgRef, ref)}
        data-slot="avatar-image"
        data-state={loaded ? "loaded" : "loading"}
        src={src}
        alt={alt}
        aria-hidden={!loaded || undefined}
        className={cn("fold-avatar-image", className)}
        onLoad={(event) => {
          updateStatus("loaded");
          onLoad?.(event);
        }}
        onError={(event) => {
          updateStatus("error");
          onError?.(event);
        }}
        {...rest}
      />
    );
  },
);

export type FoldAvatarFallbackProps = React.ComponentPropsWithoutRef<"span"> & {
  /** Wait this many milliseconds before showing the fallback while an image loads. */
  delayMs?: number;
};

export const FoldAvatarFallback = React.forwardRef<HTMLSpanElement, FoldAvatarFallbackProps>(
  function FoldAvatarFallback({ delayMs, className, children, ...rest }, ref) {
    const ctx = useAvatarContext();
    const [delayedReady, setDelayedReady] = React.useState(false);

    React.useEffect(() => {
      if (delayMs === undefined || delayMs <= 0) return;
      const timer = setTimeout(() => setDelayedReady(true), delayMs);
      return () => {
        clearTimeout(timer);
        setDelayedReady(false);
      };
    }, [delayMs]);

    const canRender = delayMs === undefined || delayMs <= 0 || delayedReady;
    if (!canRender || ctx?.status === "loaded") return null;

    return (
      <span
        ref={ref}
        data-slot="avatar-fallback"
        className={cn("fold-avatar-fallback", className)}
        {...rest}
      >
        <span className="relative z-10">{children}</span>
      </span>
    );
  },
);

export type FoldAvatarBadgeProps = React.ComponentPropsWithoutRef<"span">;

export const FoldAvatarBadge = React.forwardRef<HTMLSpanElement, FoldAvatarBadgeProps>(
  function FoldAvatarBadge({ className, ...rest }, ref) {
    return (
      <span
        ref={ref}
        data-slot="avatar-badge"
        className={cn("fold-avatar-badge", className)}
        {...rest}
      />
    );
  },
);

export type FoldAvatarGroupProps = React.ComponentPropsWithoutRef<"div">;

export const FoldAvatarGroup = React.forwardRef<HTMLDivElement, FoldAvatarGroupProps>(
  function FoldAvatarGroup({ className, role = "group", ...rest }, ref) {
    return (
      <div
        ref={ref}
        role={role}
        data-slot="avatar-group"
        className={cn("fold-avatar-group", className)}
        {...rest}
      />
    );
  },
);

export type FoldAvatarGroupCountProps = React.ComponentPropsWithoutRef<"span">;

export const FoldAvatarGroupCount = React.forwardRef<HTMLSpanElement, FoldAvatarGroupCountProps>(
  function FoldAvatarGroupCount({ className, ...rest }, ref) {
    return (
      <span
        ref={ref}
        data-slot="avatar-group-count"
        className={cn("fold-avatar-group-count", className)}
        {...rest}
      />
    );
  },
);
