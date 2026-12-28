"use client";

import * as React from "react";
import { SiteHeader } from "@/components/site-header";
import { finish, foldSwap, snapshot } from "@/registry/fold-ui/lib/fold-ui/fold-swap";
import {
  SHOWCASE_GROUPS,
  findIndexByHash,
  flattenGroups,
  getLoadedDemo,
  hashOf,
  loadDemo,
  type DemoComponent,
  type ShowcaseGroup,
  type Side,
} from "./entries/index";
import { Pleats } from "./pleats";
import { ShowcaseIndex } from "./showcase-index";

const FOLD = { text: "fold", ground: "#a5c8d1", paper: "#a62c37", back: "#fbfbf9" };
const NAMES = [
  { text: "ui", ground: "#a62c37", paper: "#fbfbf9", back: "#a5c8d1" },
  { text: "tabs", ground: "#24406a", paper: "#fbfbf9", back: "#e0a53a" },
  { text: "menu", ground: "#d99a2b", paper: "#16202a", back: "#fbfbf9" },
  { text: "card", ground: "#3f6650", paper: "#fbfbf9", back: "#e3a79b" },
];

const install = (id: string) => `npx shadcn@latest add https://fold-ui.cedrake.dev/r/${id}.json`;

function Command({ id }: { id: string }) {
  const [done, setDone] = React.useState("");
  const text = install(id);
  return (
    <button
      type="button"
      className="d-cmd"
      aria-label={`Copy install command: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(id);
        } catch {
          setDone("");
        }
      }}
    >
      <code>{text}</code>
      <span aria-live="polite">{done === id ? "Copied" : "Copy"}</span>
    </button>
  );
}

export type ShowcaseSectionProps = {
  groups?: readonly ShowcaseGroup[];
  showCommand?: boolean;
};

/**
 * The interactive component showcase section: grouped searchable index on the left
 * (or folded bar on mobile) and the paper-folding stage on the right.
 * Each demo module loads only when picked or preloaded on pointer/focus intent.
 */
export function ShowcaseSection({
  groups = SHOWCASE_GROUPS,
  showCommand = true,
}: ShowcaseSectionProps) {
  const entries = React.useMemo(() => flattenGroups(groups), [groups]);

  const [selected, setSelected] = React.useState(0);
  const [shown, setShown] = React.useState(0);
  const [shownDemo, setShownDemo] = React.useState<DemoComponent | null>(() =>
    entries[0] ? getLoadedDemo(entries[0]) : null,
  );
  const [side, setSide] = React.useState<Side>("front");
  const [settled, setSettled] = React.useState(true);
  const [loading, setLoading] = React.useState(false);

  const scene = React.useRef<HTMLDivElement>(null);
  const face = React.useRef<HTMLDivElement>(null);
  const before = React.useRef<HTMLElement | null>(null);
  const selectedRef = React.useRef(0);
  const shownRef = React.useRef(0);
  const loadingRef = React.useRef(false);
  const requestRef = React.useRef(0);

  const shownEntry = entries[shown] ?? entries[0];
  const selectedEntry = entries[selected] ?? entries[0];

  const commitShown = React.useCallback(
    (next: number, Comp: DemoComponent, animate: boolean) => {
      if (animate && scene.current && face.current) {
        finish(scene.current);
        before.current = snapshot(face.current);
      }
      shownRef.current = next;
      loadingRef.current = false;
      setShown(next);
      setShownDemo(() => Comp);
      setLoading(false);
      setSettled(!animate);
      setSide((was) => (was === "front" ? "back" : "front"));
    },
    [],
  );

  // If the default first entry had no synchronous initial component, load it on mount.
  React.useEffect(() => {
    const first = entries[0];
    if (!first || shownDemo) return;
    let active = true;
    void loadDemo(first).then((Comp) => {
      if (active && shownRef.current === 0) {
        setShownDemo(() => Comp);
      }
    });
    return () => {
      active = false;
    };
  }, [entries, shownDemo]);

  /** Bring a component to the stage, loading its demo on demand and folding the old one away. */
  const pick = React.useCallback(
    (next: number, animate = true) => {
      const target = entries[next];
      if (!target) return;
      if (next === selectedRef.current && next === shownRef.current && !loadingRef.current) return;

      const token = ++requestRef.current;
      selectedRef.current = next;
      setSelected(next);

      const cached = getLoadedDemo(target);
      if (cached) {
        if (next === shownRef.current) {
          loadingRef.current = false;
          setLoading(false);
          setSettled(true);
          return;
        }
        commitShown(next, cached, animate);
        return;
      }

      loadingRef.current = true;
      setLoading(true);
      setSettled(false);
      void loadDemo(target)
        .then((Comp) => {
          if (requestRef.current !== token) return;
          if (next === shownRef.current) {
            loadingRef.current = false;
            setLoading(false);
            setSettled(true);
            return;
          }
          commitShown(next, Comp, animate);
        })
        .catch(() => {
          if (requestRef.current !== token) return;
          loadingRef.current = false;
          setLoading(false);
          setSettled(true);
        });
    },
    [commitShown, entries],
  );

  React.useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    const entry = entries[shown];
    if (old && scene.current && face.current && entry) {
      foldSwap(scene.current, face.current, old, entry.fold, 760, () => setSettled(true));
    }
  }, [entries, shown]);

  // Back, forward and hand-edited hashes. Other hashes, such as #install, change nothing.
  const follow = React.useEffectEvent(() => {
    const next = window.location.hash ? findIndexByHash(entries, window.location.hash) : 0;
    if (next >= 0) pick(next);
  });
  const land = React.useEffectEvent(() => {
    const next = findIndexByHash(entries, window.location.hash);
    if (next < 0) return;
    pick(next, false);
    document.getElementById("components")?.scrollIntoView({ behavior: "instant", block: "start" });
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

  const handleIndexPick = React.useCallback(
    (index: number, options?: { replaceHistory?: boolean }) => {
      const target = entries[index];
      if (!target) return;
      const hash = `#${hashOf(target)}`;
      if (options?.replaceHistory) {
        window.history.replaceState(null, "", hash);
      } else if (index !== selectedRef.current) {
        window.history.pushState(null, "", hash);
      }
      pick(index);
    },
    [entries, pick],
  );

  const handlePreload = React.useCallback((entry: (typeof entries)[number]) => {
    void loadDemo(entry);
  }, []);

  if (!shownEntry || !selectedEntry) return null;

  const ActiveDemo = shownDemo;

  return (
    <section id="components" aria-labelledby="s-components" className="d-show d-wrap">
      <h2 id="s-components" className="s-h2 d-m d-show-head">Components</h2>
      <ShowcaseIndex
        groups={groups}
        entries={entries}
        selected={selected}
        onPick={handleIndexPick}
        onPreload={handlePreload}
      />
      <div
        className="d-stage"
        role="tabpanel"
        id="stage"
        tabIndex={-1}
        aria-labelledby={`t-${selectedEntry.id}`}
        aria-busy={loading || undefined}
      >
        <div ref={scene} className="d-scene">
          <div
            ref={face}
            className="d-face"
            data-fold-boundary=""
            data-show={shownEntry.id}
            data-side={side}
            style={{ "--tint": shownEntry.tint } as React.CSSProperties}
          >
            {ActiveDemo ? <ActiveDemo key={shownEntry.id} side={side} settled={settled} /> : null}
          </div>
        </div>
        <div className="d-note">
          <p className="d-lead">{shownEntry.line}</p>
          {showCommand ? <Command id={shownEntry.id} /> : null}
        </div>
      </div>
    </section>
  );
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

let activeLandingMounts = 0;

/** Marks <html data-landing> while a landing surface is active (and clears on unmount or Activity hide). */
export function useLandingDocument() {
  useIsomorphicLayoutEffect(() => {
    activeLandingMounts += 1;
    document.documentElement.setAttribute("data-landing", "");
    return () => {
      activeLandingMounts = Math.max(0, activeLandingMounts - 1);
      if (activeLandingMounts === 0) {
        document.documentElement.removeAttribute("data-landing");
      }
    };
  }, []);
}

export function Showcase({ children }: { children?: React.ReactNode }) {
  useLandingDocument();
  return (
    <div className="d d-landing">
      <SiteHeader page="home" />
      <main id="top">
        <section className="d-hero">
          <Pleats left={FOLD} rights={NAMES} />
          <div className="d-label">
            <h1 className="d-h1 d-m">Interface components that fold like paper.</h1>
            <p className="d-lead">
              For React and shadcn/ui. Each one is a sheet with two sides, and every movement is a fold.
            </p>
            <div className="d-actions">
              <a href="#components" className="fold-btn" data-variant="primary">
                Browse components
              </a>
              <a href="#install" className="fold-btn" data-variant="secondary">
                Install
              </a>
            </div>
            <p className="d-hint">Press the paper to turn it over.</p>
          </div>
        </section>
        <ShowcaseSection />
        {children}
      </main>
      <footer className="d-end d-wrap">
        <span className="d-m">fold-ui</span>
        <a className="d-link" href="https://github.com/gOps132/fold-ui">github.com/gOps132/fold-ui</a>
      </footer>
    </div>
  );
}
