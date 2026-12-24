"use client";

// The demos from the earlier landing page, kept so their browser checks still have a subject.

import * as React from "react";
import { OrigamiSvg } from "@/registry/fold-ui/origami-svg/origami-svg";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import { ScrollFoldFlap, ScrollFoldStack } from "@/registry/fold-ui/scroll-fold-stack/scroll-fold-stack";
import { ViewportUnfold } from "@/registry/fold-ui/viewport-unfold/viewport-unfold";
import { cn } from "@/lib/utils";

function Stage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid place-items-center py-6 sm:py-10", className)}>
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
  const id = React.useId();

  return (
    <Stage>
      {/* Two sheets: the card is fixed, the details are a second sheet hinged
          to its lower edge. The sheet carries its own paper, so the whole of
          it turns in 3D and nothing around it changes size. */}
      <article className="w-full max-w-sm">
        <div className="relative z-10 bg-sheet shadow-lift">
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
            className="press target mx-2 mb-2 mt-3 flex w-[calc(100%-1rem)] items-center justify-between px-3 py-2 t-small font-medium hover:bg-stage"
          >
            {open ? "Hide details" : "Details"}
            <Chevron up={open} />
          </button>
        </div>
        <FoldDrawer id={id} open={open} flapClassName="bg-sheet shadow-lift">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 px-5 py-4 t-small">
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
  { from: "Ana Lindqvist", subject: "Lunch on Thursday?", time: "Yesterday", unread: true },
  { from: "GitHub", subject: "[fold-ui] New issue: horizontal drawer in RTL", time: "Tue", unread: true },
  { from: "Jun Watanabe", subject: "Origami workshop photos", time: "Tue", unread: true },
  { from: "Print House", subject: "Your quote for 500 booklets", time: "Mon", unread: true },
  { from: "Mara Ilić", subject: "Cover stock samples", time: "Mon", unread: false },
  { from: "Bank", subject: "Statement for November", time: "1 Dec", unread: true },
  { from: "Tomás Reyes", subject: "Typeface licence renewal", time: "30 Nov", unread: false },
  { from: "Ana Lindqvist", subject: "Photos from the opening", time: "28 Nov", unread: false },
];

const ORDERS = [
  { value: "bottom-up", label: "Bottom row first" },
  { value: "top-down", label: "Top row first" },
] as const;

/** Page-scroll distance of the first fold at rest, so a partial fold shows. */
const REST_SCROLL = 26;

export function StackDemo() {
  const [order, setOrder] = React.useState<"bottom-up" | "top-down">("bottom-up");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const mail = unreadOnly ? MAIL.filter((m) => m.unread) : MAIL;
  const scroller = React.useRef<HTMLDivElement>(null);

  // Rest slightly scrolled so one flap is already part folded.
  React.useEffect(() => {
    const node = scroller.current;
    // Reduced motion cross-fades instead of turning, so leave it fully open.
    if (node && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.scrollTop = REST_SCROLL;
    }
  }, []);

  return (
    <div className="grid gap-4">
      <Stage className="px-3 py-6 sm:py-10">
        {/* A scroll surface sized to the viewport. Wheel, touch and arrow keys
            over it fold the flaps; at either end the page takes over. */}
        <div
          ref={scroller}
          role="region"
          aria-label="Inbox"
          tabIndex={0}
          data-slot="stack-demo-scroller"
          className="h-[min(26rem,calc(100svh-9rem))] w-full max-w-sm overflow-x-hidden overflow-y-auto overscroll-auto bg-sheet shadow-lift"
        >
          <ScrollFoldStack
            reserveHeight
            order={order}
            scrollContainerRef={scroller}
            className="top-0"
          >
            <ScrollFoldFlap flapClassName="bg-ink text-paper">
              <p className="px-4 py-2.5 t-small">Free returns until 31 January</p>
            </ScrollFoldFlap>
            <ScrollFoldFlap flapClassName="bg-sheet border-b border-rule">
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <h4 className="min-w-0 truncate pl-1 t-name">
                  Inbox <span className="t-small font-normal text-ink-2">{MAIL.filter((m) => m.unread).length} unread</span>
                </h4>
                <div className="flex shrink-0 gap-1" role="group" aria-label="Filter">
                  {[false, true].map((only) => (
                    <button
                      key={String(only)}
                      type="button"
                      aria-pressed={unreadOnly === only}
                      onClick={() => setUnreadOnly(only)}
                      className="press min-h-8 border border-rule px-2.5 t-small aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                    >
                      {only ? "Unread" : "All"}
                    </button>
                  ))}
                </div>
              </div>
            </ScrollFoldFlap>
          </ScrollFoldStack>
          <ul aria-label="Messages">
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
        <div className="flex border border-rule p-0.5">
          {ORDERS.map(({ value, label }) => (
            <label
              key={value}
              className="press target flex min-h-8 cursor-pointer items-center px-3 t-small text-ink-2 has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
            >
              <input
                type="radio"
                name="fold-order"
                value={value}
                checked={order === value}
                onChange={() => setOrder(value)}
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
        sheetClassName=" bg-sheet shadow-lift"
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

const RING = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="34" fill="none" stroke="#a62c37" stroke-width="20"/></svg>`;

export function SvgDemo() {
  return <OrigamiSvg svg={RING} label="Ring" />;
}
