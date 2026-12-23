"use client";

import * as React from "react";
import Link from "next/link";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import {
  OrigamiEngine,
  descriptor,
  type MorphMode,
  type Scene,
} from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import {
  OrigamiChainEngine,
  chainRenderer,
  type CompiledChain,
} from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import { bindOrbit, lookAround, orbitProps } from "@/registry/fold-ui/lib/fold-ui/origami/orbit";
import { stepView, type FoldStep, type Moment } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { MAX_TILT, OVERHEAD, addView, type View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import {
  AREA_NORMALIZATION_RULE,
  listStandardShapes,
  standardTarget,
  svgTarget,
  textTarget,
  type OrigamiTarget,
  type StandardShapeId,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import {
  DEFAULT_FIDELITY,
  type SvgOptions,
} from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import { decompose } from "@/registry/fold-ui/lib/fold-ui/origami/decompose";
import { DEFAULT_THEME, THEMES, bookColours } from "@/lib/themes";
import { configJSON, reactSnippet } from "@/lib/playground-export";
import { useFonts } from "@/registry/fold-ui/lib/fold-ui/origami/use-fonts";
import type { FontSpec } from "@/registry/fold-ui/lib/fold-ui/origami/glyph";
import { EmojiRow, FontPicker } from "./fonts";
import { DEFAULT, PRESETS } from "./presets";
import { Save } from "./save";
import { useChain, type ChainWork } from "./use-chain";

const MAX = 24;
const WORKING = "Working out the folds…";
const LABELS: Record<string, string> = {
  strip: "Strip",
  blob: "Blob",
  pile: "Pile",
  fan: "Fan",
  pinwheel: "Pinwheel",
  letter: "Per letter",
  word: "Per word",
  loose: "Loose",
  "along-strip": "Along the strip",
  "left-to-right": "Left to right",
  "center-out": "Center out",
  "random-seeded": "Random",
  fold: "Fold (conserve paper)",
  cut: "Cut (edge cuts)",
  square: "Square sheet",
  diamond: "Diamond sheet",
};

// Original shapes only: the fold-ui mark and plain geometry.
const SAMPLES = [
  { name: "Mark", svg: `<svg viewBox="0 0 20 20"><path d="M2 2h16v9l-7 7H2z"/></svg>` },
  {
    name: "Ring",
    svg: `<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22zm0 6a5 5 0 1 1 0 10a5 5 0 1 1 0-10z"/></svg>`,
  },
  {
    name: "Infinity",
    svg: `<svg viewBox="0 0 100 60" fill="none" stroke="#000" stroke-width="10"><path d="M50 30C40 16 32 10 24 10a20 20 0 0 0 0 40C32 50 40 44 50 30S68 10 76 10a20 20 0 0 1 0 40C68 50 60 44 50 30Z"/></svg>`,
  },
  {
    name: "Arrow",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><path d="M4 12h15M13 5l7 7-7 7"/></svg>`,
  },
  {
    name: "Apple",
    svg: `<svg viewBox="0 0 100 100"><path fill="#b83232" d="M50 28 C41 21 27 22 19 32 C10 43 11 63 20 77 C27 88 36 93 44 91 C47 90 48 89 50 89 C52 89 53 90 56 91 C64 93 74 88 81 76 C84 71 86 67 87 63 C78 60 73 53 73 45 C73 37 78 31 85 28 C78 21 63 20 50 28 Z"/><path fill="#3b7a42" d="M52 24 C52 14 59 7 70 6 C71 16 63 24 52 24 Z"/></svg>`,
  },
  {
    name: "Heart",
    svg: `<svg viewBox="0 0 100 100"><path fill="#b83232" d="M50 88 C22 68 8 52 8 34 C8 20 19 10 32 10 C40 10 46 14 50 21 C54 14 60 10 68 10 C81 10 92 20 92 34 C92 52 78 68 50 88 Z"/></svg>`,
  },
  {
    name: "Star",
    svg: `<svg viewBox="0 0 100 100"><path d="M50 8 L60.3 39.8 L93.7 39.8 L66.7 59.4 L77 91.2 L50 71.6 L23 91.2 L33.3 59.4 L6.3 39.8 L39.7 39.8 Z"/></svg>`,
  },
] as const;

const DEFAULT_CHAIN: OrigamiTarget[] = [
  standardTarget("square", "Square"),
  svgTarget(SAMPLES[4].svg, undefined, "Apple"),
  textTarget("A", "Letter A"),
  svgTarget(SAMPLES[5].svg, undefined, "Heart"),
  standardTarget("strip", "Strip"),
];

function subscribe(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The Wada combination the whole page is printed in, as the site switch sets it. */
function usePrinted() {
  const attr = React.useSyncExternalStore(
    subscribe,
    () => document.documentElement.getAttribute("data-theme") ?? DEFAULT_THEME,
    () => DEFAULT_THEME,
  );
  const theme = THEMES.find((t) => t.id === attr) ?? THEMES[0];
  return React.useMemo(() => {
    const hex = (name: string) => bookColours(theme.id).find((c) => c.name === name)!.hex;
    return { id: theme.id, name: theme.name, face: hex(theme.face), back: hex(theme.back) };
  }, [theme]);
}

function describeChain(
  report: CompiledChain["report"] | undefined,
  singleSvg: boolean,
) {
  if (!report) return "";
  const step = report.steps[0];
  if (!step) return "";
  if (singleSvg) {
    const pct = Math.round((step.visibleAreaTo / report.standardArea) * 100);
    return report.morphMode === "fold"
      ? `${step.panels} panels, ${pct}% visible silhouette (${100 - pct}% folded behind).`
      : `${step.panels} panels (cut mode).`;
  }
  return `${report.targets} stops, ${report.steps.length} ${report.steps.length === 1 ? "step" : "steps"}.`;
}

function DecompositionReport({ markup }: { markup: string }) {
  // Takes a tenth of a second for a busy drawing, so typing goes first.
  const shown = React.useDeferredValue(markup);
  const report = React.useMemo(() => decompose(shown), [shown]);
  if (!markup.trim()) return null;
  return (
    <div data-slot="decomposition" className="grid gap-1 border-l-2 border-rule pl-3 t-small text-ink-2">
      <dl className="flex flex-wrap gap-x-2 gap-y-1">
        <div className="flex w-full gap-2">
          <dt>Solver class</dt>
          <dd data-slot="decomposition-solver" className="text-ink">
            {report.solver}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt>Islands</dt>
          <dd data-slot="decomposition-islands" className="text-ink">
            {report.islandCount}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt>Holes</dt>
          <dd data-slot="decomposition-holes" className="text-ink">
            {report.holeCount}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt>Pinches</dt>
          <dd data-slot="decomposition-pinches" className="text-ink">
            {report.pinches}
          </dd>
        </div>
      </dl>
      <ul className="grid gap-1">
        {report.islands.map((island) => (
          <li key={island.index} data-slot="decomposition-island" className="font-mono text-[0.75rem]">
            #{island.index + 1} {island.class} · holes {island.holes} · aspect {island.aspect.toFixed(1)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function targetLabel(t: OrigamiTarget, index: number) {
  if (t.label) return t.label;
  if (t.type === "text") return `Letter ${t.text}`;
  if (t.type === "standard") return LABELS[t.shape] ?? t.shape;
  return `SVG ${index + 1}`;
}

const MOMENTS: Record<Moment, string> = { sheet: "Sheet", strip: "Strip", figure: "Figure" };
type StepLook = { paper?: string; back?: string; shading?: number; light?: number; tilt?: number; turn?: number };

/** The controls of each moment as steps, without the moments and settings nobody touched. */
function stepsOf(looks: Partial<Record<Moment, StepLook>>, moments: readonly Moment[]): FoldStep[] {
  return moments.flatMap((at) => {
    const set = Object.entries(looks[at] ?? {}).filter(([, value]) => value !== undefined);
    const { tilt, turn, ...scene } = Object.fromEntries(set) as StepLook;
    const view = { ...(tilt === undefined ? {} : { tilt }), ...(turn === undefined ? {} : { turn }) };
    const step: FoldStep = {
      at,
      ...(Object.keys(scene).length ? { scene } : {}),
      ...(Object.keys(view).length ? { view } : {}),
    };
    return step.scene || step.view ? [step] : [];
  });
}

export function Playground() {
  const [settings, setSettings] = React.useState<Scene>(DEFAULT);
  const set = (changes: Partial<Scene>) => setSettings((s) => ({ ...s, ...changes }));
  const [source, setSource] = React.useState<"text" | "svg" | "chain">("text");
  const [markup, setMarkup] = React.useState<string>(SAMPLES[0].svg);
  const [tolerancePct, setTolerancePct] = React.useState<number>(DEFAULT_FIDELITY.tolerance * 100);
  const [maxPanels, setMaxPanels] = React.useState<number>(DEFAULT_FIDELITY.maxPanels);
  const [preserveColors, setPreserveColors] = React.useState<boolean>(false);
  const [startShape, setStartShape] = React.useState<StandardShapeId>("square");
  const [morphMode, setMorphMode] = React.useState<MorphMode>("fold");
  const [stretch, setStretch] = React.useState<boolean>(false);
  const [table, setTable] = React.useState<boolean>(false);
  const [chainTargets, setChainTargets] = React.useState<OrigamiTarget[]>(DEFAULT_CHAIN);
  const [newLetter, setNewLetter] = React.useState<string>("F");
  const [newFont, setNewFont] = React.useState<FontSpec | undefined>();
  const [newSvg, setNewSvg] = React.useState<string>("");
  const [view, setView] = React.useState<View>(OVERHEAD);
  const [orbit, setOrbit] = React.useState<boolean>(false);
  const [look] = React.useState(() => lookAround());
  const [picked, setPicked] = React.useState<Moment>("sheet");
  const [looks, setLooks] = React.useState<Partial<Record<Moment, StepLook>>>({});
  const [activeProgress, setActiveProgress] = React.useState<number>(0);

  const svg = React.useDeferredValue(markup);
  const printed = usePrinted();
  const standardShapes = React.useMemo(() => listStandardShapes(), []);
  const standardShapeIds = React.useMemo(() => standardShapes.map((s) => s.id), [standardShapes]);
  const standardShapeNames = React.useMemo(
    () => Object.fromEntries(standardShapes.map((s) => [s.id, s.label])),
    [standardShapes],
  );

  const svgOptions = React.useMemo<SvgOptions>(
    () => ({
      tolerance: Math.round(tolerancePct * 100) / 10_000,
      maxPanels,
      preserveColors,
    }),
    [tolerancePct, maxPanels, preserveColors],
  );

  // Both SVG mode and Chain mode run on the unified standard-shape chain engine!
  const effectiveTargets = React.useMemo<OrigamiTarget[] | null>(() => {
    if (source === "text") return null;
    if (source === "svg") {
      return [
        standardTarget(startShape),
        svgTarget(svg, svgOptions, "SVG"),
      ];
    }
    return chainTargets;
  }, [source, startShape, svg, svgOptions, chainTargets]);

  // Counts up when a web font arrives, so text drawn in its fallback is folded again.
  const fonts = useFonts(
    source === "chain"
      ? chainTargets.flatMap((t) => (t.type === "text" ? [t] : []))
      : source === "text"
        ? [settings]
        : [],
  );

  const work = React.useMemo<ChainWork | null>(
    () => {
      void fonts;
      return effectiveTargets
        ? {
            targets: effectiveTargets,
            options: {
              startShape,
              morphMode,
              surface: table ? "table" : "none",
              stretch: stretch && morphMode === "fold",
              fidelity: { tolerance: svgOptions.tolerance, maxPanels: svgOptions.maxPanels },
              preserveColors,
            },
          }
        : null;
    },
    [effectiveTargets, fonts, startShape, morphMode, table, stretch, svgOptions.tolerance, svgOptions.maxPanels, preserveColors],
  );
  const { chain: compiledChain, ready, blank } = useChain(work);

  const scene = React.useMemo<Scene>(
    () => ({
      ...settings,
      morphMode,
      paper: printed.face,
      back: printed.back,
      ...(source !== "text" ? { mode: "strip" as const } : {}),
    }),
    [settings, morphMode, printed, source],
  );

  const timed = compiledChain?.moments;
  const moments = React.useMemo(
    () => (Object.keys(MOMENTS) as Moment[]).filter((m) => timed?.some((s) => s.moment === m)),
    [timed],
  );
  const moment = moments.includes(picked) ? picked : (moments[0] ?? picked);
  const styled = looks[moment] ?? {};
  const steps = React.useMemo(() => stepsOf(looks, moments), [looks, moments]);
  const viewAt = React.useMemo(
    () => (compiledChain ? stepView(compiledChain, steps) : undefined),
    [compiledChain, steps],
  );

  const canvas = React.useRef<HTMLCanvasElement>(null);
  const textEngine = React.useRef<OrigamiEngine | null>(null);
  const chainEngine = React.useRef<OrigamiChainEngine | null>(null);
  const scrub = React.useRef<HTMLInputElement>(null);
  const percent = React.useRef<HTMLOutputElement>(null);
  const introduced = React.useRef(false);

  const isChainMode = source === "chain";
  const isSvgMode = source === "svg";
  const usesMorphEngine = source !== "text";
  const maxProgress = usesMorphEngine ? Math.max(1, compiledChain?.maxProgress ?? 1) : 1;
  const sheet = scene.mode === "sheet";

  React.useEffect(() => {
    const el = canvas.current!;

    if (compiledChain) {
      textEngine.current = null;
      const before = chainEngine.current;
      const e = new OrigamiChainEngine(compiledChain.maxProgress, {
        damping: scene.damping,
        response: scene.response,
      });
      const draw = chainRenderer(el, compiledChain, scene, steps);
      e.onFrame = (progress, fade) => {
        draw(progress, fade, look.home(), look.dragged());
        const clamped = Math.min(compiledChain.maxProgress, Math.max(0, progress));
        if (clamped >= 1 && !blank) introduced.current = true;
        if (scrub.current) scrub.current.value = String(clamped);
        if (percent.current) {
          percent.current.value =
            compiledChain.maxProgress > 1
              ? `${clamped.toFixed(2)} / ${compiledChain.maxProgress}`
              : `${Math.round(clamped * 100)}%`;
        }
        setActiveProgress(clamped);
      };
      const resize = new ResizeObserver(() => {
        const { width, height } = el.getBoundingClientRect();
        const w = Math.round(width * devicePixelRatio),
          h = Math.round(height * devicePixelRatio);
        if (el.width !== w || el.height !== h) {
          el.width = w;
          el.height = h;
        }
        if (!e.animating) e.setProgress(e.progress);
      });
      resize.observe(el);
      chainEngine.current = e;
      const touch = () => {
        if (!blank) introduced.current = true;
      };
      el.addEventListener("pointerdown", touch);
      if (introduced.current && before) e.take(before);
      else {
        before?.pause();
        e.seek(introduced.current && isSvgMode ? 1 : 0);
        if (!introduced.current && !blank) e.play();
      }
      return () => {
        el.removeEventListener("pointerdown", touch);
        resize.disconnect();
      };
    }

    // Classic text mode (unchanged OrigamiEngine).
    chainEngine.current?.pause();
    chainEngine.current = null;
    const previous = textEngine.current?.progress;
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene);
    e.onFrame = (values, progress, fade) => {
      draw(values, progress, fade);
      const shown = Math.min(1, Math.max(0, progress));
      if (shown === 1) introduced.current = true;
      if (scrub.current) scrub.current.value = String(shown);
      if (percent.current) percent.current.value = `${Math.round(shown * 100)}%`;
      setActiveProgress(shown);
    };
    const resize = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.round(width * devicePixelRatio),
        h = Math.round(height * devicePixelRatio);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      if (!e.animating) e.setProgress(e.progress);
    });
    resize.observe(el);
    const unbind = e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
    textEngine.current = e;
    const touch = () => (introduced.current = true);
    el.addEventListener("pointerdown", touch);
    if (introduced.current) e.seek(previous ?? 1);
    else {
      e.seek(previous ?? 0);
      e.play();
    }
    return () => {
      el.removeEventListener("pointerdown", touch);
      unbind();
      resize.disconnect();
      e.pause();
    };
  }, [scene, compiledChain, blank, steps, look, isSvgMode, fonts]);
  // An engine runs on until the next one takes over, or until the page is left.
  React.useEffect(() => () => chainEngine.current?.pause(), []);

  /** Looks at the folded paper from another side, without folding it. */
  const showView = React.useCallback(() => {
    setView(addView(look.home(), look.dragged()));
    const e = chainEngine.current;
    if (e && !e.animating) e.setProgress(e.progress);
  }, [look]);
  const lookAt = (next: View) => {
    look.set(next);
    showView();
  };

  React.useEffect(() => {
    if (blank || orbit) return;
    const el = canvas.current!;
    return chainEngine.current?.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
  }, [scene, compiledChain, blank, steps, isSvgMode, orbit, look, fonts]);

  const viewNow = React.useRef(viewAt);
  React.useEffect(() => {
    viewNow.current = viewAt;
  }, [viewAt]);
  const looking = orbit && !blank && !!viewAt;
  // Bound once, so that new paper does not end a drag.
  React.useEffect(() => {
    if (!looking) return;
    const at = (home: View) => viewNow.current?.(chainEngine.current?.progress ?? 0, home) ?? home;
    return bindOrbit(canvas.current!, {
      ...look.steer(at, showView),
      // Here Home also drops the angle set with the sliders, back to straight above.
      home: () => {
        look.set(OVERHEAD);
        return at(OVERHEAD);
      },
      onTap: () => chainEngine.current?.advance(),
    });
  }, [looking, look, showView]);

  const handlePlay = () => {
    // The flat stand-in has nothing to fold; the real paper folds by itself once it is there.
    if (blank) introduced.current = false;
    else if (usesMorphEngine) chainEngine.current?.play();
    else textEngine.current?.play();
  };
  const handleReverse = () => {
    if (!blank) introduced.current = true;
    if (usesMorphEngine) chainEngine.current?.reverse();
    else textEngine.current?.reverse();
  };
  const handleSeek = (val: number) => {
    if (!blank) introduced.current = true;
    if (usesMorphEngine) chainEngine.current?.seek(val);
    else textEngine.current?.seek(val);
  };
  /** Shows the moment being styled: the nearest one of its kind. */
  const pickMoment = (next: Moment) => {
    setPicked(next);
    const now = chainEngine.current?.progress ?? 0;
    const spots = (timed ?? []).filter((s) => s.moment === next).map((s) => s.at);
    if (!spots.length) return;
    introduced.current = true;
    handleSeek(spots.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)));
  };
  const restyle = (changes: StepLook) => {
    setLooks((all) => ({ ...all, [moment]: { ...all[moment], ...changes } }));
    if (moment !== picked) setPicked(moment);
  };
  const handleStepTo = (idx: number) => {
    if (!blank) introduced.current = true;
    chainEngine.current?.stepTo(idx);
  };

  const addTarget = (t: OrigamiTarget) => {
    setChainTargets((prev) => [...prev, t]);
  };
  const removeTarget = (index: number) => {
    setChainTargets((prev) => (prev.length <= 2 ? prev : prev.filter((_, i) => i !== index)));
  };
  const moveTarget = (index: number, dir: -1 | 1) => {
    setChainTargets((prev) => {
      const next = index + dir;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[next]] = [copy[next], copy[index]];
      return copy;
    });
  };

  const mergedWarnings = React.useMemo(
    () => (ready ? (compiledChain?.report.warnings ?? []) : []),
    [compiledChain, ready],
  );

  const label = isChainMode
    ? `Origami chain: ${chainTargets.map((t, i) => targetLabel(t, i)).join(" to ")}`
    : isSvgMode
      ? "Your SVG, folded from a standard paper sheet"
      : `The text ${settings.text}, folded from paper strips`;

  return (
    <>
      <header className="playground-header">
        <div className="wrap grid grid-cols-[auto_1fr] items-center">
          <Link href="/" className="target -ml-1 flex h-14 items-center px-1 font-semibold tracking-[-0.02em]">
            fold-ui
          </Link>
          <ThemeSwitch inline className="contents" />
        </div>
      </header>

      <main className="wrap frame py-[var(--seam)]">
        <div className="frame lg:grid-cols-12">
          <div className="leaf leaf-1 fold-corner flex flex-col justify-end lg:col-span-5 lg:min-h-[12rem]">
            <h1 className="t-title">Playground</h1>
          </div>
          <div className="leaf flex items-end lg:col-span-7">
            <p className="t-lead max-w-[44ch]">
              Fold text, paste any SVG, or chain letters and shapes together from one standard sheet. Choose a palette
              to change both faces of the paper. To use it in your own page, see the{" "}
              <Link href="/sdk" className="underline underline-offset-4">SDK</Link>.
            </p>
          </div>
        </div>

        <div className="frame lg:grid-cols-12">
          <section
            aria-label="Preview"
            className={`leaf sticky top-0 z-10 grid gap-3 bg-stage lg:top-[var(--seam)] lg:col-span-7 ${usesMorphEngine ? "lg:row-span-9" : "lg:row-span-7"} lg:h-[min(44rem,calc(100svh-2*var(--seam)))] lg:grid-rows-[1fr_auto_auto_auto] lg:self-start`}
          >
            <div className="relative h-[clamp(9rem,26svh,20rem)] lg:h-auto lg:min-h-48">
              <canvas
                ref={canvas}
                {...(usesMorphEngine && orbit ? orbitProps(label) : { role: "img", "aria-label": label })}
                className="absolute inset-0 block size-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Action onClick={handlePlay}>Play</Action>
              <Action onClick={handleReverse}>Reverse</Action>
              <label className="flex min-w-40 flex-1 items-center gap-3 t-small text-ink-2">
                Progress
                <input
                  ref={scrub}
                  type="range"
                  min={0}
                  max={maxProgress}
                  step={0.002}
                  defaultValue={0}
                  onInput={(event) => handleSeek(+event.currentTarget.value)}
                  className="min-h-6 w-full min-w-0 flex-1 accent-[var(--accent)]"
                />
                <output ref={percent} className="min-w-12 text-right tabular-nums text-ink">
                  {isChainMode ? `0.00 / ${maxProgress}` : "0%"}
                </output>
              </label>
            </div>
            {isChainMode ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chain stops">
                {chainTargets.map((t, i) => {
                  const active = Math.round(activeProgress) === i;
                  return (
                    <button
                      key={`${targetLabel(t, i)}-${i}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleStepTo(i)}
                      className="press target min-h-8 border border-rule px-2.5 t-small hover:border-rule-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                    >
                      {i}. {targetLabel(t, i)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="h-0" aria-hidden="true" />
            )}
            <p className="t-small text-ink-2">
              {!ready
                ? WORKING
                : usesMorphEngine && orbit
                ? "Drag to look around the paper. A tap folds or unfolds it."
                : isChainMode
                ? "Drag sideways to scrub through the chain, flick to advance, or click any stop."
                : "Drag the paper sideways, or flick it. A tap toggles."}
            </p>
          </section>

          <Group className="leaf-2 fold-corner lg:col-span-5 lg:col-start-8" title="Printed in">
            <ThemeSwitch inline className="min-w-0" />
            <p className="t-small">
              {printed.name}, Wada No. {printed.id}. The palette sets the ground and both faces of the paper.
            </p>
          </Group>

          <Group className="lg:col-span-5 lg:col-start-8" title="Presets">
            <ul className="flex flex-wrap gap-2">
              {PRESETS.map(({ name, scene: preset }) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => set({ ...preset, text: settings.text })}
                    className="press target min-h-9 border border-rule px-3.5 t-small hover:border-rule-strong"
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </Group>

          <Group className="lg:col-span-5 lg:col-start-8" title="Source">
            <Choice
              label="Fold"
              options={["text", "svg", "chain"] as const}
              names={{ text: "Text", svg: "SVG", chain: "Chain" }}
              value={source}
              onChange={setSource}
            />

            {usesMorphEngine ? (
              <div className="grid gap-4 border-t border-rule pt-3">
                <Choice
                  label="Standard start sheet"
                  options={standardShapeIds}
                  names={standardShapeNames}
                  value={startShape}
                  onChange={setStartShape}
                />
                <Choice
                  label="Morph mode"
                  options={["fold", "cut"] as const}
                  names={{ fold: "Fold", cut: "Cut" }}
                  value={morphMode}
                  onChange={setMorphMode}
                />
                <p className="t-small text-ink-2">
                  {morphMode === "fold"
                    ? "Fold mode conserves paper area (10,000 sq units) using only 3D crease rotations; extra layers tuck behind visible panels."
                    : "Cut mode allows cutting panels along shared edges for direct morphs between silhouettes."}
                </p>
                {morphMode === "fold" ? (
                  <div data-slot="stretch" className="grid gap-1.5">
                    <Toggle label="Stretch paper (non-physical)" checked={stretch} onChange={setStretch} />
                    <p className="t-small text-ink-2">
                      The sheet grows uniformly while it folds so the result reaches the target size. Real paper cannot do this; folds stay 3D crease rotations with no cuts. Off keeps the area-conserving fold.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {isSvgMode ? (
              <div className="grid gap-3 border-t border-rule pt-3">
                <ul aria-label="Shapes" className="flex flex-wrap gap-2">
                  {SAMPLES.map((sample) => (
                    <li key={sample.name}>
                      <button
                        type="button"
                        aria-pressed={markup === sample.svg}
                        onClick={() => setMarkup(sample.svg)}
                        className="press target min-h-9 border border-rule px-3 t-small hover:border-rule-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                      >
                        {sample.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <Field label="SVG markup" htmlFor="svg">
                  <textarea
                    id="svg"
                    value={markup}
                    rows={5}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="Paste an <svg> here"
                    onChange={(event) => setMarkup(event.target.value)}
                    className="w-full resize-y border border-rule-strong bg-paper px-3 py-2 font-mono text-[0.8125rem] leading-relaxed text-ink"
                  />
                </Field>
                <div aria-live="polite" className="grid gap-1.5 t-small text-ink-2">
                  <p>{ready ? describeChain(compiledChain?.report, true) : WORKING}</p>
                  <DecompositionReport markup={markup} />
                  {mergedWarnings.length ? (
                    <ul data-slot="svg-warnings" className="grid gap-1 border-l-2 border-rule-strong pl-3 text-ink">
                      {mergedWarnings.map((warning) => (
                        <li key={warning}>{warning}.</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="grid gap-3 border-t border-rule pt-3">
                  <Toggle label="Keep SVG colours" checked={preserveColors} onChange={setPreserveColors} />
                  <Range
                    label="Curve tolerance"
                    unit="%"
                    value={tolerancePct}
                    min={0.05}
                    max={2}
                    step={0.05}
                    onChange={setTolerancePct}
                  />
                  <Range
                    label="Panel budget"
                    value={maxPanels}
                    min={24}
                    max={400}
                    step={4}
                    onChange={setMaxPanels}
                  />
                </div>
              </div>
            ) : isChainMode ? (
              <div className="grid gap-4 border-t border-rule pt-3">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-small text-ink-2">
                      Targets ({chainTargets.length} stops, progress 0..{Math.max(0, chainTargets.length - 1)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setChainTargets(DEFAULT_CHAIN)}
                      className="press target min-h-8 border border-rule px-2.5 t-small hover:border-rule-strong"
                    >
                      Reset chain
                    </button>
                  </div>
                  <ol data-slot="chain-list" className="grid gap-1.5">
                    {chainTargets.map((t, i) => (
                      <li
                        key={`${targetLabel(t, i)}-${i}`}
                        className="flex items-center justify-between gap-2 border border-rule bg-paper px-2.5 py-1.5 t-small"
                      >
                        <button
                          type="button"
                          onClick={() => handleStepTo(i)}
                          className="min-h-8 flex-1 text-left font-medium text-ink"
                        >
                          {i}. {targetLabel(t, i)}
                          <span className="ml-2 text-ink-2">({t.type})</span>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Move ${targetLabel(t, i)} up`}
                            disabled={i === 0}
                            onClick={() => moveTarget(i, -1)}
                            className="press target min-h-8 min-w-8 border border-rule px-2 disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${targetLabel(t, i)} down`}
                            disabled={i === chainTargets.length - 1}
                            onClick={() => moveTarget(i, 1)}
                            className="press target min-h-8 min-w-8 border border-rule px-2 disabled:opacity-40"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${targetLabel(t, i)}`}
                            disabled={chainTargets.length <= 2}
                            onClick={() => removeTarget(i)}
                            className="press target min-h-8 min-w-8 border border-rule px-2 disabled:opacity-40"
                          >
                            ×
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="grid gap-2 border-t border-rule pt-3">
                  <span className="t-small text-ink-2">Add shape to chain</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => addTarget(standardTarget("square", "Square"))}
                      className="press target min-h-9 border border-rule px-2.5 t-small hover:border-rule-strong"
                    >
                      + Square
                    </button>
                    <button
                      type="button"
                      onClick={() => addTarget(standardTarget("strip", "Strip"))}
                      className="press target min-h-9 border border-rule px-2.5 t-small hover:border-rule-strong"
                    >
                      + Strip
                    </button>
                    <button
                      type="button"
                      onClick={() => addTarget(standardTarget("diamond", "Diamond"))}
                      className="press target min-h-9 border border-rule px-2.5 t-small hover:border-rule-strong"
                    >
                      + Diamond
                    </button>
                    {SAMPLES.map((sample) => (
                      <button
                        key={sample.name}
                        type="button"
                        onClick={() => addTarget(svgTarget(sample.svg, undefined, sample.name))}
                        className="press target min-h-9 border border-rule px-2.5 t-small hover:border-rule-strong"
                      >
                        + {sample.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2">
                  <label htmlFor="chain-letter" className="t-small text-ink-2">
                    Add letter or word
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="chain-letter"
                      type="text"
                      value={newLetter}
                      maxLength={8}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(e) => setNewLetter(e.target.value)}
                      className="min-h-10 min-w-0 flex-1 border border-rule-strong bg-paper px-3 text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newLetter.trim();
                        if (clean) addTarget(textTarget(clean, undefined, { font: newFont }));
                      }}
                      className="press target min-h-10 border border-rule-strong bg-ink px-3.5 t-small font-medium text-paper"
                    >
                      Add text
                    </button>
                  </div>
                  <FontPicker id="chain-font" value={newFont} onChange={setNewFont} />
                  <span className="t-small text-ink-2">Add emoji</span>
                  <EmojiRow onPick={(emoji) => addTarget(textTarget(emoji))} />
                </div>

                <div className="grid gap-2">
                  <label htmlFor="chain-svg" className="t-small text-ink-2">
                    Add custom SVG
                  </label>
                  <textarea
                    id="chain-svg"
                    value={newSvg}
                    rows={3}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="Paste <svg> markup to append to the chain"
                    onChange={(e) => setNewSvg(e.target.value)}
                    className="w-full resize-y border border-rule-strong bg-paper px-3 py-2 font-mono text-[0.8125rem] leading-relaxed text-ink"
                  />
                  <button
                    type="button"
                    disabled={!newSvg.trim()}
                    onClick={() => {
                      const trimmed = newSvg.trim();
                      if (!trimmed) return;
                      addTarget(svgTarget(trimmed, undefined, `Custom SVG ${chainTargets.length + 1}`));
                      setNewSvg("");
                    }}
                    className="press target min-h-9 justify-self-start border border-rule-strong px-3.5 t-small hover:border-ink disabled:opacity-40"
                  >
                    Add SVG to chain
                  </button>
                </div>

                <div className="grid gap-2 border-t border-rule pt-3">
                  <Toggle label="Keep SVG colours" checked={preserveColors} onChange={setPreserveColors} />
                  <p className="t-small text-ink-2">{AREA_NORMALIZATION_RULE}</p>
                  {mergedWarnings.length ? (
                    <ul data-slot="svg-warnings" className="grid gap-1 border-l-2 border-rule-strong pl-3 t-small text-ink">
                      {mergedWarnings.map((warning) => (
                        <li key={warning}>{warning}.</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid gap-5">
                <Field label="Text" htmlFor="text">
                  <input
                    id="text"
                    type="text"
                    value={settings.text}
                    maxLength={MAX}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(event) => set({ text: event.target.value || " " })}
                    className="min-h-11 w-full border border-rule-strong bg-paper px-3 text-ink"
                  />
                </Field>
                <EmojiRow
                  onPick={(emoji) => {
                    const text = settings.text.trimEnd() + emoji;
                    if (text.length <= MAX) set({ text });
                  }}
                />
                <FontPicker id="text-font" value={settings.font} onChange={(font) => set({ font })} />
              </div>
            )}
          </Group>

          <Group
            className="lg:col-span-5 lg:col-start-8"
            title="Start"
            note={
              usesMorphEngine
                ? "Standard start sheet and morph mode are set under Source; panel stagger applies to crease unfolding."
                : sheet
                  ? "Connection, start shape and order apply to strips."
                  : undefined
            }
          >
            <fieldset disabled={(sheet && !usesMorphEngine) || usesMorphEngine} className="grid gap-5 disabled:opacity-50">
              <Choice
                label="Connection"
                options={descriptor.params.connection.enum}
                value={settings.connection}
                onChange={(connection) => set({ connection })}
              />
              <p className="t-small text-ink-2">
                {settings.connection === "loose"
                  ? "Panels travel on their own."
                  : settings.connection === "word"
                    ? "One strip runs through each word and folds along its creases."
                    : "Each letter is one strip, hinged along its creases."}
              </p>
              <Choice
                label="Start shape"
                options={descriptor.params.start.enum}
                value={settings.start}
                onChange={(start) => set({ start })}
              />
              <Choice
                label={settings.connection === "loose" ? "Panel order" : "Strip order"}
                options={descriptor.params.panelOrder.enum}
                value={settings.panelOrder}
                onChange={(panelOrder) => set({ panelOrder })}
              />
              <Range label="Envelope" unit="em" value={settings.envelope} min={0} max={40} step={1} scale={0.01} onChange={(envelope) => set({ envelope })} />
            </fieldset>
            <Range
              label={usesMorphEngine ? "Crease stagger" : settings.connection === "loose" ? "Panel stagger" : "Strip stagger"}
              value={settings.panelStagger}
              min={0}
              max={0.9}
              step={0.01}
              onChange={(panelStagger) => set({ panelStagger })}
            />
            {!usesMorphEngine ? (
              <>
                <Choice
                  label="Letter order"
                  options={descriptor.params.order.enum.filter((o) => o !== "custom")}
                  value={settings.order}
                  onChange={(order) => set({ order })}
                />
                <Range label="Letter stagger" value={settings.stagger} min={0} max={0.95} step={0.01} onChange={(stagger) => set({ stagger })} />
              </>
            ) : null}
          </Group>

          <Group className="lg:col-span-5 lg:col-start-8" title="Paper">
            {usesMorphEngine ? null : (
              <Choice
                label="Method"
                options={descriptor.params.mode.enum}
                names={{ strip: "Strips", sheet: "Sheet" }}
                value={settings.mode}
                onChange={(mode) => set({ mode, overlay: mode === "sheet" })}
              />
            )}
            <div className="grid gap-1">
              <Toggle label="Crease lines" checked={settings.lines} onChange={(lines) => set({ lines })} />
              <Toggle label="Crease map" checked={settings.overlay} onChange={(overlay) => set({ overlay })} />
            </div>
            <Range label="Fold angle" unit="°" value={settings.angle} min={90} max={180} step={1} onChange={(angle) => set({ angle })} />
            <Range label="Shading" value={settings.shading} min={0} max={1} step={0.01} onChange={(shading) => set({ shading })} />
            <Range label="Light direction" unit="°" value={settings.light} min={0} max={360} step={1} onChange={(light) => set({ light })} />
            <Range label="Ambient" value={settings.ambient} min={0} max={1} step={0.01} onChange={(ambient) => set({ ambient })} />
            <Range label="Valley shadow" value={settings.shadow} min={0} max={1} step={0.01} onChange={(shadow) => set({ shadow })} />
          </Group>

          {usesMorphEngine ? (
            <Group className="lg:col-span-5 lg:col-start-8" title="View">
              <Range
                label="Tilt"
                unit="°"
                value={Math.round(view.tilt)}
                min={0}
                max={MAX_TILT}
                step={1}
                onChange={(tilt) => lookAt({ ...view, tilt })}
              />
              <Range
                label="Turn"
                unit="°"
                value={Math.round(view.turn)}
                min={-179}
                max={180}
                step={1}
                onChange={(turn) => lookAt({ ...view, turn })}
              />
              <div className="grid gap-1">
                <Toggle label="Drag to look around" checked={orbit} onChange={setOrbit} />
                {morphMode === "fold" ? <Toggle label="Fold on a table" checked={table} onChange={setTable} /> : null}
              </div>
              <button
                type="button"
                onClick={() => lookAt(OVERHEAD)}
                className="press target min-h-9 justify-self-start border border-rule px-3.5 t-small hover:border-rule-strong"
              >
                Straight above
              </button>
            </Group>
          ) : null}

          {usesMorphEngine ? (
            <Group
              className="lg:col-span-5 lg:col-start-8"
              title="Steps"
              note="Style one moment of the fold. The paper blends from each moment to the next. The sheet starts with its back facing up."
            >
              <Choice label="Moment" options={moments} names={MOMENTS} value={moment} onChange={pickMoment} />
              <Swatches
                label="Front of the paper"
                colours={bookColours(printed.id)}
                value={styled.paper}
                onChange={(paper) => restyle({ paper })}
              />
              <Swatches
                label="Back of the paper"
                colours={bookColours(printed.id)}
                value={styled.back}
                onChange={(back) => restyle({ back })}
              />
              <Range label="Step shading" value={styled.shading ?? settings.shading} min={0} max={1} step={0.01} onChange={(shading) => restyle({ shading })} />
              <Range label="Step light" unit="°" value={styled.light ?? settings.light} min={0} max={360} step={1} onChange={(light) => restyle({ light })} />
              <Range label="Step tilt" unit="°" value={styled.tilt ?? Math.round(view.tilt)} min={0} max={MAX_TILT} step={1} onChange={(tilt) => restyle({ tilt })} />
              <Range label="Step turn" unit="°" value={styled.turn ?? Math.round(view.turn)} min={-360} max={360} step={1} onChange={(turn) => restyle({ turn })} />
              <button
                type="button"
                disabled={!steps.some((s) => s.at === moment)}
                onClick={() => setLooks((all) => ({ ...all, [moment]: undefined }))}
                className="press target min-h-9 justify-self-start border border-rule px-3.5 t-small hover:border-rule-strong disabled:opacity-40"
              >
                Clear this moment
              </button>
            </Group>
          ) : null}

          <Group className="lg:col-span-5 lg:col-start-8" title="Spring">
            <Range label="Damping" value={settings.damping} min={0.1} max={1} step={0.01} onChange={(damping) => set({ damping })} />
            <Range label="Response" unit="s" value={settings.response} min={0.1} max={3} step={0.05} onChange={(response) => set({ response })} />
            <p className="t-small text-ink-2">At 1 the paper settles without bounce. Lower it for a flick that overshoots.</p>
          </Group>

          <Group
            className="lg:col-span-5 lg:col-start-8"
            title="Save"
            note="A picture of the moment shown, with nothing behind the paper, or a video of the whole fold."
          >
            <Save canvas={canvas} ready={ready} player={() => chainEngine.current ?? textEngine.current} />
          </Group>
        </div>

        <div className="frame lg:grid-cols-12">
          <Output
            id="config"
            title="Config"
            text={configJSON({
              scene,
              theme: printed,
              svg: isSvgMode ? svg : undefined,
              svgOptions: usesMorphEngine ? svgOptions : undefined,
              startShape: usesMorphEngine ? startShape : undefined,
              morphMode: usesMorphEngine ? morphMode : undefined,
              surface: usesMorphEngine && morphMode === "fold" && table ? "table" : undefined,
              chain: isChainMode ? chainTargets : undefined,
              view: usesMorphEngine ? view : undefined,
              orbit: usesMorphEngine && orbit,
              steps: usesMorphEngine ? steps : undefined,
            })}
          />
          <Output
            id="react"
            title="React"
            text={reactSnippet({
              scene,
              theme: printed,
              svg: isSvgMode ? svg : undefined,
              svgOptions: usesMorphEngine ? svgOptions : undefined,
              startShape: usesMorphEngine ? startShape : undefined,
              morphMode: usesMorphEngine ? morphMode : undefined,
              surface: usesMorphEngine && morphMode === "fold" && table ? "table" : undefined,
              chain: isChainMode ? chainTargets : undefined,
              view: usesMorphEngine ? view : undefined,
              orbit: usesMorphEngine && orbit,
              steps: usesMorphEngine ? steps : undefined,
            })}
          />
        </div>
      </main>
    </>
  );
}

function Action({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press target min-h-11 bg-ink px-5 font-medium text-paper"
    >
      {children}
    </button>
  );
}

/** One block of the sheet: a titled set of controls. */
function Group({
  title,
  note,
  className,
  children,
}: {
  title: string;
  note?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className={`leaf grid content-start gap-5 ${className ?? ""}`}>
      <h2 className="font-semibold tracking-[-0.01em]">{title}</h2>
      {note ? <p className="t-small text-ink-2">{note}</p> : null}
      {children}
    </section>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="t-small text-ink-2">
        {label}
      </label>
      {children}
    </div>
  );
}

function Choice<T extends string>({
  label,
  options,
  names = LABELS,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  names?: Record<string, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="t-small mb-2 text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className="press target min-h-9 border border-rule px-3 t-small hover:border-rule-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
          >
            {names[option] ?? option}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Colours of the combination in use. Pressing the chosen one again lets it go. */
function Swatches({
  label,
  colours,
  value,
  onChange,
}: {
  label: string;
  colours: readonly { name: string; hex: string }[];
  value?: string;
  onChange: (hex?: string) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="t-small mb-2 text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {colours.map(({ name, hex }) => (
          <button
            key={name}
            type="button"
            aria-label={`${label}: ${name}`}
            aria-pressed={value === hex}
            title={name}
            onClick={() => onChange(value === hex ? undefined : hex)}
            style={{ backgroundColor: hex }}
            className="press target size-9 border border-rule-strong aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink"
          />
        ))}
      </div>
    </fieldset>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  unit,
  scale = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  scale?: number;
  onChange: (value: number) => void;
}) {
  const id = React.useId();
  const shown = unit === "em" ? (value * scale).toFixed(2) : Number.isInteger(step) ? String(value) : value.toFixed(2);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="flex items-baseline justify-between t-small text-ink-2">
        {label}
        <output htmlFor={id} className="tabular-nums text-ink">
          {shown}
          {unit && unit !== "em" ? ` ${unit}` : unit === "em" ? " em" : ""}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(+event.currentTarget.value)}
        className="min-h-6 w-full accent-[var(--accent)]"
      />
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="target flex min-h-9 cursor-pointer items-center gap-3 t-small">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="size-5 accent-[var(--accent)]"
      />
      {label}
    </label>
  );
}

function Output({ id, title, text }: { id: string; title: string; text: string }) {
  const [result, setResult] = React.useState<{ text: string; ok: boolean } | null>(null);
  const state = result?.text !== text ? "idle" : result.ok ? "copied" : "failed";
  return (
    <section id={id} aria-label={title} className="leaf grid min-w-0 content-start gap-3 lg:col-span-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold tracking-[-0.01em]">{title}</h2>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setResult({ text, ok: true });
            } catch {
              setResult({ text, ok: false });
            }
          }}
          className="press target min-h-9 border border-rule-strong px-3.5 t-small hover:border-ink"
        >
          Copy {title === "Config" ? "JSON" : "code"}
        </button>
      </div>
      <p role="status" className="t-small min-h-[1.45em] text-ink-2">
        {state === "copied" ? "Copied." : state === "failed" ? "Clipboard unavailable. Select the text and copy it." : ""}
      </p>
      <pre tabIndex={0} className="max-h-96 min-w-0 overflow-auto bg-stage p-4 font-mono text-[0.8125rem] leading-6">
        <code>{text}</code>
      </pre>
    </section>
  );
}
