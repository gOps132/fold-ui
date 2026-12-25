"use client";

import * as React from "react";
import Link from "next/link";
import { finish, foldSwap, snapshot, type Fold } from "@/registry/fold-ui/lib/fold-ui/fold-swap";
import { Pleats } from "./pleats";
import AccordionDemo from "./demos/accordion";
import ButtonDemo from "./demos/button";
import CalendarDemo from "./demos/calendar";
import CardDemo from "./demos/card";
import CheckboxDemo from "./demos/checkbox";
import DialogDemo from "./demos/dialog";
import DrawerDemo from "./demos/drawer";
import FieldDemo from "./demos/field";
import FigureDemo from "./demos/figure";
import MenuDemo from "./demos/menu";
import NumberDemo from "./demos/number";
import ProgressDemo from "./demos/progress";
import SelectDemo from "./demos/select";
import SwitchDemo from "./demos/switch";
import TabsDemo from "./demos/tabs";
import TextDemo from "./demos/text";
import ToastDemo from "./demos/toast";
import TooltipDemo from "./demos/tooltip";


const FOLD = { text: "fold", ground: "#a5c8d1", paper: "#a62c37", back: "#fbfbf9" };
const NAMES = [
  { text: "ui", ground: "#a62c37", paper: "#fbfbf9", back: "#a5c8d1" },
  { text: "tabs", ground: "#24406a", paper: "#fbfbf9", back: "#e0a53a" },
  { text: "menu", ground: "#d99a2b", paper: "#16202a", back: "#fbfbf9" },
  { text: "card", ground: "#3f6650", paper: "#fbfbf9", back: "#e3a79b" },
];

type Side = "front" | "back";
type Entry = { id: string; name: string; line: string; fold: Fold; show: (side: Side, settled: boolean) => React.ReactNode };

const ENTRIES: Entry[] = [
  {
    id: "fold-button", name: "Button", line: "The corner follows your hand. Press, and the sheet turns over.", fold: { kind: "turn", axis: "x", dir: 1 },
    show: () => <ButtonDemo />,
  },
  {
    id: "fold-card", name: "Card", line: "Two sides of one sheet. It leans toward you; drag to turn it over.", fold: { kind: "turn", axis: "y", dir: -1 },
    show: () => <CardDemo />,
  },
  {
    id: "fold-dialog", name: "Dialog", line: "A letter in thirds. It opens from the button and folds back into it.", fold: { kind: "envelope" },
    show: () => <DialogDemo />,
  },
  { id: "fold-drawer", name: "Drawer", line: "Four pleats. Press the row, or pull the edge down.", fold: { kind: "crease", angle: 180 }, show: () => <DrawerDemo /> },
  { id: "fold-menu", name: "Menu", line: "A folded strip that drops open one panel at a time.", fold: { kind: "slats", axis: "x", count: 4, order: "first", zigzag: true }, show: () => <MenuDemo /> },
  {
    id: "fold-tabs", name: "Tabs", line: "Each tab turns the page. Move across the paper to bend it.", fold: { kind: "book", from: "right" },
    show: () => <TabsDemo />,
  },
  {
    id: "fold-accordion", name: "Accordion", line: "Each answer is pleated under its question.", fold: { kind: "slats", axis: "y", count: 6, order: "center", zigzag: true },
    show: () => <AccordionDemo />,
  },
  { id: "fold-field", name: "Field", line: "The end flap folds over as the address comes right.", fold: { kind: "gate", axis: "x" }, show: () => <FieldDemo /> },
  { id: "origami-text", name: "Text", line: "Any word, each letter folded from strips of paper. Try yours.", fold: { kind: "gate", axis: "y" }, show: (side, settled) => <div className="w-full" style={side === "back" ? ({ "--fold-back": "#fbfbf9" } as React.CSSProperties) : undefined}><TextDemo ready={settled} /></div> },
  { id: "origami-figure", name: "Figure", line: "Any drawing, folded from one uncut sheet.", fold: { kind: "tiles", cols: 4, rows: 3 }, show: (side, settled) => <FigureDemo ready={settled} back={side === "back" ? "#fbfbf9" : "#a5c8d1"} /> },
  { id: "fold-tooltip", name: "Tooltip", line: "A paper tag stands up on the word it explains.", fold: { kind: "crease", angle: -40 }, show: () => <TooltipDemo /> },
  { id: "fold-select", name: "Select", line: "The list opens above and below what you already chose.", fold: { kind: "slats", axis: "x", count: 5, order: "center" }, show: () => <SelectDemo /> },
  { id: "fold-checkbox", name: "Checkbox", line: "Four corners fold to the middle, and the red side shows.", fold: { kind: "crease", angle: 140 }, show: () => <CheckboxDemo /> },
  { id: "fold-switch", name: "Switch", line: "One flap, two sides. Press it, or drag it across.", fold: { kind: "book", from: "left" }, show: () => <SwitchDemo /> },
  { id: "fold-number", name: "Number", line: "Reach for plus and the next number shows under the flap.", fold: { kind: "book", from: "top" }, show: () => <NumberDemo /> },
  { id: "fold-calendar", name: "Calendar", line: "The corner lifts to show next month. Press to turn the page.", fold: { kind: "book", from: "bottom" }, show: () => <CalendarDemo /> },
  { id: "fold-toast", name: "Toast", line: "The sheet folds away in quarters. Undo opens it again.", fold: { kind: "crease", angle: -90 }, show: () => <ToastDemo /> },
  { id: "fold-progress", name: "Progress", line: "A pleated strip that opens as the work gets done.", fold: { kind: "slats", axis: "y", count: 9, order: "first" }, show: () => <ProgressDemo /> },
];

const GROUPS: [string, string, string[]][] = [
  ["Actions", "#e6c88f", ["Button", "Menu", "Tooltip"]],
  ["Forms", "#a5c8d1", ["Field", "Select", "Checkbox", "Switch", "Number", "Calendar"]],
  ["Surfaces", "#b9c9a8", ["Card", "Dialog", "Drawer", "Toast"]],
  ["Content", "#e3bfb2", ["Tabs", "Accordion", "Progress"]],
  ["Origami", "#a5c8d1", ["Text", "Figure"]],
];
const ORDER = GROUPS.flatMap(([, tint, names]) => names.map((name) => ({ ...ENTRIES.find((e) => e.name === name)!, tint })));

/** `#calendar` is the link the page writes; a component's registry name works too. */
const hashOf = (entry: Entry) => entry.name.toLowerCase();
const indexOf = (hash: string) => ORDER.findIndex((e) => hash === `#${hashOf(e)}` || hash === `#${e.id}`);

const install = (id: string) => `npx shadcn@latest add https://fold-ui.cedrake.dev/r/${id}.json`;

function Command({ id }: { id: string }) {
  const [done, setDone] = React.useState("");
  const text = install(id);
  return (
    <button
      type="button" className="d-cmd" aria-label={`Copy install command: ${text}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(id); } catch { setDone(""); }
      }}
    >
      <code>{text}</code>
      <span aria-live="polite">{done === id ? "Copied" : "Copy"}</span>
    </button>
  );
}

export function Showcase({ children }: { children?: React.ReactNode }) {
  const [picked, setPicked] = React.useState(0);
  const [side, setSide] = React.useState<Side>("front");
  const [settled, setSettled] = React.useState(true);
  const scene = React.useRef<HTMLDivElement>(null);
  const face = React.useRef<HTMLDivElement>(null);
  const before = React.useRef<HTMLElement | null>(null);
  const tabs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const entry = ORDER[picked];

  const current = React.useRef(0);

  /** Bring a component to the stage, folding the old one away when `animate`. */
  function pick(next: number, animate = true) {
    if (next === current.current) return;
    current.current = next;
    if (animate && scene.current && face.current) {
      finish(scene.current);
      before.current = snapshot(face.current);
    }
    setPicked(next);
    setSettled(!animate);
    setSide((was) => (was === "front" ? "back" : "front"));
    const tab = tabs.current[next];
    const list = tab?.closest<HTMLElement>(".d-list");
    if (tab && list) list.scrollTo({ left: tab.offsetLeft - list.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: animate ? "smooth" : "auto" });
  }

  React.useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (old && scene.current && face.current) foldSwap(scene.current, face.current, old, ORDER[picked].fold, 760, () => setSettled(true));
  }, [picked]);

  // Back, forward and hand-edited hashes. Other hashes, such as #install, change nothing.
  const follow = React.useEffectEvent(() => {
    const next = window.location.hash ? indexOf(window.location.hash) : 0;
    if (next >= 0) pick(next);
  });
  const land = React.useEffectEvent(() => {
    const next = indexOf(window.location.hash);
    if (next < 0) return;
    pick(next, false);
    document.getElementById("components")?.scrollIntoView();
  });
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => land());
    const onChange = () => follow();
    window.addEventListener("popstate", onChange);
    window.addEventListener("hashchange", onChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    const last = ORDER.length - 1;
    const next = { ArrowDown: picked + 1, ArrowRight: picked + 1, ArrowUp: picked - 1, ArrowLeft: picked - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const to = next < 0 ? last : next > last ? 0 : next;
    window.history.replaceState(null, "", `#${hashOf(ORDER[to])}`);
    pick(to);
    tabs.current[to]?.focus({ preventScroll: true });
  }

  return (
    <div className="d d-landing">
      <header className="d-head-bar"><div className="d-head d-wrap">
        <a href="#top" className="d-brand d-m"><i data-dock aria-hidden /><span>fold-ui</span></a>
        <nav aria-label="Main">
          <a className="d-link" href="#components">Components</a>
          <Link className="d-link" data-wide href="/playground" prefetch={false}>Playground</Link>
          <a className="d-link" href="#install">Install</a>
          <a className="d-link" href="https://github.com/gOps132/fold-ui">GitHub</a>
        </nav>
      </div></header>
      <main id="top">
        <section className="d-hero">
          <Pleats left={FOLD} rights={NAMES} />
          <div className="d-label">
            <h1 className="d-h1 d-m">Interface components that fold like paper.</h1>
            <p className="d-lead">For React and shadcn/ui. Each one is a sheet with two sides, and every movement is a fold.</p>
          </div>
        </section>
        <section id="components" aria-label="Components" className="d-show d-wrap">
          <div role="tablist" aria-label="Components" aria-orientation="vertical" className="d-list" onKeyDown={onKeyDown}>
            {GROUPS.map(([group, , names]) => (
              <div key={group} role="presentation" className="d-group">
                <span aria-hidden>{group}</span>
                {names.map((name) => {
                  const i = ORDER.findIndex((e) => e.name === name);
                  return (
                    <button
                      key={name} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`t-${ORDER[i].id}`}
                      aria-selected={i === picked} aria-controls="stage" tabIndex={i === picked ? 0 : -1}
                      className="d-item d-m" onClick={() => {
                        if (i !== picked) window.history.pushState(null, "", `#${hashOf(ORDER[i])}`);
                        pick(i);
                      }}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="d-stage" role="tabpanel" id="stage" aria-labelledby={`t-${entry.id}`}>
            <div ref={scene} className="d-scene">
              <div ref={face} className="d-face" data-fold-boundary="" data-side={side} style={{ "--tint": entry.tint } as React.CSSProperties}>
                <React.Fragment key={entry.id}>{entry.show(side, settled)}</React.Fragment>
              </div>
            </div>
            <div className="d-note">
              <p className="d-lead">{entry.line}</p>
              <Command id={entry.id} />
            </div>
          </div>
        </section>
        {children}
      </main>
      <footer className="d-end d-wrap">
        <span className="d-m">fold-ui</span>
        <a className="d-link" href="https://github.com/gOps132/fold-ui">github.com/gOps132/fold-ui</a>
      </footer>
    </div>
  );
}
