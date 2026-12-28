"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import {
  claimEscape,
  useBodyScrollLock,
  useOverlayDepth,
  useOverlayTop,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldCommandFilter = (value: string, search: string, keywords?: string[]) => boolean;

function defaultFilter(value: string, search: string, keywords?: string[]): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  if (value.toLowerCase().includes(needle)) return true;
  if (keywords?.some((kw) => kw.toLowerCase().includes(needle))) return true;
  return false;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join(" ");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

type CollectedItem = {
  value: string;
  disabled: boolean;
  onSelect?: (value: string) => void;
};

type CommandContextValue = {
  id: string;
  listId: string;
  search: string;
  setSearch: (next: string) => void;
  activeValue: string | null;
  setActiveValue: (next: string | null) => void;
  visibleItems: CollectedItem[];
  matches: (value: string, keywords?: string[]) => boolean;
  selectValue: (value: string) => void;
  moveActive: (dir: "next" | "prev" | "first" | "last") => void;
  itemId: (value: string) => string;
};

const CommandContext = React.createContext<CommandContextValue | null>(null);

const subscribeNoop = () => () => {};
const useIsClient = () => React.useSyncExternalStore(subscribeNoop, () => true, () => false);

function assignRef<T>(target: React.Ref<T> | undefined, node: T | null) {
  if (typeof target === "function") target(node);
  else if (target && typeof target === "object") {
    (target as React.MutableRefObject<T | null>).current = node;
  }
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
}

function collectVisibleItems(
  node: React.ReactNode,
  matches: (value: string, keywords?: string[]) => boolean,
  out: CollectedItem[],
): void {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return;
    if (child.type === FoldCommandItem) {
      const rawValue =
        typeof child.props.value === "string"
          ? child.props.value
          : extractText(child.props.children as React.ReactNode).trim();
      const keywords = child.props.keywords as string[] | undefined;
      const text = extractText(child.props.children as React.ReactNode).trim();
      const allKeywords = text && text !== rawValue ? [text, ...(keywords ?? [])] : keywords;
      if (matches(rawValue, allKeywords)) {
        out.push({
          value: rawValue,
          disabled: Boolean(child.props.disabled),
          onSelect: child.props.onSelect as ((value: string) => void) | undefined,
        });
      }
      return;
    }
    if (child.props.children !== undefined) {
      collectVisibleItems(child.props.children as React.ReactNode, matches, out);
    }
    if (Array.isArray(child.props.items)) {
      collectVisibleItems(child.props.items as React.ReactNode, matches, out);
    }
  });
}

function groupHasVisibleItems(
  node: React.ReactNode,
  matches: (value: string, keywords?: string[]) => boolean,
): { foundAny: boolean; visibleCount: number } {
  let foundAny = false;
  let visibleCount = 0;
  const walk = (n: React.ReactNode) => {
    React.Children.forEach(n, (child) => {
      if (!React.isValidElement<Record<string, unknown>>(child)) return;
      if (child.type === FoldCommandItem) {
        foundAny = true;
        const rawValue =
          typeof child.props.value === "string"
            ? child.props.value
            : extractText(child.props.children as React.ReactNode).trim();
        const keywords = child.props.keywords as string[] | undefined;
        const text = extractText(child.props.children as React.ReactNode).trim();
        const allKeywords = text && text !== rawValue ? [text, ...(keywords ?? [])] : keywords;
        if (matches(rawValue, allKeywords)) visibleCount += 1;
        return;
      }
      if (child.props.children !== undefined) {
        walk(child.props.children as React.ReactNode);
      }
    });
  };
  walk(node);
  return { foundAny, visibleCount };
}

export interface FoldCommandProps extends React.ComponentPropsWithRef<"div"> {
  label?: string;
  filter?: FoldCommandFilter;
  search?: string;
  defaultSearch?: string;
  onSearchChange?: (search: string) => void;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  loop?: boolean;
  grain?: number;
  speed?: number;
}

export function FoldCommand({
  label = "Command menu",
  filter = defaultFilter,
  search: controlledSearch,
  defaultSearch = "",
  onSearchChange,
  value: controlledValue,
  defaultValue,
  onValueChange,
  loop = true,
  grain,
  speed,
  className,
  style,
  children,
  ref,
  ...rest
}: FoldCommandProps) {
  const id = React.useId();
  const listId = `${id}-list`;

  const isSearchControlled = controlledSearch !== undefined;
  const [innerSearch, setInnerSearch] = React.useState(defaultSearch);
  const search = isSearchControlled ? controlledSearch : innerSearch;

  const isValueControlled = controlledValue !== undefined;
  const [innerActive, setInnerActive] = React.useState<string | null>(defaultValue ?? null);
  const rawActive = isValueControlled ? controlledValue : innerActive;

  const setSearch = React.useCallback(
    (next: string) => {
      if (!isSearchControlled) setInnerSearch(next);
      onSearchChange?.(next);
    },
    [isSearchControlled, onSearchChange],
  );

  const setActiveValue = React.useCallback(
    (next: string | null) => {
      if (!isValueControlled) setInnerActive(next);
      if (next !== null) onValueChange?.(next);
    },
    [isValueControlled, onValueChange],
  );

  const matches = React.useCallback(
    (value: string, keywords?: string[]) => filter(value, search, keywords),
    [filter, search],
  );

  const visibleItems = React.useMemo(() => {
    const out: CollectedItem[] = [];
    collectVisibleItems(children, matches, out);
    return out;
  }, [children, matches]);

  const enabledItems = React.useMemo(
    () => visibleItems.filter((item) => !item.disabled),
    [visibleItems],
  );

  const activeValue = React.useMemo(() => {
    const first = enabledItems[0];
    if (!first) return null;
    if (rawActive && enabledItems.some((item) => item.value === rawActive)) {
      return rawActive;
    }
    return first.value;
  }, [enabledItems, rawActive]);

  const moveActive = React.useCallback(
    (dir: "next" | "prev" | "first" | "last") => {
      const first = enabledItems[0];
      const last = enabledItems[enabledItems.length - 1];
      if (!first || !last) return;
      if (dir === "first") {
        setActiveValue(first.value);
        return;
      }
      if (dir === "last") {
        setActiveValue(last.value);
        return;
      }
      const idx = enabledItems.findIndex((item) => item.value === activeValue);
      const delta = dir === "next" ? 1 : -1;
      let nextIdx = idx + delta;
      if (loop) {
        nextIdx = (nextIdx + enabledItems.length) % enabledItems.length;
      } else {
        nextIdx = Math.max(0, Math.min(enabledItems.length - 1, nextIdx));
      }
      const target = enabledItems[nextIdx];
      if (target) setActiveValue(target.value);
    },
    [enabledItems, activeValue, loop, setActiveValue],
  );

  const selectValue = React.useCallback(
    (val: string) => {
      const target = enabledItems.find((item) => item.value === val);
      if (!target) return;
      target.onSelect?.(target.value);
    },
    [enabledItems],
  );

  const itemId = React.useCallback((val: string) => `${id}-item-${slugify(val)}`, [id]);

  const ctxValue = React.useMemo<CommandContextValue>(
    () => ({
      id,
      listId,
      search,
      setSearch,
      activeValue,
      setActiveValue,
      visibleItems,
      matches,
      selectValue,
      moveActive,
      itemId,
    }),
    [
      id,
      listId,
      search,
      setSearch,
      activeValue,
      setActiveValue,
      visibleItems,
      matches,
      selectValue,
      moveActive,
      itemId,
    ],
  );

  return (
    <CommandContext.Provider value={ctxValue}>
      <div
        ref={ref}
        data-fold-component="command"
        data-slot="command"
        aria-label={rest["aria-label"] ?? label}
        style={foldVars(grain, speed, style)}
        className={cn("fold-sheet fold-command", className)}
        {...rest}
      >
        {children}
      </div>
    </CommandContext.Provider>
  );
}

export interface FoldCommandInputProps
  extends Omit<React.ComponentPropsWithRef<"input">, "value" | "onChange"> {
  value?: string;
  onValueChange?: (value: string) => void;
}

export function FoldCommandInput({
  value,
  onValueChange,
  placeholder = "Type a command or search...",
  className,
  onKeyDown,
  ref,
  ...rest
}: FoldCommandInputProps) {
  const ctx = React.useContext(CommandContext);
  const current = value ?? ctx?.search ?? "";
  const activeId = ctx?.activeValue ? ctx.itemId(ctx.activeValue) : undefined;

  return (
    <div data-slot="command-input-wrap" className="fold-command-input-wrap">
      <Search aria-hidden="true" className="fold-command-icon h-4 w-4 shrink-0" />
      <input
        ref={ref}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded="true"
        aria-autocomplete="list"
        aria-controls={ctx?.listId}
        aria-activedescendant={activeId}
        aria-label={rest["aria-label"] ?? placeholder}
        placeholder={placeholder}
        value={current}
        data-slot="command-input"
        className={cn("fold-command-input", className)}
        onChange={(e) => {
          ctx?.setSearch(e.target.value);
          onValueChange?.(e.target.value);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || !ctx) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            ctx.moveActive("next");
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            ctx.moveActive("prev");
          } else if (e.key === "Home") {
            e.preventDefault();
            ctx.moveActive("first");
          } else if (e.key === "End") {
            e.preventDefault();
            ctx.moveActive("last");
          } else if (e.key === "Enter" && ctx.activeValue) {
            e.preventDefault();
            ctx.selectValue(ctx.activeValue);
          }
        }}
        {...rest}
      />
    </div>
  );
}

export function FoldCommandList({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  const ctx = React.useContext(CommandContext);
  return (
    <div
      ref={ref}
      id={ctx?.listId}
      role="listbox"
      aria-label={rest["aria-label"] ?? "Commands"}
      data-slot="command-list"
      className={cn("fold-command-list fold-overlay-scroll", className)}
      {...rest}
    />
  );
}

export function FoldCommandEmpty({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  const ctx = React.useContext(CommandContext);
  if (ctx && ctx.visibleItems.length > 0) return null;
  return (
    <div
      ref={ref}
      role="status"
      data-slot="command-empty"
      className={cn("fold-command-empty", className)}
      {...rest}
    />
  );
}

export interface FoldCommandGroupProps extends React.ComponentPropsWithRef<"div"> {
  heading?: React.ReactNode;
}

export function FoldCommandGroup({
  heading,
  className,
  children,
  ref,
  ...rest
}: FoldCommandGroupProps) {
  const ctx = React.useContext(CommandContext);
  const headingId = React.useId();

  if (ctx) {
    const { foundAny, visibleCount } = groupHasVisibleItems(children, ctx.matches);
    if (foundAny && visibleCount === 0) return null;
  }

  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={heading ? headingId : undefined}
      data-slot="command-group"
      className={cn("fold-command-group", className)}
      {...rest}
    >
      {heading && (
        <div id={headingId} data-slot="command-group-heading" className="fold-command-group-heading">
          {heading}
        </div>
      )}
      {children}
    </div>
  );
}

export interface FoldCommandItemProps extends Omit<React.ComponentPropsWithRef<"div">, "onSelect"> {
  value?: string;
  keywords?: string[];
  disabled?: boolean;
  onSelect?: (value: string) => void;
}

export function FoldCommandItem({
  value,
  keywords,
  disabled = false,
  onSelect,
  className,
  children,
  onClick,
  onPointerMove,
  ref,
  ...rest
}: FoldCommandItemProps) {
  const ctx = React.useContext(CommandContext);
  const text = extractText(children).trim();
  const itemValue = value ?? text;
  const allKeywords = text && text !== itemValue ? [text, ...(keywords ?? [])] : keywords;

  if (ctx && !ctx.matches(itemValue, allKeywords)) return null;

  const isActive = !disabled && ctx?.activeValue === itemValue;

  return (
    <div
      ref={ref}
      id={ctx?.itemId(itemValue)}
      role="option"
      aria-selected={isActive}
      aria-disabled={disabled || undefined}
      data-slot="command-item"
      data-value={itemValue}
      data-active={isActive || undefined}
      data-disabled={disabled || undefined}
      className={cn("fold-command-item", className)}
      onPointerMove={(e) => {
        if (!disabled) ctx?.setActiveValue(itemValue);
        onPointerMove?.(e);
      }}
      onPointerDown={(e) => e.preventDefault()}
      onClick={(e) => {
        if (disabled) return;
        ctx?.setActiveValue(itemValue);
        onSelect?.(itemValue);
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function FoldCommandSeparator({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  const ctx = React.useContext(CommandContext);
  if (ctx && ctx.search.trim().length > 0) return null;
  return (
    <div
      ref={ref}
      role="separator"
      data-slot="command-separator"
      className={cn("fold-command-separator", className)}
      {...rest}
    />
  );
}

export function FoldCommandShortcut({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"span">) {
  return (
    <span
      ref={ref}
      data-slot="command-shortcut"
      className={cn("fold-command-shortcut", className)}
      {...rest}
    />
  );
}

export interface FoldCommandDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
  grain?: number;
  speed?: number;
  className?: string;
  children: React.ReactNode;
}

export function FoldCommandDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  title = "Command palette",
  description = "Search for a command to run.",
  grain,
  speed = 1,
  className,
  children,
}: FoldCommandDialogProps) {
  const id = React.useId();
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const isClient = useIsClient();
  const reduced = useReducedMotion();

  const isControlled = controlledOpen !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(defaultOpen);
  const open = isControlled ? controlledOpen : innerOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setInnerOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  useBodyScrollLock(open);
  const isTop = useOverlayTop(id, open);
  const depth = useOverlayDepth(id);

  const overlayRef = React.useRef<HTMLDivElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const leavesRef = React.useRef<(HTMLElement | null)[]>([]);
  const wasOpenRef = React.useRef(false);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);

  const fast = Math.max(0.25, Math.min(4, speed));

  // Split FoldCommandInput into leaf 1 and remaining children (list) into leaf 2.
  const childArray = React.Children.toArray(children);
  const headNodes: React.ReactNode[] = [];
  const bodyNodes: React.ReactNode[] = [];
  for (const child of childArray) {
    if (React.isValidElement(child) && child.type === FoldCommandInput) {
      headNodes.push(child);
    } else {
      bodyNodes.push(child);
    }
  }
  const leafItems = [
    <div key="head" className="fold-sheet fold-command-dialog-head">
      {headNodes}
    </div>,
    <div key="body" className="fold-sheet fold-command-dialog-body">
      {bodyNodes}
    </div>,
  ];

  useSpring(
    open ? 1 : 0,
    (p) => {
      const overlay = overlayRef.current;
      const clamped = clamp(p);
      if (still()) {
        for (const leaf of leavesRef.current) {
          if (!leaf) continue;
          leaf.style.transform = "";
          leaf.style.visibility = open ? "visible" : "hidden";
          leaf.style.opacity = open ? "1" : "0";
        }
        if (overlay) {
          overlay.style.visibility = open ? "visible" : "hidden";
          overlay.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${open ? "0.45" : "0"})`;
        }
        return;
      }
      for (const leaf of leavesRef.current) {
        if (leaf) leaf.style.opacity = "";
      }
      unfold(leavesRef.current, leafItems.length, clamped, "down");
      if (open) {
        for (const leaf of leavesRef.current) {
          if (leaf) leaf.style.visibility = "visible";
        }
      }
      if (overlay) {
        overlay.style.visibility = clamped < 0.004 && !open ? "hidden" : "visible";
        overlay.style.backgroundColor = `rgb(var(--fold-shade, 22 32 42) / ${(0.45 * clamped).toFixed(3)})`;
      }
    },
    { k: 140 * fast * fast, c: 21 * fast },
  );

  React.useLayoutEffect(() => {
    if (open && overlayRef.current) {
      overlayRef.current.style.visibility = "visible";
      overlayRef.current.querySelectorAll<HTMLElement>(".fold-leaf").forEach((leaf) => {
        leaf.style.visibility = "visible";
      });
    }
  }, [open, isClient]);

  React.useEffect(() => {
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        const active = document.activeElement;
        lastFocusedRef.current =
          active instanceof HTMLElement && active !== document.body ? active : null;
      }
      const input = dialogRef.current?.querySelector<HTMLElement>('input[role="combobox"]');
      (input ?? dialogRef.current)?.focus();
      return;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = lastFocusedRef.current?.isConnected ? lastFocusedRef.current : null;
      lastFocusedRef.current = null;
      target?.focus();
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTop() && claimEscape(e)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isTop, setOpen]);

  if (!isClient) return null;

  const zStyle = depth > 0 ? { zIndex: 60 + depth } : undefined;

  const overlay = (
    <div
      ref={overlayRef}
      data-slot="command-dialog-overlay"
      data-state={open ? "open" : "closed"}
      aria-hidden={!open || undefined}
      inert={!open}
      style={foldVars(grain, fast, { ...zStyle, visibility: open ? "visible" : "hidden" })}
      className={cn(
        "fold-command-dialog-overlay",
        !open && "pointer-events-none",
        reduced && "fold-command-dialog-reduced",
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && isTop()) {
          e.preventDefault();
          setOpen(false);
        }
      }}
    >
      <div
        ref={(node) => {
          dialogRef.current = node;
          assignRef(undefined, node);
        }}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        data-slot="command-dialog-content"
        className={cn("fold-command-dialog-content", className)}
      >
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
        <p id={descId} className="sr-only">
          {description}
        </p>
        <FoldCommand label={title} grain={grain} speed={fast} className="fold-command-in-dialog">
          <Leaves at={leavesRef} dir="down" items={leafItems} />
        </FoldCommand>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
