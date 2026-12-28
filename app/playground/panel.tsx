"use client";

import * as React from "react";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { FoldWord } from "@/components/fold-word";
import {
  FoldAlertDialog, FoldAlertDialogAction, FoldAlertDialogCancel, FoldAlertDialogContent, FoldAlertDialogDescription,
  FoldAlertDialogFooter, FoldAlertDialogHeader, FoldAlertDialogTitle, FoldAlertDialogTrigger,
} from "@/registry/fold-ui/fold-alert-dialog/fold-alert-dialog";
import {
  FoldCollapsible, FoldCollapsibleContent, FoldCollapsibleTrigger,
} from "@/registry/fold-ui/fold-collapsible/fold-collapsible";
import {
  DEFAULT_CHAIN, GROUNDS, SAMPLES, SIZE, STARTS, STYLE_PARAMS, availableMoments, effectiveStarts, effectiveStyleParams, fontChange, isSimplified, isWordStop, isWords, itemConfig, presetChange, sceneOf, sceneSnippet, simplifiedChange, stepProgress,
  type Board, type Colours, type Item, type Starts,
} from "@/lib/playground-canvas";
import { DEFAULT_THEME, THEMES, bookColours } from "@/lib/themes";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { decompose } from "@/registry/fold-ui/lib/fold-ui/origami/decompose";
import { drawingRegions } from "@/registry/fold-ui/lib/fold-ui/origami/drawing";
import type { Fold, FoldTiming } from "@/registry/fold-ui/lib/fold-ui/origami/fold-timing";
import type { FontSpec } from "@/registry/fold-ui/lib/fold-ui/origami/glyph";
import { listStandardShapes } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import type { FoldStep, Moment, StepStyle, StyleKey } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { MAX_TILT } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { EmojiRow, FontPicker } from "./fonts";
import { Act, Slip, Toggle } from "./parts";
import { PRESETS } from "./presets";
import { Save, type PieceRecorder } from "./save";
import type { Handle } from "./fold";

export type Printed = Colours & { id: string; name: string };

const NAMES: Record<string, string> = {
  shading: "Crease shading", light: "Light from", ambient: "Ambient light", shadow: "Valley shadow",
  lines: "Crease lines", lineWidth: "Line width", overlay: "Crease map", angle: "Max angle",
  squash: "Folded height", stretch: "Folded width", stripWidth: "Band height", thickness: "Edge highlight",
  grain: "Paper grain", seed: "Random seed", damping: "Damping", response: "Response", stagger: "Stagger",
  order: "Letter order", start: "Flat shape", connection: "Panels held", envelope: "Margin",
  panelOrder: "Panel order", panelStagger: "Panel stagger",
};
const PAPER_KEYS = ["lines", "lineWidth", "overlay", "thickness", "grain"] as const;
const LIGHT_KEYS = ["shading", "light", "ambient", "shadow"] as const;
const MOTION_KEYS = [
  "angle", "damping", "response", "stagger", "order",
  "squash", "stretch", "stripWidth", "start", "connection", "envelope", "panelOrder", "panelStagger",
] as const;
const STYLE_RULES = new Map(STYLE_PARAMS);
/** Every way a line of text can fold, as one choice. */
const WAYS = { strip: "Strips", sheet: "Sheet", fold: "Uncut paper", cut: "Cut paper" } as const;
const WAY_NOTES = {
  strip: "Strips start as flat tape and fold along the lines.",
  sheet: "Sheet prints the shape on paper strips that fold up flat.",
  fold: "Uncut paper keeps the whole sheet and tucks the spare behind.",
  cut: "Cut paper may be cut apart to reach the next shape.",
} as const;
const GROUND_NAMES = { washi: "Textured", sheet: "Plain", stage: "Tinted" } as const;
const START_NAMES: Record<Starts, string> = { press: "When pressed", load: "On load", scroll: "While scrolling" };
const MOMENT_NAMES: Record<Moment, string> = { sheet: "Sheet", strip: "Strip", figure: "Figure" };
const STEP_MORE_KEYS: readonly { key: StyleKey; label: string }[] = [
  { key: "ambient", label: "Step ambient" },
  { key: "shadow", label: "Step shadow" },
  { key: "lines", label: "Step crease lines" },
  { key: "lineWidth", label: "Step line width" },
  { key: "overlay", label: "Step crease map" },
  { key: "thickness", label: "Step edge highlight" },
  { key: "grain", label: "Step grain" },
];
const WORKING = "Working out the folds…";

const words = (value: string) => value.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

function stopName(value: string) {
  if (value.trimStart().startsWith("<")) return SAMPLES.find((s) => s.svg === value)?.name ?? "Drawing";
  return listStandardShapes().find((s) => `@${s.id}` === value)?.label ?? value;
}

function describeChain(report: ChainReport | undefined, singleSvg: boolean) {
  if (!report) return "";
  const step = report.steps[0];
  if (!step) return "";
  if (singleSvg) {
    const pct = Math.round((step.visibleAreaTo / report.standardArea) * 100);
    return report.morphMode === "fold"
      ? `${step.panels} panels, ${pct}% visible silhouette (${100 - pct}% folded behind).`
      : `${step.panels} panels (cut paper).`;
  }
  return `${report.targets} stops, ${report.steps.length} ${report.steps.length === 1 ? "step" : "steps"}.`;
}

function DecompositionReport({ markup }: { markup: string }) {
  const shown = React.useDeferredValue(markup);
  const report = React.useMemo(() => decompose(shown), [shown]);
  if (!markup.trimStart().startsWith("<")) return null;
  return (
    <div data-slot="decomposition" className="grid gap-1 border-l-2 border-rule pl-3 t-small text-ink-2">
      <dl className="flex flex-wrap gap-x-2 gap-y-1">
        <div className="flex w-full gap-2">
          <dt>Solver class</dt>
          <dd data-slot="decomposition-solver" className="text-ink">{report.solver}</dd>
        </div>
        <div className="flex gap-2">
          <dt>Islands</dt>
          <dd data-slot="decomposition-islands" className="text-ink">{report.islandCount}</dd>
        </div>
        <div className="flex gap-2">
          <dt>Holes</dt>
          <dd data-slot="decomposition-holes" className="text-ink">{report.holeCount}</dd>
        </div>
        <div className="flex gap-2">
          <dt>Pinches</dt>
          <dd data-slot="decomposition-pinches" className="text-ink">{report.pinches}</dd>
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

function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file."));
    reader.readAsText(file);
  });
}

/** Opens a local .svg file and passes its markup back as plain text. */
function SvgFileButton({ label = "Open SVG file", onOpen }: { label?: string; onOpen: (svg: string) => void }) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [said, say] = React.useState("");
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = (await readFileText(file)).trim();
      if (!/<svg[\s>]/i.test(text)) {
        say("That file is not an SVG.");
        return;
      }
      say("");
      onOpen(text);
    } catch {
      say("Could not read that file.");
    }
  };
  return (
    <div className="grid gap-1">
      <input
        ref={inputRef}
        type="file"
        accept=".svg,image/svg+xml"
        className="sr-only"
        aria-label={label}
        onChange={pick}
      />
      <Act data-line="" className="justify-self-start" onClick={() => inputRef.current?.click()}>
        {label}
      </Act>
      {said ? <p role="status" className="t-small text-ink-2">{said}</p> : null}
    </div>
  );
}

/** Progress slider, Play and Fold/Unfold, plus clickable stops for sequences. Updates via DOM refs so frames never re-render the canvas. */
function Scrub({ item, handle }: { item: Item; handle: () => Handle | undefined }) {
  const id = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const outputRef = React.useRef<HTMLOutputElement>(null);
  const isChain = item.kind === "chain";
  const maxDefault = isChain ? Math.max(1, item.chain.length - 1) : 1;
  const [activeStop, setActiveStop] = React.useState(() => Math.round(handle()?.at().progress ?? maxDefault));
  const lastStop = React.useRef(activeStop);
  const handleRef = React.useRef(handle);
  React.useLayoutEffect(() => {
    handleRef.current = handle;
  }, [handle]);

  const formatOut = (progress: number, max: number) =>
    max > 1 ? `${progress.toFixed(2)} / ${max}` : `${Math.round(progress * 100)}%`;
  const formatAria = React.useCallback(
    (progress: number, max: number) => {
      if (max <= 1) return `${Math.round(progress * 100)}%`;
      const idx = Math.min(item.chain.length - 1, Math.max(0, Math.round(progress)));
      return `${progress.toFixed(2)} of ${max}, ${stopName(item.chain[idx] ?? "")}`;
    },
    [item.chain],
  );

  const sync = React.useCallback(
    (progress: number, max: number) => {
      const clamped = Math.min(max, Math.max(0, progress));
      if (inputRef.current) {
        inputRef.current.max = String(max);
        inputRef.current.value = String(clamped);
        inputRef.current.setAttribute("aria-valuetext", formatAria(clamped, max));
      }
      if (outputRef.current) {
        outputRef.current.value = formatOut(clamped, max);
      }
      if (isChain) {
        const nearest = Math.round(clamped);
        if (nearest !== lastStop.current) {
          lastStop.current = nearest;
          setActiveStop(nearest);
        }
      }
    },
    [formatAria, isChain],
  );

  React.useEffect(() => {
    let stopWatch: (() => void) | undefined;
    let frame = 0;
    const attach = () => {
      const current = handleRef.current();
      if (current) {
        stopWatch = current.watch(sync);
      } else {
        frame = requestAnimationFrame(attach);
      }
    };
    attach();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      stopWatch?.();
    };
  }, [sync, item.id, item.kind, item.method, item.chain.length]);

  const initial = Math.min(maxDefault, Math.max(0, handle()?.at().progress ?? maxDefault));
  return (
    <div className="grid gap-2">
      <div className="p-range">
        <label htmlFor={id}>Progress</label>
        <input
          ref={inputRef}
          id={id}
          type="range"
          min={0}
          max={maxDefault}
          step={0.01}
          defaultValue={initial}
          aria-valuetext={formatAria(initial, maxDefault)}
          onChange={(e) => {
            const max = handle()?.at().max ?? maxDefault;
            const value = Number(e.target.value);
            handle()?.seek(value);
            sync(value, max);
          }}
        />
        <output ref={outputRef} htmlFor={id}>{formatOut(initial, maxDefault)}</output>
      </div>
      {isChain && (
        <div className="flex flex-wrap gap-1.5" data-stops="" role="group" aria-label="Sequence stops">
          {item.chain.map((value, i) => (
            <Slip key={`${i}-${value}`} on={activeStop === i} onClick={() => handle()?.stepTo(i)}>
              {stopName(value)}
            </Slip>
          ))}
        </div>
      )}
    </div>
  );
}

function Range({ label, min, max, step, value, onChange, onRelease }: {
  label: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void;
  /** Called once a drag ends or a key moved it, for changes too slow to follow the pointer. */
  onRelease?: (value: number) => void;
}) {
  const id = React.useId();
  // The browser's own "change" never comes for a range React keeps the value of, so the ways a move ends are watched.
  const moved = React.useRef(false);
  const release = (e: React.SyntheticEvent<HTMLInputElement>) => {
    if (!moved.current) return;
    moved.current = false;
    onRelease?.(Number(e.currentTarget.value));
  };
  return (
    <div className="p-range">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" onPointerUp={release} onKeyUp={release} onBlur={release} min={min} max={max} step={step} value={value}
        onChange={(e) => {
          moved.current = true;
          onChange(Number(e.target.value));
        }}
      />
      <output htmlFor={id}>{Number(value.toFixed(step < 0.01 ? 4 : step < 1 ? 2 : 0))}</output>
    </div>
  );
}

function Choice<T extends string>({ label, value, options, name = words, onChange }: {
  label: string; value: T; options: readonly T[]; name?: (option: T) => string; onChange: (value: T) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="t-small mb-2 text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Slip key={option} on={option === value} onClick={() => onChange(option)}>{name(option)}</Slip>
        ))}
      </div>
    </fieldset>
  );
}

/** Code to copy. It stays on show, for browsers that refuse the clipboard. */
function Copy({ label, sources }: { label: string; sources: { name: string; code: () => string }[] }) {
  const [shown, setShown] = React.useState("");
  const [said, say] = React.useState("");
  const source = sources.find((s) => s.name === shown);
  const code = source?.code() ?? "";
  return (
    <div className="grid gap-2">
      <p className="t-small text-ink-2">{label}</p>
      <div className="flex flex-wrap gap-2">
        {sources.map((s) => (
          <Act
            key={s.name}
            data-line=""
            onClick={async () => {
              setShown(s.name);
              try {
                await navigator.clipboard.writeText(s.code());
                say(`${s.name} copied.`);
              } catch {
                say("Copy it from the box below.");
              }
            }}
          >
            Copy {s.name}
          </Act>
        ))}
      </div>
      <p role="status" className="t-small min-h-[1.45em] text-ink-2">{said}</p>
      {source && <pre className="c-code" tabIndex={0} aria-label={`${label}: ${source.name}`}>{code}</pre>}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="p-group">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function CollapsibleGroup({ title, defaultOpen = false, onOpenChange, children }: {
  title: string;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const headingId = React.useId();
  return (
    <section aria-labelledby={headingId} className="c-fold-group">
      <FoldCollapsible defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
        <h2 className="c-fold-heading">
          <FoldCollapsibleTrigger className="c-fold-trigger">
            <span id={headingId}>{title}</span>
            <span className="c-fold-mark" aria-hidden="true" />
          </FoldCollapsibleTrigger>
        </h2>
        <FoldCollapsibleContent>
          <div className="c-fold-body">{children}</div>
        </FoldCollapsibleContent>
      </FoldCollapsible>
    </section>
  );
}

export function CanvasSettings({ board, printed, onChange, onClear }: {
  board: Board; printed: Printed; onChange: (board: Board) => void; onClear: () => void;
}) {
  return (
    <>
      <Group title="Canvas">
        <ul className="t-small grid gap-1 text-ink-2 pointer-coarse:hidden">
          <li>Click a piece to set it.</li>
          <li>Drag it to move it, or its corner to size it.</li>
          <li>Double click it to fold or unfold.</li>
          <li>Drag the sheet to pan. Ctrl and scroll to zoom.</li>
        </ul>
        <ul className="t-small hidden gap-1 text-ink-2 pointer-coarse:grid">
          <li>Tap a piece to set it. Fold it from there.</li>
          <li>Drag it to move it, or its corner to size it.</li>
          <li>Drag the sheet to pan. Pinch to zoom.</li>
        </ul>
        <div role="region" aria-label="Colours" className="grid gap-1.5">
          <span className="t-small text-ink-2">Colours</span>
          <ThemeSwitch inline className="min-w-0" />
        </div>
        <Choice label="Background" value={board.ground} options={GROUNDS} name={(ground) => GROUND_NAMES[ground]} onChange={(ground) => onChange({ ...board, ground })} />
        <FoldAlertDialog>
          <FoldAlertDialogTrigger asChild>
            <Act data-line="" disabled={!board.items.length}>Remove every piece</Act>
          </FoldAlertDialogTrigger>
          <FoldAlertDialogContent>
            <FoldAlertDialogHeader>
              <FoldAlertDialogTitle>Remove every piece?</FoldAlertDialogTitle>
              <FoldAlertDialogDescription>The sheet is left bare. Undo brings the pieces back.</FoldAlertDialogDescription>
            </FoldAlertDialogHeader>
            <FoldAlertDialogFooter>
              <FoldAlertDialogCancel>Cancel</FoldAlertDialogCancel>
              <FoldAlertDialogAction variant="destructive" onClick={onClear}>Remove every piece</FoldAlertDialogAction>
            </FoldAlertDialogFooter>
          </FoldAlertDialogContent>
        </FoldAlertDialog>
      </Group>
      <Group title="Scene">
        <Copy
          label="Every piece, where it sits"
          sources={[
            { name: "React", code: () => sceneSnippet(board, printed) },
            { name: "JSON", code: () => JSON.stringify({ theme: printed.id, ...board }, null, 2) },
          ]}
        />
      </Group>
    </>
  );
}

/** What one stop of a sequence folds into: words, a ready shape, a sheet or any SVG. */
function StopEditor({ value, font, onValue, onFont }: {
  value: string;
  font?: FontSpec;
  onValue: (value: string) => void;
  onFont: (font?: FontSpec) => void;
}) {
  const id = React.useId();
  const drawing = value.trimStart().startsWith("<");
  const words = drawing || value.startsWith("@") ? "" : value;
  // Unfinished text stays here: a stop is never blank, so the last whole one keeps showing.
  const [draft, setDraft] = React.useState({ of: value, words, svg: drawing ? value : "" });
  const now = draft.of === value ? draft : { of: value, words, svg: drawing ? value : "" };
  const write = (words: string) => {
    const next = words.trim();
    const markup = next.startsWith("<") || next.startsWith("@");
    setDraft({ of: next && !markup ? words : value, words, svg: "" });
    if (next && !markup) onValue(words);
  };
  const paste = (svg: string) => {
    const whole = /^\s*<[\s\S]*<\/svg>\s*$|^\s*<svg[^>]*\/>\s*$/i.test(svg);
    setDraft({ of: whole ? svg : value, words: whole ? "" : now.words, svg });
    if (whole) onValue(svg);
  };
  return (
    <div data-slot="stop-editor" className="grid gap-3 pb-4 pt-1">
      <label htmlFor={`${id}-words`} className="t-small text-ink-2">Words or emoji</label>
      <input
        id={`${id}-words`}
        className="p-line"
        maxLength={24}
        autoComplete="off"
        value={now.words}
        onChange={(e) => write(e.target.value)}
      />
      {isWordStop(value) && <FontPicker id={`${id}-font`} value={font} onChange={onFont} />}
      <div role="group" aria-label="Shapes and sheets" className="flex flex-wrap gap-1.5">
        {SAMPLES.map((s) => (
          <Slip key={s.name} on={value === s.svg} onClick={() => onValue(s.svg)}>{s.name}</Slip>
        ))}
        {listStandardShapes().slice(0, 4).map((s) => (
          <Slip key={s.id} on={value === `@${s.id}`} onClick={() => onValue(`@${s.id}`)}>{s.label}</Slip>
        ))}
      </div>
      <label htmlFor={`${id}-svg`} className="t-small text-ink-2">SVG markup</label>
      <textarea
        id={`${id}-svg`}
        className="p-area"
        rows={3}
        spellCheck={false}
        value={now.svg}
        onChange={(e) => paste(e.target.value)}
      />
      <SvgFileButton onOpen={onValue} />
    </div>
  );
}

function Stops({ item, handle, onChange }: {
  item: Item;
  handle: () => Handle | undefined;
  onChange: (change: Partial<Item>) => void;
}) {
  const id = React.useId();
  const [editing, setEditing] = React.useState(-1);
  const [next, setNext] = React.useState("");
  const [customSvg, setCustomSvg] = React.useState("");
  const fonts = () => item.chain.map((_, i) => item.chainFonts?.[i] ?? null);
  const add = (value: string) =>
    onChange({
      chain: [...item.chain, value],
      ...(item.chainFonts ? { chainFonts: [...fonts(), null] } : {}),
    });
  const sheets = listStandardShapes();
  const move = (i: number, by: -1 | 1) => {
    setEditing(editing === i ? i + by : editing === i + by ? i : editing);
    const chain = [...item.chain];
    [chain[i], chain[i + by]] = [chain[i + by], chain[i]];
    if (!item.chainFonts) return onChange({ chain });
    const nextFonts = fonts();
    [nextFonts[i], nextFonts[i + by]] = [nextFonts[i + by], nextFonts[i]];
    onChange({ chain, chainFonts: nextFonts });
  };
  const removeStop = (i: number) => {
    setEditing(editing === i ? -1 : editing > i ? editing - 1 : editing);
    const chain = item.chain.filter((_, at) => at !== i);
    const nextFonts = item.chainFonts ? fonts().filter((_, at) => at !== i) : undefined;
    onChange({ chain, chainFonts: nextFonts });
  };
  const setStopFont = (i: number, font?: FontSpec) => {
    const nextFonts = fonts();
    nextFonts[i] = font ?? null;
    onChange({ chainFonts: nextFonts });
  };
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="t-small text-ink-2">
          Stops ({item.chain.length}, progress 0..{Math.max(0, item.chain.length - 1)})
        </span>
        <Act
          onClick={() => {
            setEditing(-1);
            onChange({ chain: [...DEFAULT_CHAIN], chainFonts: undefined });
          }}
        >
          Reset sequence
        </Act>
      </div>
      <ol data-slot="chain-list" className="grid border-t border-rule">
        {item.chain.map((value, i) => (
          <li key={i} className="p-stop-item">
            <div className="p-stop">
              <button
                type="button"
                onClick={() => handle()?.stepTo(i)}
                className="min-h-8 min-w-0 flex-1 truncate text-left t-small font-medium text-ink"
              >
                {i}. {stopName(value)}
              </button>
              <Act
                aria-label={`Edit stop ${i + 1}`}
                aria-expanded={editing === i}
                aria-controls={editing === i ? `${id}-stop-${i}` : undefined}
                onClick={() => {
                  setEditing(editing === i ? -1 : i);
                  if (editing !== i) handle()?.stepTo(i);
                }}
              >
                {editing === i ? "Done" : "Edit"}
              </Act>
              <Act aria-label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</Act>
              <Act aria-label={`Move stop ${i + 1} down`} disabled={i === item.chain.length - 1} onClick={() => move(i, 1)}>↓</Act>
              <Act aria-label={`Remove stop ${i + 1}`} disabled={item.chain.length <= 2} onClick={() => removeStop(i)}>×</Act>
            </div>
            {editing === i && (
              <div id={`${id}-stop-${i}`}>
                <StopEditor
                  value={value}
                  font={item.chainFonts?.[i] ?? undefined}
                  onValue={(to) => onChange({ chain: item.chain.map((was, at) => (at === i ? to : was)) })}
                  onFont={(font) => setStopFont(i, font)}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-1.5">
        {sheets.slice(0, 4).map((s) => <Act key={s.id} onClick={() => add(`@${s.id}`)}>+ {s.label}</Act>)}
        {SAMPLES.map((s) => <Act key={s.name} onClick={() => add(s.svg)}>+ {s.name}</Act>)}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (next.trim()) add(next.trim());
          setNext("");
        }}
      >
        <input className="p-line" aria-label="New stop: words or emoji" placeholder="Words or emoji" value={next} onChange={(e) => setNext(e.target.value)} />
        <Act data-line="" onClick={(e) => e.currentTarget.form?.requestSubmit()}>Add</Act>
      </form>
      <EmojiRow onPick={(emoji) => add(emoji)} />
      <div className="grid gap-2">
        <textarea
          className="p-area"
          aria-label="Custom SVG stop"
          rows={3}
          spellCheck={false}
          placeholder="Paste <svg> markup to add to the sequence"
          value={customSvg}
          onChange={(e) => setCustomSvg(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Act
            data-line=""
            disabled={!customSvg.trim()}
            onClick={() => {
              const trimmed = customSvg.trim();
              if (!trimmed) return;
              add(trimmed);
              setCustomSvg("");
            }}
          >
            Add SVG
          </Act>
          <SvgFileButton label="Open SVG file" onOpen={(svg) => add(svg)} />
        </div>
      </div>
    </div>
  );
}

function StepsEditor({ item, printed, handle, onChange }: {
  item: Item;
  printed: Printed;
  handle: () => Handle | undefined;
  onChange: (change: Partial<Item>) => void;
}) {
  const steps = item.steps ?? [];
  const [selected, setSelected] = React.useState(0);
  const activeIndex = steps.length ? Math.min(selected, steps.length - 1) : -1;
  const active = activeIndex >= 0 ? steps[activeIndex] : undefined;
  const isChain = item.kind === "chain";
  const maxProgress = isChain ? Math.max(1, item.chain.length - 1) : 1;
  const moments = availableMoments(item);
  const baseScene = sceneOf(item, printed);
  const themeId = THEMES.find((t) => t.id === printed.id)?.id ?? DEFAULT_THEME;
  const colours = bookColours(themeId);

  const commitSteps = (next: FoldStep[], nextIndex = activeIndex) => {
    onChange({ steps: next.length ? next : undefined });
    setSelected(next.length ? Math.min(next.length - 1, Math.max(0, nextIndex)) : 0);
  };

  const addStep = (step: FoldStep) => {
    const next = [...steps, step];
    commitSteps(next, next.length - 1);
    handle()?.seek(stepProgress(item, step));
  };

  const replaceActive = (nextStep: FoldStep, seek = false) => {
    if (activeIndex < 0) return;
    const next = steps.map((s, i) => (i === activeIndex ? nextStep : s));
    commitSteps(next, activeIndex);
    if (seek) handle()?.seek(stepProgress(item, nextStep));
  };

  const setSceneKey = <K extends StyleKey>(key: K, value: StepStyle[K] | undefined) => {
    if (!active) return;
    const scene = { ...active.scene };
    if (value === undefined) delete scene[key];
    else scene[key] = value;
    const rest = { ...active };
    if (Object.keys(scene).length) rest.scene = scene;
    else delete rest.scene;
    replaceActive(rest);
  };

  const setViewKey = (key: "tilt" | "turn", value: number | undefined) => {
    if (!active) return;
    const view = { ...active.view };
    if (value === undefined) delete view[key];
    else view[key] = value;
    const rest = { ...active };
    if (Object.keys(view).length) rest.view = view;
    else delete rest.view;
    replaceActive(rest);
  };

  const describeStep = (step: FoldStep) => {
    if (typeof step.at === "number") {
      return maxProgress > 1 ? `At ${step.at.toFixed(2)} / ${maxProgress}` : `At ${Math.round(step.at * 100)}%`;
    }
    const base = MOMENT_NAMES[step.at];
    if (isChain && step.target !== undefined && item.chain[step.target] !== undefined) {
      return `${base} · ${stopName(item.chain[step.target])}`;
    }
    return base;
  };

  const whereOptions = ["position", ...moments] as const;
  const activeWhere = active ? (typeof active.at === "number" ? "position" : active.at) : "position";

  return (
    <div className="grid gap-3">
      <p className="t-small text-ink-2">Style any point of the fold. Settings blend between steps.</p>
      <div className="flex flex-wrap gap-1.5">
        <Act
          data-line=""
          onClick={() => {
            const current = handle()?.at().progress ?? 0;
            const at = Math.round(Math.min(maxProgress, Math.max(0, current)) * 100) / 100;
            addStep({ at });
          }}
        >
          At current point
        </Act>
        {moments.map((moment) => (
          <Act key={moment} onClick={() => addStep({ at: moment })}>
            + {MOMENT_NAMES[moment]}
          </Act>
        ))}
      </div>

      {steps.length > 0 && (
        <ol data-slot="steps-list" className="grid border-t border-rule">
          {steps.map((step, i) => (
            <li key={`${i}-${typeof step.at === "number" ? step.at : `${step.at}-${step.target ?? "all"}`}`} className="p-stop c-step-row" data-active={i === activeIndex ? "true" : undefined}>
              <button
                type="button"
                aria-current={i === activeIndex ? "true" : undefined}
                onClick={() => {
                  setSelected(i);
                  handle()?.seek(stepProgress(item, step));
                }}
                className="min-h-8 min-w-0 flex-1 truncate text-left t-small font-medium text-ink"
              >
                {i + 1}. {describeStep(step)}
              </button>
              <Act
                aria-label={`Remove step ${i + 1}`}
                onClick={() => commitSteps(steps.filter((_, at) => at !== i), i <= activeIndex ? activeIndex - 1 : activeIndex)}
              >
                ×
              </Act>
            </li>
          ))}
        </ol>
      )}

      {active && (
        <div className="c-step-editor">
          <Choice
            label="Where"
            value={activeWhere}
            options={whereOptions}
            name={(opt) => (opt === "position" ? "Position" : MOMENT_NAMES[opt])}
            onChange={(opt) => {
              const { scene, view } = active;
              const style = { ...(scene ? { scene } : {}), ...(view ? { view } : {}) };
              if (opt === "position") {
                const at = Math.round(stepProgress(item, active) * 100) / 100;
                replaceActive({ at, ...style }, true);
              } else {
                const target = typeof active.at !== "number" && isChain ? active.target : undefined;
                replaceActive({ at: opt, ...(target === undefined ? {} : { target }), ...style }, true);
              }
            }}
          />

          {typeof active.at === "number" ? (
            <Range
              label="Step position"
              min={0}
              max={maxProgress}
              step={0.01}
              value={active.at}
              onChange={(at) => {
                const rounded = Math.round(at * 100) / 100;
                replaceActive({ ...active, at: rounded }, true);
              }}
            />
          ) : isChain ? (
            <Choice
              label="Shape"
              value={active.target === undefined ? "all" : String(active.target)}
              options={["all", ...item.chain.map((_, i) => String(i))]}
              name={(opt) => (opt === "all" ? "All shapes" : `${opt}. ${stopName(item.chain[Number(opt)] ?? "")}`)}
              onChange={(opt) => {
                const next: FoldStep = {
                  at: active.at as Moment,
                  ...(opt === "all" ? {} : { target: Number(opt) }),
                  ...(active.scene ? { scene: active.scene } : {}),
                  ...(active.view ? { view: active.view } : {}),
                };
                replaceActive(next, true);
              }}
            />
          ) : null}

          <div className="grid gap-2">
            <div className="c-color-row">
              <span className="t-small text-ink-2">Front</span>
              <input
                type="color"
                aria-label="Step front colour"
                value={active.scene?.paper ?? baseScene.paper}
                onChange={(e) => setSceneKey("paper", e.target.value)}
              />
              {active.scene?.paper && (
                <Act onClick={() => setSceneKey("paper", undefined)}>Clear</Act>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {colours.map(({ name, hex }) => (
                <button
                  key={`front-${name}`}
                  type="button"
                  aria-label={`Step front: ${name}`}
                  aria-pressed={active.scene?.paper === hex}
                  title={name}
                  onClick={() => setSceneKey("paper", active.scene?.paper === hex ? undefined : hex)}
                  style={{ backgroundColor: hex }}
                  className="p-swatch target"
                />
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <div className="c-color-row">
              <span className="t-small text-ink-2">Back</span>
              <input
                type="color"
                aria-label="Step back colour"
                value={active.scene?.back ?? baseScene.back}
                onChange={(e) => setSceneKey("back", e.target.value)}
              />
              {active.scene?.back && (
                <Act onClick={() => setSceneKey("back", undefined)}>Clear</Act>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {colours.map(({ name, hex }) => (
                <button
                  key={`back-${name}`}
                  type="button"
                  aria-label={`Step back: ${name}`}
                  aria-pressed={active.scene?.back === hex}
                  title={name}
                  onClick={() => setSceneKey("back", active.scene?.back === hex ? undefined : hex)}
                  style={{ backgroundColor: hex }}
                  className="p-swatch target"
                />
              ))}
            </div>
          </div>

          <Range
            label="Step tilt"
            min={0}
            max={MAX_TILT}
            step={1}
            value={Math.round(active.view?.tilt ?? item.tilt)}
            onChange={(tilt) => setViewKey("tilt", tilt)}
          />
          <Range
            label="Step turn"
            min={-360}
            max={360}
            step={1}
            value={Math.round(active.view?.turn ?? item.turn)}
            onChange={(turn) => setViewKey("turn", turn)}
          />
          <Range
            label="Step shading"
            min={0}
            max={1}
            step={0.01}
            value={active.scene?.shading ?? baseScene.shading}
            onChange={(shading) => setSceneKey("shading", shading)}
          />
          <Range
            label="Step light"
            min={0}
            max={360}
            step={1}
            value={active.scene?.light ?? baseScene.light}
            onChange={(light) => setSceneKey("light", light)}
          />

          <FoldCollapsible defaultOpen={false} className="c-step-sub">
            <FoldCollapsibleTrigger className="c-fold-trigger">
              <span>More step settings</span>
              <span className="c-fold-mark" aria-hidden="true" />
            </FoldCollapsibleTrigger>
            <FoldCollapsibleContent>
              <div className="c-fold-body">
                {STEP_MORE_KEYS.map(({ key, label }) => {
                  const rule = STYLE_RULES.get(key);
                  if (!rule) return null;
                  const value = active.scene?.[key] ?? baseScene[key];
                  if (rule.type === "boolean") {
                    return (
                      <Toggle
                        key={key}
                        label={label}
                        checked={value === true}
                        onChange={(v) => setSceneKey(key, v as StepStyle[typeof key])}
                      />
                    );
                  }
                  const [min, max] = [rule.minimum!, rule.maximum!];
                  const step = rule.type === "integer" || max - min >= 20 ? 1 : max - min > 2 ? 0.1 : 0.01;
                  return (
                    <Range
                      key={key}
                      label={label}
                      min={min}
                      max={max}
                      step={step}
                      value={value as number}
                      onChange={(v) => setSceneKey(key, v as StepStyle[typeof key])}
                    />
                  );
                })}
              </div>
            </FoldCollapsibleContent>
          </FoldCollapsible>

          <Act
            data-line=""
            className="justify-self-start"
            disabled={!active.scene && !active.view}
            onClick={() => {
              const bare: FoldStep =
                typeof active.at === "number"
                  ? { at: active.at }
                  : active.target === undefined
                    ? { at: active.at }
                    : { at: active.at, target: active.target };
              replaceActive(bare);
            }}
          >
            Reset step settings
          </Act>
        </div>
      )}
    </div>
  );
}

const FOLD_NAMES: Record<Fold["kind"], string> = {
  pleat: "Pleat into a strip", turn: "Turn", wall: "Cross a gap", fold: "Fold",
};
const percent = (share: number) => `${Math.round(share * 100)}%`;
const moved = ({ start, length, usual }: Fold) =>
  Math.abs(start - usual.start) > 1e-6 || Math.abs(length - usual.length) > 1e-6;

/** Every fold of a shape in order: choose one to see its crease on the paper and to change when it happens. */
function FoldsEditor({ item, handle, chosen, onChoose, onChange }: {
  item: Item;
  handle: () => Handle | undefined;
  chosen: string | undefined;
  onChoose: (fold: string | undefined) => void;
  onChange: (change: Partial<Item>) => void;
}) {
  const last = item.kind === "chain" ? item.chain.length - 1 : 1;
  const [picked, setPicked] = React.useState(last);
  const target = Math.min(picked, last);
  const [{ ready, folds }, setList] = React.useState<{ ready: boolean; folds: Fold[] }>({ ready: false, folds: [] });
  const [draft, setDraft] = React.useState<FoldTiming>();
  const [said, setSaid] = React.useState("");
  const list = React.useRef<HTMLOListElement>(null);
  const handleRef = React.useRef(handle);
  // A fold moved in time takes the paper with it, once the paper is folded anew.
  const follow = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    handleRef.current = handle;
  });

  React.useEffect(() => {
    let stop: (() => void) | undefined;
    let frame = 0;
    const attach = () => {
      const current = handleRef.current();
      if (!current) {
        frame = requestAnimationFrame(attach);
        return;
      }
      stop = current.watchReport((now) => {
        const next = now ? current.folds(target) : [];
        setList({ ready: now, folds: next });
        const fold = now ? next.find((f) => f.id === follow.current) : undefined;
        if (!fold) return;
        follow.current = undefined;
        current.seek((fold.from + fold.to) / 2);
      });
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  }, [target, item.method, item.kind]);

  const index = folds.findIndex((fold) => fold.id === chosen);
  const active = index < 0 ? undefined : folds[index];
  const mark = active?.id;
  React.useEffect(() => {
    handleRef.current()?.mark(mark === undefined ? undefined : { target, fold: mark });
  }, [target, mark]);
  React.useEffect(() => () => handleRef.current()?.mark(undefined), []);

  // Scrolls the list alone, never the panel around it.
  React.useEffect(() => {
    const box = list.current;
    const row = box?.children[index] as HTMLElement | undefined;
    if (!box || !row) return;
    const [top, bottom] = [row.offsetTop - box.offsetTop, row.offsetTop - box.offsetTop + row.offsetHeight];
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [index]);

  const choose = (at: number, focus = false) => {
    const fold = folds[at];
    if (!fold) return;
    setDraft(undefined);
    setSaid("");
    onChoose(fold.id);
    handle()?.seek((fold.from + fold.to) / 2);
    if (focus) list.current?.querySelectorAll<HTMLButtonElement>("button")[at]?.focus({ preventScroll: true });
  };

  const setTimings = (timings: Record<string, FoldTiming>) => {
    const all = { ...item.folds };
    if (Object.keys(timings).length) all[target] = timings;
    else delete all[target];
    follow.current = chosen;
    onChange({ folds: Object.keys(all).length ? all : undefined });
  };
  const own = item.folds?.[target] ?? {};

  const place = (wanted: FoldTiming) => {
    if (!active) return;
    const got = handle()?.limit(target, active.id, wanted) ?? wanted;
    const timing = { start: Number(got.start.toFixed(6)), length: Number(got.length.toFixed(6)) };
    const held = Math.abs(got.start - wanted.start) > 0.005 || Math.abs(got.length - wanted.length) > 0.005;
    setDraft(undefined);
    setSaid(held ? "Held at the nearest timing that keeps the paper from running into itself." : "");
    setTimings({ ...own, [active.id]: timing });
  };
  const usual = () => {
    if (!active) return;
    const rest = { ...own };
    delete rest[active.id];
    setSaid("");
    setTimings(rest);
  };

  const shown = draft ?? active;
  const nameOf = (fold: Fold, i: number) =>
    `${i + 1}. ${fold.letter ? `${fold.letter}: ${FOLD_NAMES[fold.kind].toLowerCase()}` : FOLD_NAMES[fold.kind]}`;

  return (
    <div className="grid gap-3">
      {item.kind === "chain" && (
        <Choice
          label="Folds of"
          value={String(target)}
          options={item.chain.map((_, i) => String(i))}
          name={(opt) => `${Number(opt) + 1}. ${stopName(item.chain[Number(opt)] ?? "")}`}
          onChange={(opt) => {
            setPicked(Number(opt));
            setDraft(undefined);
            setSaid("");
            onChoose(undefined);
          }}
        />
      )}
      {!folds.length ? (
        <p className="t-small text-ink-2" aria-live="polite">
          {!ready
            ? WORKING
            : isWords(item) || item.morphMode === "cut"
              ? "This paper folds all at once. Choose Uncut paper to set each fold."
              : "This shape has no separate folds."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Act data-line="" disabled={index === 0} onClick={() => choose(index < 0 ? 0 : index - 1)}>Previous fold</Act>
            <Act data-line="" disabled={index === folds.length - 1} onClick={() => choose(index + 1)}>Next fold</Act>
            <span className="t-small text-ink-2">{index < 0 ? `${folds.length} folds` : `${index + 1} of ${folds.length}`}</span>
          </div>
          <ol
            ref={list}
            data-slot="folds-list"
            aria-label="Folds in order"
            className="c-folds"
            onKeyDown={(e) => {
              const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: folds.length - 1 }[e.key];
              if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
              e.preventDefault();
              e.stopPropagation();
              choose(Math.min(folds.length - 1, Math.max(0, to)), true);
            }}
          >
            {folds.map((fold, i) => {
              const at = i === index && shown ? shown : fold;
              return (
                <li key={fold.id}>
                  <button
                    type="button"
                    className="c-fold-row"
                    tabIndex={i === Math.max(0, index) ? 0 : -1}
                    aria-current={i === index ? "true" : undefined}
                    aria-label={`${nameOf(fold, i)}, ${percent(at.start)} to ${percent(at.start + at.length)}${moved(fold) ? ", changed" : ""}`}
                    onClick={() => choose(i)}
                  >
                    <span className="truncate">{nameOf(fold, i)}{moved(fold) ? " *" : ""}</span>
                    <span className="c-fold-track" aria-hidden="true">
                      <span style={{ left: percent(at.start), width: percent(at.length) }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {active && shown && (
            <div className="c-step-editor">
              <Range
                label="Starts at" min={0} max={0.98} step={0.01} value={shown.start}
                onChange={(start) => setDraft({ start, length: Math.min(shown.length, 1 - start) })}
                onRelease={(start) => place({ start, length: Math.min(active.length, 1 - start) })}
              />
              <Range
                label="Lasts" min={0.02} max={1} step={0.01} value={shown.length}
                onChange={(length) => setDraft({ start: Math.min(shown.start, 1 - length), length })}
                onRelease={(length) => place({ start: Math.min(active.start, 1 - length), length })}
              />
              <p role="status" className="t-small text-ink-2">{said}</p>
              <div className="flex flex-wrap gap-2">
                <Act data-line="" disabled={!own[active.id]} onClick={usual}>Usual timing</Act>
              </div>
            </div>
          )}
          {Object.keys(own).length > 0 && (
            <div>
              <Act data-line="" onClick={() => { setSaid(""); setTimings({}); }}>Reset every fold</Act>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function FoldSettings({ active = true, item, printed, handle, recorder, onChange, onDuplicate, onDelete }: {
  active?: boolean;
  item: Item;
  printed: Printed;
  handle: () => Handle | undefined;
  recorder?: PieceRecorder;
  onChange: (change: Partial<Item>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const id = React.useId();
  const text = item.kind === "text";
  const plain = isWords(item);
  const fullScene = sceneOf(item, printed);
  const scene = fullScene as unknown as Record<string, unknown>;
  const effective = effectiveStyleParams(item, fullScene);
  const restyle = (key: string, value: unknown) => onChange({ style: { ...item.style, [key]: value } });
  const renderStyleKeys = (keys: readonly string[]) =>
    keys
      .filter((key) => effective.has(key))
      .map((key) => {
        const rule = STYLE_RULES.get(key);
        if (!rule) return null;
        const label = NAMES[key] ?? words(key);
        const value = scene[key];
        if (rule.type === "boolean") return <Toggle key={key} label={label} checked={value === true} onChange={(v) => restyle(key, v)} />;
        if (rule.enum)
          return <Choice key={key} label={label} value={value as string} options={rule.enum.filter((o) => o !== "custom")} onChange={(v) => restyle(key, v)} />;
        const [min, max] = [rule.minimum!, rule.maximum!];
        const step = rule.type === "integer" || max - min >= 20 ? 1 : max - min > 2 ? 0.1 : 0.01;
        return <Range key={key} label={label} min={min} max={max} step={step} value={value as number} onChange={(v) => restyle(key, v)} />;
      });
  const handleRef = React.useRef(handle);
  React.useLayoutEffect(() => {
    handleRef.current = handle;
  }, [handle]);
  const [chosen, setChosen] = React.useState<string>();
  const [meta, setMeta] = React.useState<{ ready: boolean; report: ChainReport | undefined }>(() => ({
    ready: handle()?.ready() ?? plain,
    report: handle()?.report(),
  }));

  React.useEffect(() => {
    let stopWatch: (() => void) | undefined;
    let frame = 0;
    const attach = () => {
      const current = handleRef.current();
      if (current) {
        stopWatch = current.watchReport((ready, report) => setMeta({ ready, report }));
      } else {
        frame = requestAnimationFrame(attach);
      }
    };
    attach();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      stopWatch?.();
    };
  }, [item.id, item.kind, item.method]);

  const subscribeFold = React.useCallback(
    (wake: () => void) => {
      let stopWatch: (() => void) | undefined;
      let stopReport: (() => void) | undefined;
      let frame = 0;
      const attach = () => {
        frame = 0;
        const current = handleRef.current();
        if (current) {
          stopWatch = current.watch(() => wake());
          stopReport = current.watchReport(() => wake());
        } else {
          frame = requestAnimationFrame(attach);
        }
      };
      attach();
      return () => {
        if (frame) cancelAnimationFrame(frame);
        stopWatch?.();
        stopReport?.();
      };
    },
    // Re-attach when the item swaps between text/shape/sequence or changes identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.kind, item.method, item.chain.length],
  );

  const applyPresetChoice = (preset: (typeof PRESETS)[number]["scene"]) => {
    handle()?.replay();
    onChange(presetChange(item, preset));
  };
  const starts = effectiveStarts(item);
  const scrollPreviewRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (scrollPreviewRef.current) scrollPreviewRef.current.scrollTop = 0;
  }, [item.id, starts]);
  const pickStarts = (next: Starts) => {
    onChange({ starts: next });
    if (next === "load") handle()?.replay();
    else handle()?.seek(0);
    if (scrollPreviewRef.current) scrollPreviewRef.current.scrollTop = 0;
  };
  const onScrollPreview = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const span = el.scrollHeight - el.clientHeight;
    const ratio = span > 0 ? Math.min(1, Math.max(0, el.scrollTop / span)) : 0;
    const max = handle()?.at().max ?? (item.kind === "chain" ? Math.max(1, item.chain.length - 1) : 1);
    const raw = ratio * max;
    const reduced = Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    handle()?.seek(reduced ? Math.round(raw) : raw);
  };
  const drawn = React.useDeferredValue(plain && item.kind === "shape" && item.shape.trimStart().startsWith("<") ? item.shape : "");
  const unread = React.useMemo(() => (drawn ? drawingRegions({ svg: drawn }).warnings : []), [drawn]);
  const warnings = plain ? unread : meta.ready ? (meta.report?.warnings ?? []) : [];

  return (
    <>
      <Group title={text ? "Text" : item.kind === "shape" ? "Shape" : "Sequence"}>
        <div className="flex flex-wrap gap-2">
          <Act data-line="" onClick={() => handle()?.play()}>Play</Act>
          <Act data-line="" onClick={() => handle()?.toggle()}>
            <FoldWord read={() => handle()?.at()} subscribe={subscribeFold} />
          </Act>
          <Act data-line="" onClick={onDuplicate}>Duplicate</Act>
          <Act data-line="" onClick={onDelete}>Delete</Act>
        </div>
        <Scrub item={item} handle={handle} />
        {text && (
          <>
            <label htmlFor={id} className="t-small text-ink-2">Text</label>
            <input id={id} className="p-line" value={item.text} maxLength={24} autoComplete="off" onChange={(e) => onChange({ text: e.target.value })} />
            <EmojiRow
              onPick={(emoji) => {
                const next = item.text.trimEnd() + emoji;
                if (next.length <= 24) onChange({ text: next });
              }}
            />
            <FontPicker id={`${id}-font`} value={item.font} onChange={(font) => onChange(fontChange(item, font))} />
            {item.font && (
              <Toggle label="Simplified" checked={isSimplified(item)} onChange={(on) => onChange(simplifiedChange(on))} />
            )}
          </>
        )}
        {item.kind === "shape" && (
          <>
            <ul aria-label="Shapes" className="flex flex-wrap gap-1.5">
              {SAMPLES.map((s) => (
                <li key={s.name}>
                  <Slip on={item.shape === s.svg} onClick={() => onChange({ shape: s.svg })}>{s.name}</Slip>
                </li>
              ))}
            </ul>
            <SvgFileButton onOpen={(shape) => onChange({ shape })} />
            <EmojiRow onPick={(shape) => onChange({ shape })} />
            <label htmlFor={id} className="t-small text-ink-2">SVG markup or an emoji</label>
            <textarea id={id} className="p-area" rows={4} spellCheck={false} value={item.shape} onChange={(e) => onChange({ shape: e.target.value })} />
            <div aria-live="polite" className="grid gap-1.5 t-small text-ink-2">
              {meta.ready ? (
                meta.report && !plain ? <p>{describeChain(meta.report, true)}</p> : null
              ) : (
                <p>{WORKING}</p>
              )}
              {warnings.length ? (
                <ul data-slot="svg-warnings" className="grid gap-1 border-l-2 border-rule-strong pl-3 text-ink">
                  {warnings.map((warning) => <li key={warning}>{warning}.</li>)}
                </ul>
              ) : null}
            </div>
          </>
        )}
        {item.kind === "chain" && (
          <>
            <Stops item={item} handle={handle} onChange={onChange} />
            <div aria-live="polite" className="grid gap-1.5 t-small text-ink-2">
              {meta.ready ? (
                meta.report ? <p>{describeChain(meta.report, false)}</p> : null
              ) : (
                <p>{WORKING}</p>
              )}
              {warnings.length ? (
                <ul data-slot="svg-warnings" className="grid gap-1 border-l-2 border-rule-strong pl-3 text-ink">
                  {warnings.map((warning) => <li key={warning}>{warning}.</li>)}
                </ul>
              ) : null}
            </div>
          </>
        )}
        <Choice
          label="Made from"
          value={plain ? (item.method as "strip" | "sheet") : item.morphMode}
          options={item.kind === "chain" ? (["fold", "cut"] as const) : (["strip", "sheet", "fold", "cut"] as const)}
          name={(way) => WAYS[way]}
          onChange={(way) => onChange(way === "fold" || way === "cut" ? { method: "morph", morphMode: way } : { method: way })}
        />
        <p className="t-small text-ink-2">{WAY_NOTES[plain ? (item.method as "strip" | "sheet") : item.morphMode]}</p>
        {plain && item.kind === "shape" && (
          <Toggle label="Keep the drawing's colours" checked={item.preserveColors} onChange={(preserveColors) => onChange({ preserveColors })} />
        )}
        {!plain && (
          <>
            {(text || item.kind === "chain") && (
              <Toggle label="A sheet for every letter" checked={Boolean(item.perLetter)} onChange={(perLetter) => onChange({ perLetter })} />
            )}
            <Choice
              label="Start sheet"
              value={item.startShape}
              options={listStandardShapes().map((s) => s.id)}
              name={(shape) => listStandardShapes().find((s) => s.id === shape)!.label}
              onChange={(startShape) => onChange({ startShape })}
            />
            <Choice
              label="Starts"
              value={starts}
              options={STARTS}
              name={(opt) => START_NAMES[opt]}
              onChange={pickStarts}
            />
            {starts === "scroll" && (
              <div
                ref={scrollPreviewRef}
                role="region"
                aria-label="Scroll preview"
                tabIndex={0}
                className="c-scroll-preview"
                onScroll={onScrollPreview}
              >
                <div className="c-scroll-track">
                  <span className="t-small text-ink-2">Scroll here to fold</span>
                  <span className="t-small text-ink-2">Folded</span>
                </div>
              </div>
            )}
          </>
        )}
      </Group>
      <CollapsibleGroup title="Presets" defaultOpen>
        <ul className="flex flex-wrap gap-1.5">
          {PRESETS.map(({ name, scene: preset }) => (
            <li key={name}>
              <Act onClick={() => applyPresetChoice(preset)}>{name}</Act>
            </li>
          ))}
        </ul>
      </CollapsibleGroup>
      <CollapsibleGroup title="Paper" defaultOpen>
        <Toggle
          label="Its own colours"
          checked={Boolean(item.colours)}
          onChange={(own) => onChange({ colours: own ? { face: printed.face, back: printed.back } : undefined })}
        />
        {item.colours && (["face", "back"] as const).map((side) => (
          <label key={side} className="p-range">
            <span>{side === "face" ? "Front" : "Back"}</span>
            <input type="color" value={item.colours![side]} onChange={(e) => onChange({ colours: { ...item.colours!, [side]: e.target.value } })} />
          </label>
        ))}
        <Range label="Width" min={SIZE.min} max={SIZE.max} step={1} value={Math.round(item.w)} onChange={(w) => onChange({ w })} />
        <Range label="Height" min={SIZE.min} max={SIZE.max} step={1} value={Math.round(item.h)} onChange={(h) => onChange({ h })} />
        {renderStyleKeys(PAPER_KEYS)}
        <Act data-line="" disabled={!Object.keys(item.style).length} onClick={() => onChange({ style: {} })}>Reset the paper</Act>
      </CollapsibleGroup>
      <CollapsibleGroup title="Light">
        {renderStyleKeys(LIGHT_KEYS)}
      </CollapsibleGroup>
      <CollapsibleGroup title="Motion">
        {renderStyleKeys(MOTION_KEYS)}
      </CollapsibleGroup>
      {!plain && (
        <CollapsibleGroup title="View">
          <Range label="Tilt" min={0} max={MAX_TILT} step={1} value={Math.round(item.tilt)} onChange={(tilt) => onChange({ tilt })} />
          <Range label="Turn" min={-180} max={180} step={1} value={Math.round(item.turn)} onChange={(turn) => onChange({ turn })} />
          <div className="flex flex-wrap items-center gap-2">
            <Toggle label="Drag to look around" checked={Boolean(item.orbit)} onChange={(orbit) => onChange({ orbit })} />
            <Act
              data-line=""
              disabled={Math.round(item.tilt) === 0 && Math.round(item.turn) === 0}
              onClick={() => onChange({ tilt: 0, turn: 0 })}
            >
              Straight above
            </Act>
          </div>
          {item.morphMode === "fold" && (
            <Toggle label="On a table" checked={item.table} onChange={(table) => onChange({ table })} />
          )}
        </CollapsibleGroup>
      )}
      <CollapsibleGroup title="Folds" onOpenChange={(open) => { if (!open) setChosen(undefined); }}>
        <FoldsEditor item={item} handle={handle} chosen={chosen} onChoose={setChosen} onChange={onChange} />
      </CollapsibleGroup>
      {!plain && (
        <CollapsibleGroup title="Steps">
          <StepsEditor item={item} printed={printed} handle={handle} onChange={onChange} />
        </CollapsibleGroup>
      )}
      {!plain && (
        <CollapsibleGroup title="Detail">
          <Toggle label="Keep the drawing's colours" checked={item.preserveColors} onChange={(preserveColors) => onChange({ preserveColors })} />
          <Range label="Tolerance" min={0.0005} max={0.02} step={0.0005} value={item.tolerance} onChange={(tolerance) => onChange({ tolerance })} />
          <Range label="Most panels" min={8} max={600} step={1} value={item.maxPanels} onChange={(maxPanels) => onChange({ maxPanels })} />
          {item.kind === "shape" && <DecompositionReport markup={item.shape} />}
        </CollapsibleGroup>
      )}
      <CollapsibleGroup title="Take it with you" defaultOpen>
        <Copy
          label="This piece"
          sources={[
            { name: "React", code: () => itemConfig(item, printed).react },
            { name: "JSON", code: () => itemConfig(item, printed).json },
          ]}
        />
        <Save
          active={active}
          canvas={() => {
            // A picture or video shows the paper alone, without the fold pointed out on it.
            handle()?.mark(undefined);
            setChosen(undefined);
            return handle()?.canvas ?? null;
          }}
          ready={meta.ready}
          player={() => handle()?.player() ?? null}
          recorder={recorder}
        />
      </CollapsibleGroup>
    </>
  );
}
