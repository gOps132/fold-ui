"use client";

import * as React from "react";
import Link from "next/link";
import { FoldWord } from "@/components/fold-word";
import { Code, Command, CopyButton } from "@/components/landing/copy";
import type { FoldOrigamiElement } from "@/registry/fold-ui/lib/fold-ui/origami/element";
import { copyInto, parseMarkup } from "./markup";
import { clamp, pleat, PleatBox, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

let origamiElementReady: Promise<void> | null = null;
/** Lazily load and register `<fold-origami>` only when a below-the-fold origami section nears the viewport. */
function loadFoldOrigami(): Promise<void> {
  if (!origamiElementReady) {
    origamiElementReady = import("@/registry/fold-ui/lib/fold-ui/origami/element")
      .then((mod) => {
        mod.defineFoldOrigami();
      })
      .catch(() => {
        origamiElementReady = null;
      });
  }
  return origamiElementReady;
}

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "fold-origami": React.DetailedHTMLProps<React.HTMLAttributes<FoldOrigamiElement>, FoldOrigamiElement> & {
        label?: string; autoplay?: ""; scroll?: string; surface?: string; text?: string; font?: string; "font-weight"?: string;
      };
      "fold-step": { at: string; tilt?: string; turn?: string };
    }
  }
}

const SITE = "https://fold-ui.cedrake.dev";
const STAR_PATH = "M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z";

/** True once the element has come within `margin` of the screen. */
function useNear(margin: string) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [near, setNear] = React.useState(false);
  React.useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); seen.disconnect(); } }, { rootMargin: margin });
    seen.observe(ref.current!);
    return () => seen.disconnect();
  }, [margin]);
  return [ref, near] as const;
}

/** Pauses any animating `<fold-origami>` inside `ref` while scrolled off-screen or in a hidden tab. */
function usePauseOffscreen(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const paused = new WeakSet<FoldOrigamiElement>();
    let inView = true;
    const sync = () => {
      const els = root.querySelectorAll<FoldOrigamiElement>("fold-origami");
      if (!inView || document.hidden) {
        for (const el of els) {
          if (el.animating && typeof el.pause === "function") {
            paused.add(el);
            el.pause();
          }
        }
      } else {
        for (const el of els) {
          if (paused.has(el) && typeof el.play === "function") {
            paused.delete(el);
            el.play();
          }
        }
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    io.observe(root);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [ref]);
}

/* 1. The element, written live. */
const STAR = `  <svg viewBox="0 0 100 100">
    <path d="M50 5 61 38 96 38 68 59
      79 93 50 72 21 93 32 59 4 38
      39 38Z"/>
  </svg>`;
const SAMPLES = [
  { name: "Drawing", markup: `<fold-origami label="Star" autoplay>\n${STAR}\n</fold-origami>` },
  { name: "Word", markup: `<fold-origami text="fold"\n  font="Georgia, serif" font-weight="700"\n  autoplay>\n</fold-origami>` },
  { name: "Emoji", markup: `<fold-origami label="Fox" text="🦊"\n  tilt="35" turn="15"\n  orbit autoplay>\n</fold-origami>` },
  {
    name: "Colours per step",
    markup: `<fold-origami label="Star"\n  surface="table" autoplay>\n${STAR}
  <fold-step at="sheet" back="#f3e9d2"
    tilt="50" turn="-30"></fold-step>
  <fold-step at="strip" back="#c8553d"
    shading="1"></fold-step>
  <fold-step at="figure" paper="#2d3047"
    tilt="0" turn="0"></fold-step>
</fold-origami>`,
  },
  { name: "Star to ring", markup: `<fold-origami label="Star, then ring"\n  autoplay>\n${STAR}\n  <svg viewBox="0 0 100 100">\n    <circle cx="50" cy="50" r="34" fill="none"\n      stroke="#000" stroke-width="20"/>\n  </svg>\n</fold-origami>` },
  { name: "Typo warnings", markup: `<fold-origami label="Star"\n  surfaces="table" preset="crips"\n  autoplay>\n${STAR}\n</fold-origami>` },
];

export function Editor() {
  const [sample, setSample] = React.useState(0);
  const [markup, setMarkup] = React.useState(SAMPLES[0].markup);
  const [problems, setProblems] = React.useState<string[] | null>(null);
  const [revision, setRevision] = React.useState(0);
  const [box, near] = useNear("300px");
  usePauseOffscreen(box);
  const stage = React.useRef<HTMLDivElement>(null);
  const field = React.useId();

  React.useEffect(() => {
    if (!near) return;
    let active = true;
    const ready = loadFoldOrigami();
    // Folding takes a moment to work out, so wait for a pause in the typing.
    const timer = window.setTimeout(() => {
      void ready.then(() => {
        if (!active) return;
        const place = stage.current, next = parseMarkup(markup);
        if (!place) return;
        if (!next) { place.replaceChildren(); setProblems(["There is no <fold-origami> element in this markup."]); return; }
        const old = place.querySelector<FoldOrigamiElement>("fold-origami");
        const shown = old && place.dataset.sample === String(sample) ? old : document.createElement("fold-origami") as FoldOrigamiElement;
        place.dataset.sample = String(sample);
        copyInto(next, shown);
        shown.classList.add("h-full");
        if (shown !== old) place.replaceChildren(shown);
        setProblems(shown.problems);
        setRevision((n) => n + 1);
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [markup, sample, near]);

  const shown = () => stage.current?.querySelector<FoldOrigamiElement>("fold-origami");

  return (
    <section id="element" aria-labelledby="s-write" className="s-sec d-wrap">
      <div className="s-top">
        <h2 id="s-write" className="s-h2 d-m">Fold anything</h2>
        <p className="d-lead">One HTML element folds any drawing, word or emoji from a single uncut sheet. Change the markup and the paper follows.</p>
      </div>
      <ul aria-label="Examples" className="s-picks">
        {SAMPLES.map(({ name, markup: text }, i) => (
          <li key={name}><button type="button" aria-pressed={sample === i} className="d-item d-m" onClick={() => { setSample(i); setMarkup(text); }}>{name}</button></li>
        ))}
      </ul>
      <div ref={box} className="s-bench">
        <div className="s-paper">
          <div ref={stage} className="s-stage" />
          <button type="button" className="s-btn" onClick={() => shown()?.toggle()}>
            <FoldWord signal={revision} read={() => {
              const paper = shown();
              return paper ? { progress: paper.progress ?? 0, max: paper.maxProgress || 1, animating: paper.animating } : undefined;
            }} />
          </button>
        </div>
        <div className="s-source">
          <div className="s-bar"><label htmlFor={field}>HTML</label><CopyButton text={markup} /></div>
          <textarea id={field} value={markup} spellCheck={false} autoComplete="off" autoCapitalize="off" onChange={(e) => setMarkup(e.target.value)} />
          <div aria-live="polite" className="s-says" data-bad={!!problems?.length}>
            {problems?.length ? <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul> : problems && <p>No problems found.</p>}
          </div>
        </div>
      </div>
      <p className="s-links s-next"><Link href="/playground" prefetch={false}>Open the playground for every control</Link></p>
    </section>
  );
}

/* 2. One heart on a folding screen, restyled by CSS alone. */
const DRESSES: { name: string; css: string; style: Record<string, string> }[] = [
  { name: "Your theme", css: "Nothing to write", style: {} },
  { name: "Flat print", css: "--fold-shading: 0;\n--fold-lines: off;\n--fold-grain: 0;", style: { "--fold-shading": "0", "--fold-shadow": "0", "--fold-ambient": "1", "--fold-lines": "off", "--fold-thickness": "0", "--fold-grain": "0" } },
  { name: "Rough paper", css: "--fold-face: #f3e9d2;\n--fold-back: #c8553d;\n--fold-grain: 0.2;", style: { "--fold-face": "#f3e9d2", "--fold-back": "#c8553d", "--fold-grain": "0.2", "--fold-shading": "1", "--fold-line-width": "0.9" } },
];

export function StyleScreen() {
  const box = React.useRef<HTMLDivElement>(null);
  const panels = React.useRef<(HTMLElement | null)[]>([]);
  const [mountedHearts, setMountedHearts] = React.useState(0);
  usePauseOffscreen(box);

  // Stagger mounting the three heart canvases across animation frames so they don't pile up in one long task.
  React.useEffect(() => {
    if (mountedHearts <= 0 || mountedHearts >= DRESSES.length) return;
    const raf = requestAnimationFrame(() => setMountedHearts((n) => Math.min(DRESSES.length, n + 1)));
    return () => cancelAnimationFrame(raf);
  }, [mountedHearts]);

  // The screen opens as it is scrolled up to, and closes on the way back.
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const mq = matchMedia("(max-width: 51.99rem)");
    let tall = mq.matches;
    let sizes: number[] = [];
    let boxHeight = 0;
    let lastP = -1;
    let lastTall: boolean | null = null;
    let raf = 0;
    let listening = false;

    const measure = () => {
      const node = box.current;
      if (!node || panels.current.length === 0 || panels.current.some((n) => !n)) return false;
      tall = mq.matches;
      boxHeight = node.offsetHeight;
      sizes = panels.current.map((n) => (tall ? n!.offsetHeight : n!.offsetWidth));
      return true;
    };

    const draw = () => {
      raf = 0;
      const node = box.current;
      if (!node || panels.current.length === 0 || panels.current.some((n) => !n)) return;
      if (!sizes.length && !measure()) return;
      const r = node.getBoundingClientRect();
      const H = innerHeight;
      const height = boxHeight || r.height;
      const p = still() ? 1 : clamp((H * 0.98 - r.top) / Math.min(H * 0.62, height || 1));
      if (p !== lastP || tall !== lastTall) {
        lastP = p;
        lastTall = tall;
        const a = (1 - p) ** 1.4 * 80;
        pleat(panels.current, sizes, sizes.map(() => a), tall ? "y" : "x");
      }
      if (p === 1) setMountedHearts((n) => (n > 0 ? n : still() ? DRESSES.length : 1));
    };
    const ask = () => { raf ||= requestAnimationFrame(draw); };
    const onLayout = () => {
      if (!measure()) return;
      lastTall = null;
      ask();
    };
    const setScrollListening = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) addEventListener("scroll", ask, { passive: true });
      else removeEventListener("scroll", ask);
    };

    measure();
    draw();

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void loadFoldOrigami();
          setScrollListening(true);
          ask();
        } else {
          setScrollListening(false);
          // Snap endpoints (p=0 or p=1) once when leaving the active band.
          ask();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onLayout) : null;
    ro?.observe(el);
    mq.addEventListener?.("change", onLayout);
    addEventListener("resize", onLayout);
    return () => {
      cancelAnimationFrame(raf);
      setScrollListening(false);
      io.disconnect();
      ro?.disconnect();
      mq.removeEventListener?.("change", onLayout);
      removeEventListener("resize", onLayout);
    };
  }, []);

  return (
    <section aria-labelledby="s-css" className="s-sec d-wrap">
      <div className="s-top">
        <h2 id="s-css" className="s-h2 d-m">Style it from CSS</h2>
        <p className="d-lead">Every paper setting is a custom property. Your theme, a class or a media query can change it.</p>
      </div>
      <div ref={box} className="s-screen">
        {DRESSES.map(({ name, css, style }, i) => (
          <div key={name} ref={(el) => { panels.current[i] = el; }} className="s-panel k-panel" data-i={i}>
            <div className="s-heart">
              {i < mountedHearts && (
                <fold-origami label={`Heart, ${name.toLowerCase()}`} autoplay="" style={style as React.CSSProperties} className="block h-full">
                  <svg viewBox="0 0 24 24" className="h-full w-full" fill="var(--fold-face)"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13Z" /></svg>
                </fold-origami>
              )}
            </div>
            <h3 className="d-m">{name}</h3>
            <pre>{css}</pre>
          </div>
        ))}
      </div>
    </section>
  );
}

/* 3. The scrollbar folds the paper. */
const SCROLL = `<section class="track">
  <fold-origami scroll=".track" label="Star">
    <svg>…</svg>
  </fold-origami>
</section>`;


export function ScrollFold() {
  const [track, near] = useNear("600px");
  React.useEffect(() => {
    if (near) void loadFoldOrigami();
  }, [near]);
  return (
    <section aria-labelledby="s-scroll" className="s-scroll">
      <div ref={track} className="s-track" data-scroll-track="">
        <div className="s-hold d-wrap">
          <div className="s-words">
            <h2 id="s-scroll" className="s-h2 d-m">Fold it by scrolling</h2>
            <p className="d-lead">Add <code>scroll</code> and the page turns the fold, forwards and back.</p>
            <Code code={SCROLL} file="index.html" />
          </div>
          <div className="s-star">
            {near && (
              <fold-origami scroll="[data-scroll-track]" label="Star" surface="table" className="block h-full">
                <svg viewBox="0 0 100 100" className="h-full w-full" fill="var(--fold-face)"><path d={STAR_PATH} /></svg>
                <fold-step at="sheet" tilt="50" turn="-30" />
                <fold-step at="figure" tilt="0" turn="0" />
              </fold-origami>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* 4. Install. */
const SETUP = `import { defineFoldOrigami } from "@/lib/fold-ui/origami/element";

defineFoldOrigami();`;

export function Install({ settings }: { settings: { css: string; step: string; values: string }[] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <section id="install" aria-labelledby="s-install" className="s-sec d-wrap">
      <div className="s-top">
        <h2 id="s-install" className="s-h2 d-m">Install</h2>
        <p className="d-lead">The source is copied into your project, so you can change any of it.</p>
      </div>
      <div className="s-two">
        <div className="s-words">
          <h3 className="d-m">The components</h3>
          <p className="d-lead">For React with shadcn/ui.</p>
          <Command command={`npx shadcn@latest add ${SITE}/r/fold-ui.json`} />
        </div>
        <div className="s-words">
          <h3 className="d-m">The HTML element</h3>
          <p className="d-lead">Plain HTML. It needs a bundler, but not React.</p>
          <Command command={`npx shadcn@latest add ${SITE}/r/origami-sdk.json`} />
          <Code code={SETUP} file="main.ts" />
        </div>
      </div>
      <div className="s-more">
        <h3><button type="button" id="s-all" aria-expanded={open} aria-controls="s-rows" className="k-ask d-m" onClick={() => setOpen(!open)}><span>All {settings.length} paper settings</span><i aria-hidden className="k-arrow" data-open={open} /></button></h3>
        <PleatBox open={open} id="s-rows" role="table" aria-labelledby="s-all" className="s-rows">
          {[
            <div key="head" role="row" className="s-row s-row-head"><span role="columnheader">In CSS</span><span role="columnheader">In a step</span><span role="columnheader">Values</span></div>,
            ...settings.map((s) => <div key={s.css} role="row" className="s-row"><code role="cell">{s.css}</code><code role="cell">{s.step}</code><span role="cell">{s.values}</span></div>),
          ]}
        </PleatBox>
      </div>
    </section>
  );
}

/* The two ways in are a choice, and the word between them is folded from one sheet as it comes into view. */
export function Or() {
  const [box, seen] = useNear("0px 0px -22% 0px");
  usePauseOffscreen(box);
  const [font, setFont] = React.useState("");
  React.useEffect(() => {
    if (!seen) return;
    void loadFoldOrigami();
    const frame = requestAnimationFrame(() => setFont(getComputedStyle(box.current!).fontFamily));
    return () => cancelAnimationFrame(frame);
  }, [seen, box]);
  return (
    <div className="s-or d-wrap">
      <div ref={box} className="s-or-word d-m">
        {font ? <fold-origami text="or" font={font} font-weight="600" label="or" autoplay="" className="block h-full" /> : <span className="sr-only">or</span>}
      </div>
    </div>
  );
}

/* 5. The brief for an agent is a letter, so it arrives folded in thirds. */
const PROMPT = `Read ${SITE}/llms.txt, then add a folded paper <describe the shape> to this page. Style it <describe the look>. Check it with element.problems before you finish.`;

// Eight pleats twisted flat around a small octagon, the way a tato pouch closes. Light comes from the top left.
const SEAL = (() => {
  const at = (r: number, deg: number) => `${(r * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-r * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
  const reds = ["#b5353f", "#a62c37", "#962731", "#84202a", "#7a1d26", "#84202a", "#9c2933", "#bd3d47"];
  const pleats = reds.map((fill, i) => [`M${at(50, i * 45 - 22.5)}L${at(50, i * 45 + 22.5)}L${at(19, i * 45 + 80)}L${at(19, i * 45 + 35)}Z`, fill]);
  return [...pleats, [`M${reds.map((_, i) => at(19.4, i * 45 + 35)).join("L")}Z`, "#c4525b"]];
})();

/** A sheet folded in three and held by a paper seal. It opens in the middle of the screen; copying folds it, seals it and puts it back. */
export function AgentLetter() {
  // `wanted` is what the reader asked for. The seal, the fold and the flight each follow it in turn.
  const [wanted, setWanted] = React.useState(false);
  const [away, setAway] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [sealed, setSealed] = React.useState(true);
  const [home, setHome] = React.useState(true);
  const [said, setSaid] = React.useState<"" | "copied" | "failed">("");
  const slot = React.useRef<HTMLDivElement>(null), dialog = React.useRef<HTMLDialogElement>(null), stage = React.useRef<HTMLDivElement>(null), dim = React.useRef<HTMLDivElement>(null);
  const top = React.useRef<HTMLDivElement>(null), mid = React.useRef<HTMLDivElement>(null), low = React.useRef<HTMLDivElement>(null);
  const left = React.useRef<HTMLDivElement>(null), right = React.useRef<HTMLDivElement>(null), cast = React.useRef<HTMLDivElement>(null);
  const copyRef = React.useRef<HTMLButtonElement>(null), sealRef = React.useRef<HTMLButtonElement>(null);
  const ease = (t: number) => t * t * (3 - 2 * t);

  // The same sheet flies between its place in the page and the middle of the screen, so it is never drawn twice.
  const flight = useSpring(away ? 1 : 0, (p) => {
    const d = dialog.current!, el = stage.current!;
    if (!d.open) return;
    if (!away && p < 0.003) {
      el.style.transform = "";
      d.close();
      setHome(true);
      return;
    }
    const s = slot.current!.getBoundingClientRect(), rest = 1 - p;
    const x = s.left + s.width / 2 - d.clientWidth / 2, y = s.top + s.height / 2 - d.clientHeight / 2;
    // The three parts are not the same height, so the open sheet is centred by its own middle.
    const even = (top.current!.offsetHeight - low.current!.offsetHeight) / 2;
    el.style.transform = `translate(${(x * rest).toFixed(2)}px, ${(y * rest + even * p).toFixed(2)}px) scale(${(1 + Math.sin(clamp(p) * Math.PI) * 0.04).toFixed(4)})`;
    dim.current!.style.opacity = (clamp(p) * 0.42).toFixed(3);
  }, { k: 90, c: 19 });

  // The bottom flap may only move once the top one is past upright, or the two sheets would cross.
  const paper = useSpring(open ? 1 : 0, (p) => {
    const up = 1 - ease(clamp(p / 0.6)), down = 1 - ease(clamp((p - 0.35) / 0.65));
    const fold = (el: HTMLElement | null, by: number, sign: number, lift: number) => {
      el?.style.setProperty("transform", `translateZ(${(by * lift).toFixed(2)}px) rotateX(${(sign * by * 180).toFixed(2)}deg)`);
      el?.style.setProperty("--dim", (Math.sin(by * Math.PI) * 0.17).toFixed(3));
    };
    // The corners turn in before the top comes over, and turn out again only once it is flat.
    const tuck = 1 - ease(clamp((p - 0.58) / 0.42));
    for (const [el, y] of [[left.current, -1], [right.current, 1]] as const) {
      el?.style.setProperty("transform", `translateZ(${(tuck * 0.5).toFixed(2)}px) rotate3d(1, ${y}, 0, ${(-180 * tuck).toFixed(2)}deg)`);
      el?.style.setProperty("--dim", (Math.sin(tuck * Math.PI) * 0.17).toFixed(3));
    }
    cast.current?.style.setProperty("opacity", clamp((up - 0.8) / 0.2).toFixed(3));
    fold(low.current, down, 1, 1);
    fold(top.current, up, -1, 2);
    mid.current?.style.setProperty("--dim", (Math.max(up, down) * 0.12).toFixed(3));
    if (!wanted && p < 0.008) setSealed(true);
  }, { k: 40, c: 12.6 });

  function read() {
    if (!dialog.current!.open) dialog.current!.showModal();
    setSaid("");
    setHome(false);
    setWanted(true);
    setAway(true);
    setSealed(false);
  }
  const shut = () => { setWanted(false); setOpen(false); };

  // Chrome closes the dialog itself on a second Escape, whatever onCancel says, so every close puts the letter home.
  function closed() {
    // The event is queued: the letter may already have been opened again.
    if (dialog.current!.open) return;
    setWanted(false);
    setOpen(false);
    setAway(false);
    setSealed(true);
    setHome(true);
    paper.set(0);
    flight.set(0);
    stage.current!.style.transform = "";
    dim.current!.style.opacity = "0";
    // The seal is still inert until the next render, and focus has to land on it now.
    sealRef.current!.inert = false;
    sealRef.current!.focus({ preventScroll: true });
  }

  // Out of the page, seal off, then unfold. On the way back: fold, seal, then home.
  React.useEffect(() => {
    if (wanted) {
      const t = setTimeout(() => setOpen(true), still() ? 0 : 260);
      return () => clearTimeout(t);
    }
    if (!sealed) {
      if (paper.get() >= 0.008) return;
      const frame = requestAnimationFrame(() => setSealed(true));
      return () => cancelAnimationFrame(frame);
    }
    const t = setTimeout(() => setAway(false), still() ? 0 : 420);
    return () => clearTimeout(t);
  }, [wanted, sealed, paper]);

  // Keyboard focus follows the one control that still works.
  React.useLayoutEffect(() => {
    if (home) return;
    (sealed ? sealRef : copyRef).current?.focus({ preventScroll: true });
  }, [sealed, home]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(PROMPT);
      setSaid("copied");
      shut();
    } catch {
      setSaid("failed");
    }
  }

  return (
    <section aria-labelledby="s-agent" className="s-sec s-split d-wrap">
      <div className="s-words">
        <h2 id="s-agent" className="s-h2 d-m">Hand it to an agent</h2>
        <p className="d-lead">The guide turns wishes like “calmer” or “on a table” into settings. The checker says in plain words what is wrong.</p>
        <p className="s-links"><a href="/llms.txt">Styling guide</a><a href="/origami.schema.json">JSON Schema</a></p>
      </div>
      <div ref={slot} className="s-letter" data-sealed={sealed || undefined}>
        {/* In the page this is only the sealed letter. It becomes a dialog while it is being read. */}
        <dialog ref={dialog} role={home ? "group" : undefined} aria-labelledby="s-letter-to" className="l-dialog" onCancel={(e) => { e.preventDefault(); shut(); }} onClose={closed} onClick={(e) => { if (e.target === e.currentTarget || e.target === dim.current) shut(); }}>
          <div ref={dim} className="l-dim" />
          <div ref={stage} className="l-stage">
            <div className="l-sheet">
              <div ref={mid} className="l-part l-mid" inert={sealed}><div className="l-face"><p>{PROMPT}</p></div></div>
              <div ref={low} className="l-part l-low" inert={sealed}>
                <div className="l-face">
                  <div className="l-acts">
                    <button ref={copyRef} type="button" className="s-copy" onClick={copy}>{said === "copied" ? "Copied" : "Copy the letter"}</button>
                    <button type="button" className="l-shut" onClick={shut}>Close</button>
                  </div>
                  <span role="status">{said === "failed" && "Your browser blocked the copy. Select the text above instead."}</span>
                </div>
                <div className="l-face l-back" />
              </div>
              <div ref={cast} className="l-cast" aria-hidden />
              <div ref={top} className="l-part l-top" inert={sealed}>
                <div className="l-face"><h3 id="s-letter-to" className="d-m">To your agent,</h3></div>
                <div className="l-face l-back" aria-hidden><span className="d-m">For your agent</span></div>
                <div ref={left} className="l-corner" aria-hidden><i /><i /></div>
                <div ref={right} className="l-corner l-right" aria-hidden><i /><i /></div>
              </div>
              <button ref={sealRef} type="button" className="l-seal" aria-label="Open the letter" inert={!sealed} onClick={read}>
                <svg viewBox="-50 -50 100 100" aria-hidden>
                  {SEAL.map(([d, fill]) => <path key={d} d={d} fill={fill} />)}
                </svg>
              </button>
            </div>
          </div>
        </dialog>
        <p className="l-said" role="status">{home && (said === "copied" ? <><b className="d-m">Copied. Paste it to your agent.</b> Press the letter to read it again.</> : "Press the letter to open it.")}</p>
      </div>
    </section>
  );
}
