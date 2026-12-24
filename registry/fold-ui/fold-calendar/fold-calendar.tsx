"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { Flap, peeler } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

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

/** A month of days as a grid. Changing month peels the page away from a corner, like a desk calendar. */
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
  const narrow = new Intl.DateTimeFormat(locale, { weekday: "narrow" });

  const month = cursor ? monthOf(cursor) : null;
  const reduced = useReducedMotion();
  // The month that is leaving, laid over the live one while it peels away.
  const [shown, setShown] = React.useState(month);
  const [leaving, setLeaving] = React.useState<{ month: number; forward: boolean } | null>(null);
  if (month !== shown) {
    setShown(month);
    setLeaving(shown === null || month === null ? null : { month: shown, forward: month > shown });
  }
  // The month a pointed-at button leads to, seen where the corner has lifted.
  const [peek, setPeek] = React.useState<number | null>(null);
  const pages = React.useRef<HTMLDivElement>(null);
  const cover = React.useRef<HTMLDivElement>(null);
  const reveal = React.useRef<HTMLDivElement>(null);
  const flap = React.useRef<SVGSVGElement>(null);
  const peel = React.useRef<ReturnType<typeof peeler> | null>(null);
  const settle = React.useRef<number | undefined>(undefined);
  const fading = React.useRef<number | undefined>(undefined);
  const ready = month !== null;

  React.useEffect(() => {
    if (!ready) return;
    const p = peeler(pages.current!, reveal.current!, flap.current!);
    peel.current = p;
    return () => {
      window.clearTimeout(settle.current);
      window.clearTimeout(fading.current);
      p.stop();
    };
  }, [ready]);

  React.useLayoutEffect(() => {
    if (!leaving) return;
    window.clearTimeout(settle.current);
    window.clearTimeout(fading.current);
    const done = () => setLeaving(null);
    if (reduced) {
      const fade = cover.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" });
      fading.current = window.setTimeout(() => {
        fade?.cancel();
        done();
      }, 180);
      return;
    }
    peel.current?.sweep(done, [leaving.forward ? 1 : 0, 1]);
  }, [leaving, reduced]);

  const lift = (by: 1 | -1) => {
    if (month === null || leaving || reduced) return;
    window.clearTimeout(settle.current);
    setPeek(month + by);
    peel.current?.pull([by > 0 ? 1 : 0, 1], [by > 0 ? -84 : 84, -64]);
  };
  const drop = () => {
    peel.current?.rest();
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setPeek(null), 450);
  };
  const turn = (by: 1 | -1) => {
    if (!cursor) return;
    setPeek(null);
    go(addMonths(cursor, by));
  };

  const sheet = (month: number, isLive: boolean) => {
    const first = day(Math.floor(month / 12), month % 12, 1);
    const lead = (first.getDay() - weekStartsOn + 7) % 7;
    // Six weeks always, so every month is the same size of page.
    const weeks = Array.from({ length: 6 }, (_, w) =>
      Array.from({ length: 7 }, (_, i) => day(first.getFullYear(), first.getMonth(), w * 7 + i - lead + 1)),
    );
    const marks = (date: Date) => ({
      "data-out": date.getMonth() !== first.getMonth() || undefined,
      "data-on": same(date, selected) || undefined,
      "data-today": same(date, today) || undefined,
      "data-off": !allowed(date) || undefined,
    });
    if (!isLive)
      return weeks.flat().map((date) => (
        <span key={+date} {...marks(date)}>
          {date.getDate()}
        </span>
      ));
    return (
      <table role="grid" aria-labelledby={`${id}-title`} onKeyDown={onKeyDown} className="fold-calendar-days">
        <thead className="sr-only">
          <tr>
            {weekdays.map((w) => (
              <th key={+w} scope="col" abbr={new Intl.DateTimeFormat(locale, { weekday: "long" }).format(w)}>
                {narrow.format(w)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((date, i) => {
                const isToday = same(date, today);
                return (
                  <td key={i} role="gridcell" aria-selected={same(date, selected)}>
                    <button
                      type="button"
                      {...marks(date)}
                      tabIndex={same(date, cursor) ? 0 : -1}
                      aria-label={full.format(date) + (isToday ? ", today" : "")}
                      aria-current={isToday ? "date" : undefined}
                      aria-disabled={!allowed(date) || undefined}
                      onClick={() => choose(date)}
                    >
                      {date.getDate()}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const step = (by: 1 | -1, label: string, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      className="fold-calendar-step"
      aria-label={label}
      onClick={() => turn(by)}
      onPointerEnter={(e) => e.pointerType === "mouse" && lift(by)}
      onPointerLeave={drop}
    >
      <Icon aria-hidden="true" size={22} />
    </button>
  );
  // Under the peel is the month being turned to: the live one mid turn, or the one pointed at.
  const revealed = leaving ? (reduced ? null : month) : peek;

  return (
    <div data-fold-component="calendar" className={cn("fold-calendar", className)} style={foldVars(grain, speed)}>
      <div className="fold-calendar-head">
        <span id={`${id}-title`} className="fold-calendar-title" aria-live="polite">
          {month === null ? "" : title(month)}
        </span>
        {step(-1, "Previous month", ChevronLeft)}
        {step(1, "Next month", ChevronRight)}
      </div>
      <div className="fold-calendar-week" aria-hidden="true">
        {weekdays.map((w) => (
          <span key={+w}>{narrow.format(w)}</span>
        ))}
      </div>
      <div ref={live}>
        {month === null ? (
          <div className="fold-calendar-pages" />
        ) : (
          <div ref={pages} className="fold-calendar-pages">
            {sheet(month, true)}
            <div
              ref={cover}
              className="fold-calendar-days fold-calendar-copy"
              data-fold-turning={leaving ? "" : undefined}
              hidden={!leaving}
              aria-hidden="true"
              inert
            >
              {leaving && sheet(leaving.month, false)}
              <Grain />
            </div>
            <div
              ref={reveal}
              className="fold-calendar-days fold-calendar-copy"
              data-fold-peek={!leaving && peek !== null ? "" : undefined}
              hidden={revealed === null}
              aria-hidden="true"
              inert
            >
              {revealed !== null && sheet(revealed, false)}
              <Grain />
            </div>
            <Flap ref={flap} />
          </div>
        )}
      </div>
    </div>
  );
}
