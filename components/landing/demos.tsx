"use client";

import * as React from "react";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import { ScrollFoldFlap, ScrollFoldStack } from "@/registry/fold-ui/scroll-fold-stack/scroll-fold-stack";
import { ViewportUnfold } from "@/registry/fold-ui/viewport-unfold/viewport-unfold";
import { cn } from "@/lib/utils";

const CREASE = "32 25 20";

function useReducedMotion() {
  return React.useSyncExternalStore(
    (notify) => {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function Stage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid place-items-center rounded-[calc(var(--radius)*2)] bg-stage px-4 py-10 sm:px-10 sm:py-14", className)}>
      {children}
    </div>
  );
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={cn("size-4 transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none", up && "rotate-180")}
    >
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SPECS = [
  ["Paper", "100 gsm, cream"],
  ["Pages", "192, 5 mm dot grid"],
  ["Binding", "Sewn, lies flat"],
  ["Ships", "In 2 to 3 days"],
] as const;

export function DrawerDemo() {
  const [open, setOpen] = React.useState(false);
  const reduced = useReducedMotion();
  const id = React.useId();

  return (
    <Stage>
      <article className="w-full max-w-sm rounded-[calc(var(--radius)*1.5)] bg-sheet shadow-lift">
        <div className="flex items-baseline justify-between gap-4 px-5 pt-5">
          <h4 className="font-medium">A5 dot-grid notebook</h4>
          <p className="tabular-nums">$24</p>
        </div>
        <p className="px-5 pt-1 t-small text-ink-2">Linen cover in rust, 192 pages.</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="press target mx-2 mb-2 mt-3 flex w-[calc(100%-1rem)] items-center justify-between rounded-[var(--radius)] px-3 py-2 t-small font-medium hover:bg-stage"
        >
          {open ? "Hide details" : "Details"}
          <Chevron up={open} />
        </button>
        <FoldDrawer
          id={id}
          open={open}
          duration={reduced ? 0 : 380}
          creaseColor={CREASE}
          creaseOpacity={0.3}
          contentClassName={open && reduced ? "fade-in" : undefined}
        >
          <dl className="mx-5 grid grid-cols-[auto_1fr] gap-x-6 border-t border-rule py-4 t-small">
            {SPECS.map(([term, value]) => (
              <div key={term} className="col-span-2 grid grid-cols-subgrid py-1">
                <dt className="text-ink-2">{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </FoldDrawer>
      </article>
    </Stage>
  );
}

const MAIL = [
  { from: "Mara Ilić", subject: "Proofs for the spring catalogue", time: "9:41", unread: true },
  { from: "Paper & Co.", subject: "Your order has shipped", time: "9:12", unread: true },
  { from: "Tomás Reyes", subject: "Re: crease angle on the menu", time: "8:57", unread: false },
  { from: "Studio Kiln", subject: "Invoice 0412", time: "Yesterday", unread: true },
  { from: "Ana Lindqvist", subject: "Lunch on Thursday?", time: "Yesterday", unread: false },
  { from: "GitHub", subject: "[fold-ui] New issue: horizontal drawer in RTL", time: "Tue", unread: true },
  { from: "Jun Watanabe", subject: "Origami workshop photos", time: "Tue", unread: false },
  { from: "Print House", subject: "Your quote for 500 booklets", time: "Mon", unread: false },
  { from: "Mara Ilić", subject: "Cover stock samples", time: "Mon", unread: false },
  { from: "Bank", subject: "Statement for November", time: "1 Dec", unread: false },
  { from: "Tomás Reyes", subject: "Typeface licence renewal", time: "30 Nov", unread: false },
  { from: "Ana Lindqvist", subject: "Photos from the opening", time: "28 Nov", unread: false },
];

const ORDERS = [
  { value: "bottom-up", label: "Bottom row first" },
  { value: "top-down", label: "Top row first" },
] as const;

export function StackDemo() {
  const scroller = React.useRef<HTMLDivElement>(null);
  const [order, setOrder] = React.useState<"bottom-up" | "top-down">("bottom-up");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const mail = unreadOnly ? MAIL.filter((m) => m.unread) : MAIL;

  return (
    <div className="grid gap-4">
      <Stage className="px-3 py-6 sm:py-10">
        <div
          ref={scroller}
          tabIndex={0}
          aria-label="Inbox. Scroll it to fold the header away."
          className="h-[26rem] w-full max-w-sm overflow-y-auto overscroll-contain rounded-[calc(var(--radius)*1.5)] bg-sheet shadow-lift"
        >
          <ScrollFoldStack
            scrollContainerRef={scroller}
            reserveHeight
            order={order}
            creaseColor={CREASE}
            creaseOpacity={0.32}
          >
            <ScrollFoldFlap flapClassName="bg-ink text-paper">
              <p className="px-4 py-2.5 t-small">Free returns until 31 January</p>
            </ScrollFoldFlap>
            <ScrollFoldFlap flapClassName="bg-sheet">
              <div className="flex items-baseline justify-between px-4 pb-1 pt-4">
                <h4 className="t-name">Inbox</h4>
                <p className="t-small text-ink-2">{MAIL.filter((m) => m.unread).length} unread</p>
              </div>
            </ScrollFoldFlap>
            <ScrollFoldFlap flapClassName="bg-sheet border-b border-rule">
              <div className="flex gap-1 px-3 py-2.5" role="group" aria-label="Filter">
                {[false, true].map((only) => (
                  <button
                    key={String(only)}
                    type="button"
                    aria-pressed={unreadOnly === only}
                    onClick={() => setUnreadOnly(only)}
                    className="press min-h-8 rounded-full border border-rule px-3 t-small aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                  >
                    {only ? "Unread" : "All"}
                  </button>
                ))}
              </div>
            </ScrollFoldFlap>
          </ScrollFoldStack>
          <ul>
            {mail.map((m) => (
              <li key={m.from + m.subject} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-rule/70 px-4 py-3 last:border-0">
                <span className={cn("truncate t-small", m.unread ? "font-semibold" : "text-ink-2")}>{m.from}</span>
                <span className="t-small tabular-nums text-ink-2">{m.time}</span>
                <span className="col-span-2 truncate t-small">{m.subject}</span>
              </li>
            ))}
          </ul>
        </div>
      </Stage>
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <legend className="sr-only">Fold order</legend>
        <span aria-hidden="true" className="t-small text-ink-2">
          Fold order
        </span>
        <div className="flex rounded-[var(--radius)] border border-rule p-0.5">
          {ORDERS.map(({ value, label }) => (
            <label
              key={value}
              className="press target flex min-h-8 cursor-pointer items-center rounded-[calc(var(--radius)*0.7)] px-3 t-small text-ink-2 has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
            >
              <input
                type="radio"
                name="fold-order"
                value={value}
                checked={order === value}
                onChange={() => {
                  setOrder(value);
                  scroller.current?.scrollTo({ top: 0 });
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

const RECEIPT = [
  ["A5 dot-grid notebook × 2", "48.00"],
  ["Bone folder", "12.00"],
  ["Kami, 100 sheets", "9.00"],
  ["Shipping", "5.00"],
] as const;

export function UnfoldDemo() {
  return (
    <Stage className="py-12 sm:py-16">
      <ViewportUnfold
        className="w-full max-w-sm"
        sheetClassName="rounded-[calc(var(--radius)*1.5)] bg-sheet shadow-lift"
        creaseColor={CREASE}
        creaseOpacity={0.34}
      >
        <Receipt />
      </ViewportUnfold>
    </Stage>
  );
}

function Receipt() {
  return (
        <div className="px-6 py-6">
          <div className="flex items-baseline justify-between gap-4">
            <h4 className="font-semibold">Paper &amp; Co.</h4>
            <p className="t-small text-ink-2">19 Dec 2026</p>
          </div>
          <p className="t-small text-ink-2">Order 2041</p>
          <table className="mt-5 w-full t-small">
            <caption className="sr-only">Items</caption>
            <tbody>
              {RECEIPT.map(([item, price]) => (
                <tr key={item} className="border-b border-dashed border-rule">
                  <th scope="row" className="py-2 text-left font-normal">
                    {item}
                  </th>
                  <td className="py-2 text-right tabular-nums">${price}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="pt-3 text-left font-semibold">
                  Total
                </th>
                <td className="pt-3 text-right font-semibold tabular-nums">$74.00</td>
              </tr>
            </tfoot>
          </table>
          <p className="mt-6 t-small text-ink-2">Thank you. Keep this receipt for returns.</p>
        </div>
  );
}
