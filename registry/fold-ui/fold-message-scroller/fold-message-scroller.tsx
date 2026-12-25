"use client";

import * as React from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

type ScrollerContextValue = {
  isAtBottom: boolean;
  isPinned: boolean;
  unreadCount: number;
  disabled: boolean;
  speed: number;
  threshold: number;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  scrollToMessage: (messageId: string, behavior?: ScrollBehavior) => void;
  registerViewport: (node: HTMLDivElement | null) => void;
  registerContent: (node: HTMLDivElement | null) => void;
  registerItem: (messageId: string, node: HTMLElement | null) => void;
  onUserScrollUpIntent: () => void;
  onViewportScroll: () => void;
  onContentChange: (kind: "resize" | "mutation") => void;
};

const ScrollerContext = React.createContext<ScrollerContextValue | null>(null);

export function useFoldMessageScroller() {
  const ctx = React.useContext(ScrollerContext);
  if (!ctx) {
    throw new Error("useFoldMessageScroller must be used within FoldMessageScroller or FoldMessageScrollerProvider");
  }
  return {
    isAtBottom: ctx.isAtBottom,
    isPinned: ctx.isPinned,
    unreadCount: ctx.unreadCount,
    disabled: ctx.disabled,
    scrollToBottom: ctx.scrollToBottom,
    scrollToMessage: ctx.scrollToMessage,
  };
}

export type FoldMessageScrollerProviderProps = {
  /** Controlled pinned-to-bottom state. */
  pinned?: boolean;
  /** Initial pinned state when uncontrolled. Defaults to true. */
  defaultPinned?: boolean;
  /** Called whenever pinned state changes. */
  onPinnedChange?: (pinned: boolean) => void;
  /** Pixel tolerance from bottom edge considered "at bottom". Defaults to 32. */
  threshold?: number;
  disabled?: boolean;
  speed?: number;
  children: React.ReactNode;
};

/**
 * Shared scroll state provider for FoldMessageScroller and its jump button.
 */
export function FoldMessageScrollerProvider({
  pinned: controlledPinned,
  defaultPinned = true,
  onPinnedChange,
  threshold = 32,
  disabled = false,
  speed = 1,
  children,
}: FoldMessageScrollerProviderProps) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const itemsRef = React.useRef<Map<string, HTMLElement>>(new Map());

  const [internalPinned, setInternalPinned] = React.useState(defaultPinned);
  const isPinned = controlledPinned ?? internalPinned;
  const pinnedRef = React.useRef(isPinned);

  React.useLayoutEffect(() => {
    pinnedRef.current = isPinned;
  }, [isPinned]);

  const [measuredAtBottom, setMeasuredAtBottom] = React.useState(isPinned);
  const isAtBottom = controlledPinned !== undefined ? controlledPinned : measuredAtBottom;
  const [unreadCount, setUnreadCount] = React.useState(0);

  const lastScrollTopRef = React.useRef(0);
  const lastScrollHeightRef = React.useRef(0);
  const lastFirstChildRef = React.useRef<Element | null>(null);
  const lastLastChildRef = React.useRef<Element | null>(null);
  const programmaticTargetRef = React.useRef<number | null>(null);
  const smoothToBottomRef = React.useRef(false);
  const reduced = useReducedMotion();

  const updatePinned = React.useCallback(
    (next: boolean) => {
      if (pinnedRef.current === next) return;
      pinnedRef.current = next;
      if (controlledPinned === undefined) setInternalPinned(next);
      onPinnedChange?.(next);
    },
    [controlledPinned, onPinnedChange],
  );

  const stickToBottom = React.useCallback(
    (behavior: ScrollBehavior = "auto") => {
      const vp = viewportRef.current;
      if (!vp) return;
      const target = Math.max(0, vp.scrollHeight - vp.clientHeight);
      programmaticTargetRef.current = target;
      if (behavior === "smooth" && !reduced && typeof vp.scrollTo === "function") {
        smoothToBottomRef.current = true;
        vp.scrollTo({ top: target, behavior: "smooth" });
      } else {
        smoothToBottomRef.current = false;
        vp.scrollTop = target;
      }
      lastScrollTopRef.current = vp.scrollTop;
      lastScrollHeightRef.current = vp.scrollHeight;
    },
    [reduced],
  );

  const registerViewport = React.useCallback((node: HTMLDivElement | null) => {
    viewportRef.current = node;
    if (node && pinnedRef.current) {
      const target = Math.max(0, node.scrollHeight - node.clientHeight);
      if (target > 0) {
        programmaticTargetRef.current = target;
        node.scrollTop = target;
      }
      lastScrollTopRef.current = node.scrollTop;
      lastScrollHeightRef.current = node.scrollHeight;
    }
  }, []);

  const registerContent = React.useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node;
  }, []);

  const scrollToBottom = React.useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      if (disabled) return;
      updatePinned(true);
      setMeasuredAtBottom(true);
      setUnreadCount(0);
      stickToBottom(behavior);
    },
    [disabled, stickToBottom, updatePinned],
  );

  const scrollToMessage = React.useCallback(
    (messageId: string, behavior: ScrollBehavior = "smooth") => {
      if (disabled) return;
      const node = itemsRef.current.get(messageId);
      if (!node) return;
      node.scrollIntoView({ behavior: reduced ? "auto" : behavior, block: "nearest" });
    },
    [disabled, reduced],
  );

  const registerItem = React.useCallback((messageId: string, node: HTMLElement | null) => {
    if (node) itemsRef.current.set(messageId, node);
    else itemsRef.current.delete(messageId);
  }, []);

  const onUserScrollUpIntent = React.useCallback(() => {
    programmaticTargetRef.current = null;
    smoothToBottomRef.current = false;
  }, []);

  const onViewportScroll = React.useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const distance = vp.scrollHeight - vp.scrollTop - vp.clientHeight;
    const atBottom = distance <= threshold;
    const movedUp = vp.scrollTop < lastScrollTopRef.current - 1;
    const matchedProgrammatic =
      programmaticTargetRef.current !== null &&
      Math.abs(vp.scrollTop - programmaticTargetRef.current) <= 2;

    lastScrollTopRef.current = vp.scrollTop;
    lastScrollHeightRef.current = vp.scrollHeight;

    if (atBottom) {
      programmaticTargetRef.current = null;
      smoothToBottomRef.current = false;
      setMeasuredAtBottom(true);
      setUnreadCount(0);
      updatePinned(true);
      return;
    }

    if (matchedProgrammatic) {
      programmaticTargetRef.current = null;
      return;
    }

    if (smoothToBottomRef.current && !movedUp) {
      return;
    }

    programmaticTargetRef.current = null;
    smoothToBottomRef.current = false;
    setMeasuredAtBottom(false);
    updatePinned(false);
  }, [threshold, updatePinned]);

  const onContentChange = React.useCallback(
    (kind: "resize" | "mutation") => {
      const vp = viewportRef.current;
      const content = contentRef.current;
      if (!vp || !content) return;

      const prevHeight = lastScrollHeightRef.current;
      const nextHeight = vp.scrollHeight;
      const firstChild = content.firstElementChild;
      const lastChild = content.lastElementChild;

      if (pinnedRef.current) {
        stickToBottom("auto");
        setMeasuredAtBottom(true);
        setUnreadCount(0);
      } else {
        if (
          prevHeight > 0 &&
          nextHeight > prevHeight &&
          lastFirstChildRef.current &&
          firstChild &&
          firstChild !== lastFirstChildRef.current &&
          lastChild === lastLastChildRef.current
        ) {
          const nextTop = vp.scrollTop + (nextHeight - prevHeight);
          programmaticTargetRef.current = nextTop;
          vp.scrollTop = nextTop;
          lastScrollTopRef.current = vp.scrollTop;
        } else if (
          kind === "mutation" &&
          lastLastChildRef.current &&
          lastChild &&
          lastChild !== lastLastChildRef.current
        ) {
          setUnreadCount((c) => c + 1);
        }
        lastScrollHeightRef.current = nextHeight;
      }

      lastFirstChildRef.current = firstChild;
      lastLastChildRef.current = lastChild;
    },
    [stickToBottom],
  );

  React.useEffect(() => {
    if (controlledPinned === true) {
      stickToBottom("auto");
    }
  }, [controlledPinned, stickToBottom]);

  const value = React.useMemo<ScrollerContextValue>(
    () => ({
      isAtBottom,
      isPinned,
      unreadCount: isAtBottom ? 0 : unreadCount,
      disabled,
      speed,
      threshold,
      scrollToBottom,
      scrollToMessage,
      registerViewport,
      registerContent,
      registerItem,
      onUserScrollUpIntent,
      onViewportScroll,
      onContentChange,
    }),
    [
      isAtBottom,
      isPinned,
      unreadCount,
      disabled,
      speed,
      threshold,
      scrollToBottom,
      scrollToMessage,
      registerViewport,
      registerContent,
      registerItem,
      onUserScrollUpIntent,
      onViewportScroll,
      onContentChange,
    ],
  );

  return <ScrollerContext.Provider value={value}>{children}</ScrollerContext.Provider>;
}

export type FoldMessageScrollerProps = React.HTMLAttributes<HTMLDivElement> &
  Omit<FoldMessageScrollerProviderProps, "children">;

/**
 * Chat scroll container that stays pinned to the newest message while new
 * messages arrive or stream, yields immediately when the reader scrolls up,
 * and unfolds a paper slip to jump back to the latest message.
 */
export const FoldMessageScroller = React.forwardRef<HTMLDivElement, FoldMessageScrollerProps>(
  function FoldMessageScroller(
    {
      pinned,
      defaultPinned,
      onPinnedChange,
      threshold,
      disabled = false,
      speed,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const existing = React.useContext(ScrollerContext);
    const body = (
      <div
        ref={ref}
        data-fold-component="message-scroller"
        data-disabled={disabled ? "true" : undefined}
        className={cn(
          "fold-message-scroller relative flex min-h-0 min-w-0 flex-col border border-[var(--fold-rule)] bg-[var(--fold-surface)]",
          disabled && "opacity-60",
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    );

    if (existing) return body;
    return (
      <FoldMessageScrollerProvider
        pinned={pinned}
        defaultPinned={defaultPinned}
        onPinnedChange={onPinnedChange}
        threshold={threshold}
        disabled={disabled}
        speed={speed}
      >
        {body}
      </FoldMessageScrollerProvider>
    );
  },
);

export type FoldMessageScrollerViewportProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldMessageScrollerViewport = React.forwardRef<
  HTMLDivElement,
  FoldMessageScrollerViewportProps
>(function FoldMessageScrollerViewport(
  {
    role = "region",
    "aria-label": ariaLabel = "Messages",
    tabIndex = 0,
    className,
    onScroll,
    onWheel,
    onTouchStart,
    onKeyDown,
    ...rest
  },
  ref,
) {
  const ctx = React.useContext(ScrollerContext);
  const localRef = React.useRef<HTMLDivElement | null>(null);
  const registerViewport = ctx?.registerViewport;
  const onContentChange = ctx?.onContentChange;

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      registerViewport?.(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [registerViewport, ref],
  );

  React.useLayoutEffect(() => {
    const vp = localRef.current;
    if (!vp || !onContentChange) return;
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => onContentChange("resize"));
    ro.observe(vp);
    return () => ro.disconnect();
  }, [onContentChange]);

  return (
    <div
      ref={setRefs}
      role={role}
      aria-label={ariaLabel}
      tabIndex={ctx?.disabled ? -1 : tabIndex}
      data-fold-scroller-viewport=""
      className={cn(
        "fold-message-scroller-viewport min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fold-accent)]",
        className,
      )}
      onScroll={(e) => {
        onScroll?.(e);
        ctx?.onViewportScroll();
      }}
      onWheel={(e) => {
        onWheel?.(e);
        if (e.deltaY < 0) ctx?.onUserScrollUpIntent();
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        ctx?.onUserScrollUpIntent();
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.key === "ArrowUp" || e.key === "PageUp" || e.key === "Home") {
          ctx?.onUserScrollUpIntent();
        }
      }}
      {...rest}
    />
  );
});

export type FoldMessageScrollerContentProps = React.HTMLAttributes<HTMLDivElement>;

export const FoldMessageScrollerContent = React.forwardRef<
  HTMLDivElement,
  FoldMessageScrollerContentProps
>(function FoldMessageScrollerContent(
  {
    role = "log",
    "aria-live": ariaLive = "polite",
    "aria-relevant": ariaRelevant = "additions text",
    className,
    ...rest
  },
  ref,
) {
  const ctx = React.useContext(ScrollerContext);
  const localRef = React.useRef<HTMLDivElement | null>(null);
  const registerContent = ctx?.registerContent;
  const onContentChange = ctx?.onContentChange;

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      registerContent?.(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [registerContent, ref],
  );

  React.useLayoutEffect(() => {
    const content = localRef.current;
    if (!content || !onContentChange) return;

    onContentChange("resize");

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => onContentChange("resize"))
        : null;
    ro?.observe(content);

    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => onContentChange("mutation"))
        : null;
    mo?.observe(content, { childList: true, subtree: true, characterData: true });

    return () => {
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [onContentChange]);

  return (
    <div
      ref={setRefs}
      role={role}
      aria-live={ariaLive}
      aria-relevant={ariaRelevant}
      data-fold-scroller-content=""
      className={cn("fold-message-scroller-content flex min-w-0 flex-col gap-4", className)}
      {...rest}
    />
  );
});

export type FoldMessageScrollerItemProps = React.HTMLAttributes<HTMLDivElement> & {
  messageId: string;
  scrollAnchor?: boolean;
};

export const FoldMessageScrollerItem = React.forwardRef<
  HTMLDivElement,
  FoldMessageScrollerItemProps
>(function FoldMessageScrollerItem({ messageId, scrollAnchor = false, className, ...rest }, ref) {
  const ctx = React.useContext(ScrollerContext);
  const registerItem = ctx?.registerItem;

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      registerItem?.(messageId, node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [registerItem, messageId, ref],
  );

  return (
    <div
      ref={setRefs}
      data-fold-scroller-item=""
      data-message-id={messageId}
      data-scroll-anchor={scrollAnchor ? "true" : undefined}
      className={cn("min-w-0", className)}
      {...rest}
    />
  );
});

export type FoldMessageScrollerButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Paper slip anchored at the bottom crease that unfolds upright when the
 * reader scrolls up away from the newest message, and folds flat away at bottom.
 */
export const FoldMessageScrollerButton = React.forwardRef<
  HTMLButtonElement,
  FoldMessageScrollerButtonProps
>(function FoldMessageScrollerButton(
  { type = "button", disabled, className, onClick, children, ...rest },
  ref,
) {
  const ctx = React.useContext(ScrollerContext);
  const reduced = useReducedMotion();
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  const visible = ctx ? !ctx.isAtBottom : false;
  const isDisabled = disabled || Boolean(ctx?.disabled);
  const fast = clamp(ctx?.speed ?? 1, 0.25, 4);

  const setRefs = React.useCallback(
    (node: HTMLButtonElement | null) => {
      btnRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const applyFrame = React.useCallback(
    (p: number) => {
      const el = btnRef.current;
      if (!el) return;
      const v = clamp(p, 0, 1);
      if (reduced) {
        el.style.transform = "";
        el.style.opacity = visible ? "1" : "0";
        return;
      }
      const angle = (1 - v) * 88;
      el.style.transform = v >= 0.998 ? "" : `rotateX(${angle.toFixed(2)}deg)`;
      el.style.opacity = String(clamp(v * 1.4, 0, 1).toFixed(3));
    },
    [reduced, visible],
  );

  const spring = useSpring(visible ? 1 : 0, applyFrame, {
    k: 210 * fast * fast,
    c: 24 * fast,
    eps: 0.002,
  });

  React.useLayoutEffect(() => {
    applyFrame(reduced ? (visible ? 1 : 0) : spring.get());
  }, [applyFrame, reduced, visible, spring]);

  return (
    <div className="fold-message-scroller-dock pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-3">
      <button
        ref={setRefs}
        type={type}
        disabled={isDisabled}
        tabIndex={visible && !isDisabled ? 0 : -1}
        aria-hidden={!visible || undefined}
        data-fold-scroller-button=""
        data-visible={visible ? "true" : "false"}
        className={cn(
          "fold-message-scroller-btn inline-flex min-h-11 items-center gap-2 border border-[var(--fold-rule-strong)] bg-[var(--fold-block-ink)] px-3.5 py-2 text-xs font-medium text-[var(--fold-on-ink)] shadow-[0_0_0_2px_var(--fold-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fold-accent)] disabled:opacity-50",
          visible ? "pointer-events-auto cursor-pointer" : "pointer-events-none",
          className,
        )}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) ctx?.scrollToBottom("smooth");
        }}
        {...rest}
      >
        <ArrowDown size={14} aria-hidden="true" />
        <span>
          {children ?? (ctx && ctx.unreadCount > 0 ? `${ctx.unreadCount} new` : "Latest")}
        </span>
      </button>
    </div>
  );
});
