"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Code } from "@/components/landing/copy";
import Accordion from "./demos/accordion";
import Button from "./demos/button";
import Calendar from "./demos/calendar";
import Card from "./demos/card";
import Checkbox from "./demos/checkbox";
import Dialog from "./demos/dialog";
import Drawer from "./demos/drawer";
import Field from "./demos/field";
import Menu from "./demos/menu";
import NumberDemo from "./demos/number";
import Progress from "./demos/progress";
import Select from "./demos/select";
import Switch from "./demos/switch";
import Tabs from "./demos/tabs";
import Toast from "./demos/toast";
import Tooltip from "./demos/tooltip";
import { ENTRIES, GROUPS } from "./entries";
import { finish, foldSwap, snapshot } from "./folds";

const DEMOS: Record<string, React.ComponentType> = {
  button: Button,
  menu: Menu,
  tooltip: Tooltip,
  field: Field,
  select: Select,
  checkbox: Checkbox,
  switch: Switch,
  number: NumberDemo,
  calendar: Calendar,
  card: Card,
  dialog: Dialog,
  drawer: Drawer,
  toast: Toast,
  tabs: Tabs,
  accordion: Accordion,
  progress: Progress,
  text: dynamic(() => import("./demos/text"), { ssr: false }),
  figure: dynamic(() => import("./demos/figure"), { ssr: false }),
};
/** Folding these takes work, so they wait until the sheet has stopped moving. */
const WAITS = new Set(["text", "figure"]);

export type Usage = Record<string, { code: string; install: string }>;

function InstallCommand({ id, command }: { id: string; command: string }) {
  const [copied, setCopied] = React.useState("");
  return (
    <button
      type="button"
      className="sdk-cmd"
      aria-label={`Copy install command: ${command}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(command);
          setCopied(id);
        } catch {
          setCopied("");
        }
      }}
    >
      <code>{command}</code>
      <span aria-live="polite">{copied === id ? "Copied" : "Copy"}</span>
    </button>
  );
}

const indexOf = (hash: string) => ENTRIES.findIndex((entry) => `#${entry.id}` === hash);

export function Showcase({ usage }: { usage: Usage }) {
  const [{ picked, side, settled }, setStage] = React.useState({ picked: 0, side: "front", settled: true });
  const current = React.useRef(0);
  const scene = React.useRef<HTMLDivElement>(null);
  const face = React.useRef<HTMLDivElement>(null);
  const before = React.useRef<HTMLElement | null>(null);
  const tabs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const entry = ENTRIES[picked];
  const Demo = DEMOS[entry.id];

  /** Bring a component to the stage, folding the old one away when `animate`. */
  function show(next: number, animate = true) {
    if (next === current.current) return;
    current.current = next;
    if (animate && scene.current && face.current) {
      finish(scene.current);
      before.current = snapshot(face.current);
    }
    setStage((stage) => ({
      picked: next,
      side: stage.side === "front" ? "back" : "front",
      settled: !animate,
    }));
    const tab = tabs.current[next];
    const list = tab?.closest<HTMLElement>(".sdk-list");
    if (tab && list) {
      const left = tab.offsetLeft - list.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
      list.scrollTo({ left, behavior: animate ? "smooth" : "auto" });
    }
  }

  React.useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || !scene.current || !face.current) return;
    foldSwap(scene.current, face.current, old, ENTRIES[picked].fold, () =>
      setStage((stage) => ({ ...stage, settled: true })),
    );
  }, [picked]);

  // Back, forward and hand-edited hashes. Unknown hashes such as #components change nothing.
  const follow = React.useEffectEvent(() => {
    const next = window.location.hash ? indexOf(window.location.hash) : 0;
    if (next >= 0) show(next);
  });
  const land = React.useEffectEvent(() => {
    const next = indexOf(window.location.hash);
    if (next < 0) return;
    show(next, false);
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
    const last = ENTRIES.length - 1;
    const step: Record<string, number> = {
      ArrowDown: picked + 1,
      ArrowRight: picked + 1,
      ArrowUp: picked - 1,
      ArrowLeft: picked - 1,
      Home: 0,
      End: last,
    };
    const next = step[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const to = next < 0 ? last : next > last ? 0 : next;
    window.history.replaceState(null, "", `#${ENTRIES[to].id}`);
    show(to);
    tabs.current[to]?.focus({ preventScroll: true });
  }

  return (
    <section id="components" aria-label="Components" className="sdk-show sdk-wrap">
      <div role="tablist" aria-label="Components" aria-orientation="vertical" className="sdk-list" onKeyDown={onKeyDown}>
        {GROUPS.map((group) => (
          <div key={group.name} role="presentation" className="sdk-group">
            <span aria-hidden="true">{group.name}</span>
            {group.entries.map(({ id, name }) => {
              const i = indexOf(`#${id}`);
              return (
                <button
                  key={id}
                  ref={(node) => {
                    tabs.current[i] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`t-${id}`}
                  aria-selected={i === picked}
                  aria-controls="stage"
                  tabIndex={i === picked ? 0 : -1}
                  className="sdk-item sdk-display"
                  onClick={() => {
                    if (i !== picked) window.history.pushState(null, "", `#${id}`);
                    show(i);
                  }}
                >
                  {name}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="sdk-column">
        <div id="stage" role="tabpanel" aria-labelledby={`t-${entry.id}`}>
          <div ref={scene} className="sdk-scene">
            <div ref={face} className="sdk-face" data-side={side} data-tint={entry.tint} data-component={entry.id}>
              <React.Fragment key={entry.id}>{(settled || !WAITS.has(entry.id)) && <Demo />}</React.Fragment>
            </div>
          </div>
        </div>
        <div className="sdk-note">
          <p className="sdk-lead">{entry.line}</p>
          <InstallCommand id={entry.id} command={usage[entry.id].install} />
        </div>
        <p className="sdk-avoid">{entry.avoid}</p>
        <details className="sdk-details">
          <summary>Usage</summary>
          <Code code={usage[entry.id].code} file={`${entry.id}-demo.tsx`} />
        </details>
        <details className="sdk-details">
          <summary>Props</summary>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${entry.name} props`}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Prop</th>
                  <th scope="col">Type</th>
                  <th scope="col">What it does</th>
                </tr>
              </thead>
              <tbody>
                {entry.props.map(([name, type, about]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>{type}</td>
                    <td>{about}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
