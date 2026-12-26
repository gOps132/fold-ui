"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { claimEscape, readCssSpeed, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

const subscribeNever = () => () => {};
const EDGE = 12;

export type FoldHoverCardSide = "top" | "right" | "bottom" | "left";
export type FoldHoverCardAlign = "start" | "center" | "end";

type HoverCardCtxValue = {
  open: boolean;
  setOpen: (next: boolean) => void;
  scheduleOpen: () => void;
  scheduleClose: () => void;
  cancelTimers: () => void;
  disabled: boolean;
  grain?: number;
  speed?: number;
  contentId: string;
  triggerId: string;
  setTriggerEl: (el: HTMLElement | null) => void;
  getTriggerEl: () => HTMLElement | null;
  setContentEl: (el: HTMLDivElement | null) => void;
  getContentEl: () => HTMLDivElement | null;
};

const HoverCardCtx = React.createContext<HoverCardCtxValue | null>(null);

function useHoverCardCtx(part: string): HoverCardCtxValue {
  const ctx = React.useContext(HoverCardCtx);
  if (!ctx) throw new Error(`${part} must be used inside FoldHoverCard`);
  return ctx;
}

export type FoldHoverCardProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Delay in ms before opening on hover or focus. */
  openDelay?: number;
  /** Delay in ms before closing after pointer leaves or focus blurs. */
  closeDelay?: number;
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
  children?: React.ReactNode;
};

/**
 * Rich preview card that hinges open from its trigger edge on hover, focus, or
 * tap. Supports interactive links inside, viewport clamping on resize, and
 * reduced-motion cross-fade.
 */
export const FoldHoverCard = React.forwardRef<HTMLSpanElement, FoldHoverCardProps>(
  function FoldHoverCard(
    {
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      openDelay = 280,
      closeDelay = 180,
      disabled = false,
      grain,
      speed,
      className,
      children,
    },
    ref,
  ) {
    const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
    const open = disabled ? false : (controlledOpen ?? internalOpen);
    const openTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const closeTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const triggerRef = React.useRef<HTMLElement | null>(null);
    const contentRef = React.useRef<HTMLDivElement | null>(null);
    const contentId = React.useId();
    const triggerId = React.useId();
    const isTopOverlay = useOverlayTop(contentId, open);

    const cancelTimers = React.useCallback(() => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    }, []);

    React.useEffect(() => cancelTimers, [cancelTimers]);

    const setOpen = React.useCallback(
      (next: boolean) => {
        if (disabled && next) return;
        cancelTimers();
        if (controlledOpen === undefined) setInternalOpen(next);
        onOpenChange?.(next);
      },
      [cancelTimers, controlledOpen, disabled, onOpenChange],
    );

    const scheduleOpen = React.useCallback(() => {
      if (disabled) return;
      clearTimeout(closeTimer.current);
      if (openDelay <= 0) {
        setOpen(true);
        return;
      }
      clearTimeout(openTimer.current);
      openTimer.current = setTimeout(() => setOpen(true), openDelay);
    }, [disabled, openDelay, setOpen]);

    const scheduleClose = React.useCallback(() => {
      clearTimeout(openTimer.current);
      if (closeDelay <= 0) {
        setOpen(false);
        return;
      }
      clearTimeout(closeTimer.current);
      closeTimer.current = setTimeout(() => setOpen(false), closeDelay);
    }, [closeDelay, setOpen]);

    const setTriggerEl = React.useCallback((el: HTMLElement | null) => {
      triggerRef.current = el;
    }, []);
    const getTriggerEl = React.useCallback(() => triggerRef.current, []);
    const setContentEl = React.useCallback((el: HTMLDivElement | null) => {
      contentRef.current = el;
    }, []);
    const getContentEl = React.useCallback(() => contentRef.current, []);

    React.useEffect(() => {
      if (!open) return;
      const onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        if (triggerRef.current?.contains(target) || contentRef.current?.contains(target)) return;
        setOpen(false);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isTopOverlay() || !claimEscape(e)) return;
        const insideCard = contentRef.current?.contains(document.activeElement);
        setOpen(false);
        if (insideCard) triggerRef.current?.focus();
      };
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [open, isTopOverlay, setOpen]);

    const ctx = React.useMemo<HoverCardCtxValue>(
      () => ({
        open,
        setOpen,
        scheduleOpen,
        scheduleClose,
        cancelTimers,
        disabled,
        grain,
        speed,
        contentId,
        triggerId,
        setTriggerEl,
        getTriggerEl,
        setContentEl,
        getContentEl,
      }),
      [
        open,
        setOpen,
        scheduleOpen,
        scheduleClose,
        cancelTimers,
        disabled,
        grain,
        speed,
        contentId,
        triggerId,
        setTriggerEl,
        getTriggerEl,
        setContentEl,
        getContentEl,
      ],
    );

    return (
      <HoverCardCtx.Provider value={ctx}>
        <span
          ref={ref}
          data-fold-component="hover-card"
          data-state={open ? "open" : "closed"}
          className={cn("inline-flex", className)}
        >
          {children}
        </span>
      </HoverCardCtx.Provider>
    );
  },
);

export type FoldHoverCardTriggerProps = (
  | ({ href: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>)
) & {
  disabled?: boolean;
};

export const FoldHoverCardTrigger = React.forwardRef<HTMLElement, FoldHoverCardTriggerProps>(
  function FoldHoverCardTrigger(props, ref) {
    const ctx = useHoverCardCtx("FoldHoverCardTrigger");
    const { setTriggerEl, getContentEl } = ctx;
    const isDisabled = Boolean(props.disabled || ctx.disabled);

    const setRef = React.useCallback(
      (node: HTMLElement | null) => {
        setTriggerEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLElement | null>).current = node;
      },
      [setTriggerEl, ref],
    );

    const sharedHandlers = {
      onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
        (props.onPointerEnter as React.PointerEventHandler<HTMLElement> | undefined)?.(e);
        if (!isDisabled && e.pointerType === "mouse") ctx.scheduleOpen();
      },
      onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
        (props.onPointerLeave as React.PointerEventHandler<HTMLElement> | undefined)?.(e);
        if (e.pointerType === "mouse") ctx.scheduleClose();
      },
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        (props.onFocus as React.FocusEventHandler<HTMLElement> | undefined)?.(e);
        if (!isDisabled) ctx.scheduleOpen();
      },
      onBlur: (e: React.FocusEvent<HTMLElement>) => {
        (props.onBlur as React.FocusEventHandler<HTMLElement> | undefined)?.(e);
        const next = e.relatedTarget as Node | null;
        if (next && getContentEl()?.contains(next)) return;
        ctx.scheduleClose();
      },
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        (props.onClick as React.MouseEventHandler<HTMLElement> | undefined)?.(e);
        if (isDisabled) return;
        const pt = (e.nativeEvent as PointerEvent).pointerType;
        if (pt === "touch" || !("href" in props && props.href)) {
          if (pt === "touch" && "href" in props && props.href) e.preventDefault();
          ctx.setOpen(!ctx.open);
        }
      },
    };

    if ("href" in props && props.href !== undefined) {
      const { className, disabled: _d, children, ...anchorProps } = props;
      void _d;
      return (
        <a
          ref={setRef as React.Ref<HTMLAnchorElement>}
          id={ctx.triggerId}
          data-slot="hover-card-trigger"
          data-state={ctx.open ? "open" : "closed"}
          aria-expanded={ctx.open}
          aria-controls={ctx.open ? ctx.contentId : undefined}
          aria-disabled={isDisabled || undefined}
          className={cn("fold-hovercard-trigger", className)}
          {...anchorProps}
          {...sharedHandlers}
        >
          {children}
        </a>
      );
    }

    const { className, disabled: _d, type = "button", children, ...buttonProps } =
      props as React.ButtonHTMLAttributes<HTMLButtonElement> & { disabled?: boolean };
    void _d;
    return (
      <button
        ref={setRef as React.Ref<HTMLButtonElement>}
        id={ctx.triggerId}
        type={type}
        disabled={isDisabled}
        data-slot="hover-card-trigger"
        data-state={ctx.open ? "open" : "closed"}
        aria-expanded={ctx.open}
        aria-controls={ctx.open ? ctx.contentId : undefined}
        className={cn("fold-hovercard-trigger", className)}
        {...buttonProps}
        {...sharedHandlers}
      >
        {children}
      </button>
    );
  },
);

export interface FoldHoverCardContentProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: FoldHoverCardSide;
  align?: FoldHoverCardAlign;
  sideOffset?: number;
  tone?: SheetTone;
}

function hingeTransform(side: FoldHoverCardSide, angle: number) {
  if (angle < 0.05) return "";
  if (side === "bottom") return `rotateX(${-angle.toFixed(2)}deg)`;
  if (side === "top") return `rotateX(${angle.toFixed(2)}deg)`;
  if (side === "right") return `rotateY(${angle.toFixed(2)}deg)`;
  return `rotateY(${-angle.toFixed(2)}deg)`;
}

export const FoldHoverCardContent = React.forwardRef<HTMLDivElement, FoldHoverCardContentProps>(
  function FoldHoverCardContent(
    { side = "bottom", align = "center", sideOffset = 10, tone = "surface", className, style, children, onPointerEnter, onPointerLeave, onFocus, onBlur, ...props },
    ref,
  ) {
    const ctx = useHoverCardCtx("FoldHoverCardContent");
    const { open, grain, speed, contentId, triggerId, setContentEl, getTriggerEl, getContentEl, cancelTimers, scheduleClose } = ctx;
    const reduced = useReducedMotion();
    const mounted = React.useSyncExternalStore(subscribeNever, () => true, () => false);
    const [everOpened, setEverOpened] = React.useState(open);
    if (open && !everOpened) setEverOpened(true);

    const flapRef = React.useRef<HTMLDivElement | null>(null);
    const [layout, setLayout] = React.useState<{ x: number; y: number; side: FoldHoverCardSide }>({
      x: EDGE,
      y: EDGE,
      side,
    });

    const setRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        setContentEl(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [setContentEl, ref],
    );

    const rate = speed ?? 1;
    useSpring(
      open ? 1 : 0,
      (p) => {
        const flap = flapRef.current;
        const card = getContentEl();
        if (!flap) return;
        if (reduced) {
          flap.style.transform = "";
          flap.style.visibility = "";
          return;
        }
        const shown = open || p >= 0.004;
        const a = (1 - clamp(p)) * 102;
        flap.style.visibility = shown ? "visible" : "hidden";
        if (card) card.style.visibility = shown ? "visible" : "hidden";
        flap.style.transform = hingeTransform(layout.side, a);
        flap.style.setProperty("--dim", (Math.sin((a * Math.PI) / 180) * 0.28).toFixed(3));
      },
      { k: 150 * rate ** 2, c: 22 * rate },
    );

    React.useLayoutEffect(() => {
      if (!open) return;
      const place = () => {
        const anchor = getTriggerEl()?.getBoundingClientRect();
        const card = getContentEl();
        if (!anchor || !card) return;
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        const w = card.offsetWidth || 288;
        const h = card.offsetHeight || 160;

        let resolvedSide = side;
        if (side === "bottom" && anchor.bottom + sideOffset + h + EDGE > vh && anchor.top - sideOffset - h >= EDGE) {
          resolvedSide = "top";
        } else if (side === "top" && anchor.top - sideOffset - h < EDGE && anchor.bottom + sideOffset + h + EDGE <= vh) {
          resolvedSide = "bottom";
        } else if (side === "right" && anchor.right + sideOffset + w + EDGE > vw && anchor.left - sideOffset - w >= EDGE) {
          resolvedSide = "left";
        } else if (side === "left" && anchor.left - sideOffset - w < EDGE && anchor.right + sideOffset + w + EDGE <= vw) {
          resolvedSide = "right";
        }

        let x = EDGE;
        let y = EDGE;
        if (resolvedSide === "bottom" || resolvedSide === "top") {
          y = resolvedSide === "bottom" ? anchor.bottom + sideOffset : anchor.top - sideOffset - h;
          if (align === "start") x = anchor.left;
          else if (align === "end") x = anchor.right - w;
          else x = anchor.left + anchor.width / 2 - w / 2;
        } else {
          x = resolvedSide === "right" ? anchor.right + sideOffset : anchor.left - sideOffset - w;
          if (align === "start") y = anchor.top;
          else if (align === "end") y = anchor.bottom - h;
          else y = anchor.top + anchor.height / 2 - h / 2;
        }

        x = Math.max(EDGE, Math.min(x, vw - w - EDGE));
        y = Math.max(EDGE, Math.min(y, vh - h - EDGE));
        setLayout({ x, y, side: resolvedSide });
      };
      place();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return () => {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [open, side, align, sideOffset, getTriggerEl, getContentEl]);

    React.useEffect(() => {
      const card = getContentEl();
      if (open && reduced && card) {
        card.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180 / readCssSpeed(card) });
      }
    }, [open, reduced, getContentEl]);

    const layerStyle = useLayerStyle(contentId, open);

    if (!everOpened) return null;

    const cardNode = (
      <div
        ref={setRef}
        id={contentId}
        role="region"
        aria-labelledby={triggerId}
        data-slot="hover-card-content"
        data-state={open ? "open" : "closed"}
        data-side={layout.side}
        inert={!open}
        aria-hidden={!open || undefined}
        className={cn("fold-hovercard", !open && "pointer-events-none", className)}
        style={{
          ...foldVars(grain, speed, {
            left: `${layout.x}px`,
            top: `${layout.y}px`,
            opacity: reduced ? (open ? 1 : 0) : undefined,
            visibility: reduced ? (open ? "visible" : "hidden") : undefined,
            transition: reduced
              ? open
                ? "opacity 180ms ease"
                : "opacity 180ms ease, visibility 0s linear 180ms"
              : undefined,
          } as React.CSSProperties),
          ...layerStyle,
          ...style,
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          if (e.pointerType === "mouse") cancelTimers();
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          if (e.pointerType === "mouse") scheduleClose();
        }}
        onFocus={(e) => {
          onFocus?.(e);
          cancelTimers();
        }}
        onBlur={(e) => {
          onBlur?.(e);
          const next = e.relatedTarget as Node | null;
          if (next && (e.currentTarget.contains(next) || getTriggerEl()?.contains(next))) return;
          scheduleClose();
        }}
        {...props}
      >
        <div ref={flapRef} data-side={layout.side} className="fold-hovercard-flap">
          <Sheet tone={tone} grain={grain} className="fold-hovercard-face">
            {children}
          </Sheet>
          <i aria-hidden="true" data-side={layout.side} className="fold-hovercard-back" />
        </div>
      </div>
    );

    return mounted ? createPortal(cardNode, document.body) : cardNode;
  },
);
