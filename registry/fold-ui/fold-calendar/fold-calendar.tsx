"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { FoldPages, foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldCalendarProps = {
  /** The chosen day in controlled use. `null` is no day. */
  value?: Date | null;
  defaultValue?: Date;
  onValueChange?: (day: Date) => void;
  /** First day that can be chosen. */
  min?: Date;
  /** Last day that can be chosen. */
  max?: Date;
  /** The day marked as today. The visitor's own day by default. */
  today?: Date;
  /** Language of the month and day names. */
  locale?: string;
  /** 0 is Sunday, 1 is Monday. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

const day = (y: number, m: number, d: number) => new Date(y, m, d);
const dayOf = (date: Date) => day(date.getFullYear(), date.getMonth(), date.getDate());
const monthOf = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const same = (a: Date | null, b: Date | null) => !!a && !!b && +dayOf(a) === +dayOf(b);
/** The same day some months away, held inside a shorter month. */
const addMonths = (date: Date, by: number) => {
  const end = day(date.getFullYear(), date.getMonth() + by + 1, 0).getDate();
  return day(date.getFullYear(), date.getMonth() + by, Math.min(date.getDate(), end));
};

const never = () => () => {};
const clientDay = () => dayOf(new Date()).getTime();

const NAV =
  "flex h-11 w-11 items-center justify-center hover:bg-[var(--fold-stage)] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--fold-accent)]";

/** A month of days as a grid. Changing month folds half the page over, like a book. */
export function FoldCalendar({
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  today: todayProp,
  locale = "en",
  weekStartsOn = 0,
  grain,
  speed,
  className,
}: FoldCalendarProps) {
  const id = React.useId();
  // The server does not know the visitor's date, so it is read on the client.
  const clock = React.useSyncExternalStore(never, clientDay, () => 0);
  const today = todayProp ?? (clock ? new Date(clock) : null);
  const [internal, setInternal] = React.useState(defaultValue ?? null);
  const selected = value !== undefined ? value : internal;
  const selectedKey = selected ? +dayOf(selected) : 0;
  const [moved, setMoved] = React.useState<{ to: Date; from: number } | null>(null);
  // A new value from outside brings the calendar back to it.
  const cursor = moved && moved.from === selectedKey ? moved.to : (selected ?? today);
  const live = React.useRef<HTMLDivElement>(null);
  const refocus = React.useRef(false);

  React.useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    live.current?.querySelector<HTMLElement>('[role="grid"] [tabindex="0"]')?.focus({ preventScroll: true });
  });

  const allowed = (date: Date) => !(min && date < dayOf(min)) && !(max && date > dayOf(max));
  const go = (to: Date, focus = false) => {
    refocus.current = focus;
    setMoved({ to, from: selectedKey });
  };
  const choose = (date: Date) => {
    if (!allowed(date)) return;
    if (value === undefined) setInternal(date);
    onValueChange?.(date);
    // The cursor follows the choice whether or not the parent accepts it.
    setMoved({ to: date, from: value === undefined ? +date : selectedKey });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!cursor) return;
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const d = cursor.getDate();
    const inWeek = (cursor.getDay() - weekStartsOn + 7) % 7;
    const to =
      e.key === "ArrowLeft" ? day(y, m, d - 1)
      : e.key === "ArrowRight" ? day(y, m, d + 1)
      : e.key === "ArrowUp" ? day(y, m, d - 7)
      : e.key === "ArrowDown" ? day(y, m, d + 7)
      : e.key === "Home" ? day(y, m, d - inWeek)
      : e.key === "End" ? day(y, m, d - inWeek + 6)
      : e.key === "PageUp" ? addMonths(cursor, e.shiftKey ? -12 : -1)
      : e.key === "PageDown" ? addMonths(cursor, e.shiftKey ? 12 : 1)
      : null;
    if (!to) return;
    e.preventDefault();
    go(to, true);
  };

  const title = (month: number) =>
    new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(day(Math.floor(month / 12), month % 12, 1));
  const full = new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  // 1 February 2026 was a Sunday.
  const weekdays = Array.from({ length: 7 }, (_, i) => day(2026, 1, 1 + weekStartsOn + i));

  const sheet = (month: number, isLive: boolean) => {
    const first = day(Math.floor(month / 12), month % 12, 1);
    const lead = (first.getDay() - weekStartsOn + 7) % 7;
    const days = day(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    // Six weeks always, so every month is the same size of page.
    const weeks = Array.from({ length: 6 }, (_, w) =>
      Array.from({ length: 7 }, (_, i) => {
        const n = w * 7 + i - lead + 1;
        return n >= 1 && n <= days ? day(first.getFullYear(), first.getMonth(), n) : null;
      }),
    );
    const Table = isLive ? "table" : "div";
    const Row = isLive ? "tr" : "div";
    const Cell = isLive ? "td" : "div";
    return (
      <Table
        {...(isLive ? { role: "grid", "aria-labelledby": `${id}-title`, onKeyDown } : {})}
        className="block w-full border-collapse"
      >
        {isLive && (
          <thead className="block">
            <tr className="flex">
              {weekdays.map((w) => (
                <th key={+w} scope="col" abbr={new Intl.DateTimeFormat(locale, { weekday: "long" }).format(w)} className="flex h-8 flex-1 items-center justify-center text-xs font-normal text-[var(--fold-ink-muted)]">
                  {new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(w)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        {!isLive && (
          <div className="flex">
            {weekdays.map((w) => (
              <div key={+w} className="flex h-8 flex-1 items-center justify-center text-xs text-[var(--fold-ink-muted)]">
                {new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(w)}
              </div>
            ))}
          </div>
        )}
        {React.createElement(
          isLive ? "tbody" : "div",
          { className: "block" },
          weeks.map((week, w) => (
            <Row key={w} className="flex">
              {week.map((date, i) => {
                const chosen = same(date, selected);
                const isToday = same(date, today);
                const off = !!date && !allowed(date);
                const look = cn(
                  "flex h-10 w-full items-center justify-center border text-sm tabular-nums",
                  chosen ? "border-[var(--fold-face)] bg-[var(--fold-face)] text-[var(--fold-accent-ink)]" : "border-transparent",
                  isToday && !chosen && "border-[var(--fold-rule-strong)]",
                  off && "opacity-35",
                );
                return (
                  <Cell key={i} {...(isLive ? { role: "gridcell", "aria-selected": date ? chosen : undefined } : {})} className="block min-w-0 flex-1 p-0">
                    {!date ? (
                      <span className="block h-10" />
                    ) : isLive ? (
                      <button
                        type="button"
                        tabIndex={same(date, cursor) ? 0 : -1}
                        aria-label={full.format(date) + (isToday ? ", today" : "")}
                        aria-current={isToday ? "date" : undefined}
                        aria-disabled={off || undefined}
                        className={cn(look, "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fold-ink)]", !chosen && !off && "hover:bg-[var(--fold-stage)]")}
                        onClick={() => choose(date)}
                      >
                        {date.getDate()}
                      </button>
                    ) : (
                      <span className={look}>{date.getDate()}</span>
                    )}
                  </Cell>
                );
              })}
            </Row>
          )),
        )}
      </Table>
    );
  };

  const month = cursor ? monthOf(cursor) : null;

  return (
    <div
      data-fold-component="calendar"
      className={cn("w-[19.5rem] max-w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] p-2 shadow-[4px_4px_0_0_var(--fold-block-ink)]", className)}
      style={foldVars(grain, speed)}
    >
      <div className="flex items-center justify-between">
        <button type="button" className={NAV} aria-label="Previous month" onClick={() => cursor && go(addMonths(cursor, -1))}>
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <span id={`${id}-title`} className="font-medium" aria-live="polite">{month === null ? "" : title(month)}</span>
        <button type="button" className={NAV} aria-label="Next month" onClick={() => cursor && go(addMonths(cursor, 1))}>
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <div ref={live}>
        {month === null ? (
          <div className="h-[17rem]" />
        ) : (
          <FoldPages page={month} forward="bottom" ms={560} render={sheet} />
        )}
      </div>
    </div>
  );
}
