"use client";

import * as React from "react";
import Link from "next/link";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { OrigamiEngine, descriptor, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import { DEFAULT_THEME, THEMES, bookColours } from "@/lib/themes";
import { configJSON, reactSnippet } from "@/lib/playground-export";
import { DEFAULT, PRESETS } from "./presets";

const MAX = 24;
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
};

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

export function Playground() {
  const [settings, setSettings] = React.useState<Scene>(DEFAULT);
  const set = (changes: Partial<Scene>) => setSettings((s) => ({ ...s, ...changes }));
  const printed = usePrinted();

  const scene = React.useMemo<Scene>(
    () => ({ ...settings, paper: printed.face, back: printed.back }),
    [settings, printed],
  );

  const canvas = React.useRef<HTMLCanvasElement>(null);
  const engine = React.useRef<OrigamiEngine | null>(null);
  const scrub = React.useRef<HTMLInputElement>(null);
  const percent = React.useRef<HTMLOutputElement>(null);
  // The first unfold plays once; later rebuilds keep the paper where it is.
  const introduced = React.useRef(false);
  const sheet = scene.mode === "sheet";

  React.useEffect(() => {
    const el = canvas.current!;
    const previous = engine.current?.progress;
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene);
    e.onFrame = (values, progress, fade) => {
      draw(values, progress, fade);
      const shown = Math.min(1, Math.max(0, progress));
      if (shown === 1) introduced.current = true;
      if (scrub.current) scrub.current.value = String(shown);
      if (percent.current) percent.current.value = `${Math.round(shown * 100)}%`;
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
    engine.current = e;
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
  }, [scene]);

  const label = `The text ${settings.text}, folded from paper strips`;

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
        <div className="leaf leaf-1 flex flex-col justify-end lg:col-span-5 lg:min-h-[12rem]">
          <h1 className="t-title">Playground</h1>
        </div>
        <div className="leaf flex items-end lg:col-span-7">
          <p className="t-lead max-w-[44ch]">
            Type a word, shape the paper, copy the code. Choose a palette to change both faces of the paper.
          </p>
        </div>
        </div>

        {/* Sticky is bounded by its parent, so the stage and its controls live in their own frame and release before the export blocks. */}
        <div className="frame lg:grid-cols-12">
        <section
          aria-label="Preview"
          className="leaf sticky top-0 z-10 grid gap-3 bg-stage lg:top-[var(--seam)] lg:col-span-7 lg:row-span-6 lg:h-[min(44rem,calc(100svh-2*var(--seam)))] lg:grid-rows-[1fr_auto_auto] lg:self-start"
        >
          <div className="relative h-[clamp(9rem,26svh,20rem)] lg:h-auto lg:min-h-48">
            <canvas
              ref={canvas}
              role="img"
              aria-label={label}
              className="absolute inset-0 block size-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Action onClick={() => engine.current?.play()}>Play</Action>
            <Action onClick={() => engine.current?.reverse()}>Reverse</Action>
            <label className="flex min-w-40 flex-1 items-center gap-3 t-small text-ink-2">
              Progress
              <input
                ref={scrub}
                type="range"
                min={0}
                max={1}
                step={0.001}
                defaultValue={0}
                onInput={(event) => engine.current?.seek(+event.currentTarget.value)}
                className="min-h-6 w-full min-w-0 flex-1 accent-[var(--accent)]"
              />
              <output ref={percent} className="w-10 text-right tabular-nums text-ink">
                0%
              </output>
            </label>
          </div>
          <p className="t-small text-ink-2">Drag the paper sideways, or flick it. A tap toggles.</p>
        </section>

        <Group className="leaf-2 lg:col-span-5 lg:col-start-8" title="Printed in">
          <ThemeSwitch inline className="min-w-0" />
          <p className="t-small">
            {printed.name}. The palette sets the ground and both faces of the paper.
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

        <Group className="lg:col-span-5 lg:col-start-8" title="Text">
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
        </Group>

        <Group
          className="lg:col-span-5 lg:col-start-8"
          title="Start"
          note={sheet ? "Connection, start shape and order apply to strips." : undefined}
        >
          <fieldset disabled={sheet} className="grid gap-5 disabled:opacity-50">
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
            <Range label={settings.connection === "loose" ? "Panel stagger" : "Strip stagger"} value={settings.panelStagger} min={0} max={0.9} step={0.01} onChange={(panelStagger) => set({ panelStagger })} />
            <Range label="Envelope" unit="em" value={settings.envelope} min={0} max={40} step={1} scale={0.01} onChange={(envelope) => set({ envelope })} />
          </fieldset>
          <Choice
            label="Letter order"
            options={descriptor.params.order.enum.filter((o) => o !== "custom")}
            value={settings.order}
            onChange={(order) => set({ order })}
          />
          <Range label="Letter stagger" value={settings.stagger} min={0} max={0.95} step={0.01} onChange={(stagger) => set({ stagger })} />
        </Group>

        <Group className="lg:col-span-5 lg:col-start-8" title="Paper">
          <Choice
            label="Method"
            options={descriptor.params.mode.enum}
            names={{ strip: "Strips", sheet: "Sheet" }}
            value={settings.mode}
            onChange={(mode) => set({ mode, overlay: mode === "sheet" })}
          />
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

        <Group className="lg:col-span-5 lg:col-start-8" title="Spring">
          <Range label="Damping" value={settings.damping} min={0.1} max={1} step={0.01} onChange={(damping) => set({ damping })} />
          <Range label="Response" unit="s" value={settings.response} min={0.1} max={3} step={0.05} onChange={(response) => set({ response })} />
          <p className="t-small text-ink-2">At 1 the paper settles without bounce. Lower it for a flick that overshoots.</p>
        </Group>

        </div>

        <div className="frame lg:grid-cols-12">
        <Output id="config" title="Config" text={configJSON({ scene, theme: printed,  })} />
        <Output id="react" title="React" text={reactSnippet({ scene, theme: printed,  })} />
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
