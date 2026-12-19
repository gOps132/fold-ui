"use client";

import * as React from "react";
import Link from "next/link";
import { OrigamiEngine, descriptor, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import { reactSnippet, sceneJSON } from "@/registry/fold-ui/lib/fold-ui/origami/snippet";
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

export function Playground() {
  const [scene, setScene] = React.useState<Scene>(DEFAULT);
  const set = (changes: Partial<Scene>) => setScene((s) => ({ ...s, ...changes }));
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const engine = React.useRef<OrigamiEngine | null>(null);
  const scrub = React.useRef<HTMLInputElement>(null);
  const percent = React.useRef<HTMLOutputElement>(null);
  const sheet = scene.mode === "sheet";

  React.useEffect(() => {
    const el = canvas.current!;
    const previous = engine.current?.progress;
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene);
    e.onFrame = (values, progress, fade) => {
      draw(values, progress, fade);
      const shown = Math.min(1, Math.max(0, progress));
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
    if (previous === undefined) {
      e.seek(0);
      e.play();
    } else e.seek(previous);
    return () => {
      unbind();
      resize.disconnect();
      e.pause();
    };
  }, [scene]);

  return (
    <div className="min-h-svh bg-paper text-ink">
      <header className="border-b border-rule">
        <div className="wrap flex min-h-14 items-center justify-between gap-4">
          <Link href="/" className="target -ml-1 flex min-h-11 items-center px-1 font-semibold tracking-[-0.02em]">
            fold-ui
          </Link>
          <a
            href="#output"
            className="target flex min-h-11 items-center t-small text-ink-2 hover:text-ink"
          >
            Jump to code
          </a>
        </div>
      </header>

      <main className="wrap grid gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14 lg:py-12">
        <div className="grid min-w-0 content-start gap-8">
          <div className="grid gap-3">
            <h1 className="t-title">Playground</h1>
            <p className="t-lead max-w-[52ch] text-ink-2">
              Type a word, shape the paper, copy the code.
            </p>
          </div>

          <section aria-label="Preview" className="sticky top-0 z-10 -mx-[var(--gutter)] grid gap-3 bg-paper px-[var(--gutter)] py-3 lg:static lg:mx-0 lg:p-0">
            <div className=" bg-stage">
              <canvas
                ref={canvas}
                role="img"
                aria-label={`The text ${scene.text}, folded from paper strips`}
                className="block h-[clamp(10rem,30svh,24rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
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

          <Field label="Text" htmlFor="text">
            <input
              id="text"
              type="text"
              value={scene.text}
              maxLength={MAX}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => set({ text: event.target.value || " " })}
              className="min-h-11 w-full border border-rule-strong bg-sheet px-3 text-ink"
            />
          </Field>

          <Output scene={scene} />
        </div>

        <aside aria-label="Settings" className="grid min-w-0 content-start gap-8">
          <Group title="Presets">
            <ul className="flex flex-wrap gap-2">
              {PRESETS.map(({ name, scene: preset }) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => set({ ...preset, text: scene.text })}
                    className="press target min-h-9 border border-rule px-3.5 t-small hover:border-rule-strong"
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </Group>

          <Group title="Start" note={sheet ? "Connection, start shape and order apply to strips." : undefined}>
            <fieldset disabled={sheet} className="grid gap-5 disabled:opacity-50">
              <Choice
                label="Connection"
                options={descriptor.params.connection.enum}
                value={scene.connection}
                onChange={(connection) => set({ connection })}
              />
              <p className="t-small text-ink-2">
                {scene.connection === "loose"
                  ? "Panels travel on their own."
                  : scene.connection === "word"
                    ? "One strip runs through each word and folds along its creases."
                    : "Each letter is one strip, hinged along its creases."}
              </p>
              <Choice
                label="Start shape"
                options={descriptor.params.start.enum}
                value={scene.start}
                onChange={(start) => set({ start })}
              />
              <Choice
                label={scene.connection === "loose" ? "Panel order" : "Strip order"}
                options={descriptor.params.panelOrder.enum}
                value={scene.panelOrder}
                onChange={(panelOrder) => set({ panelOrder })}
              />
              <Range label={scene.connection === "loose" ? "Panel stagger" : "Strip stagger"} value={scene.panelStagger} min={0} max={0.9} step={0.01} onChange={(panelStagger) => set({ panelStagger })} />
              <Range label="Envelope" unit="em" value={scene.envelope} min={0} max={40} step={1} scale={0.01} onChange={(envelope) => set({ envelope })} />
            </fieldset>
            <Choice
              label="Letter order"
              options={descriptor.params.order.enum.filter((o) => o !== "custom")}
              value={scene.order}
              onChange={(order) => set({ order })}
            />
            <Range label="Letter stagger" value={scene.stagger} min={0} max={0.95} step={0.01} onChange={(stagger) => set({ stagger })} />
          </Group>

          <Group title="Paper">
            <div className="grid grid-cols-2 gap-4">
              <Swatch label="Front" value={scene.paper} onChange={(paper) => set({ paper })} />
              <Swatch label="Back" value={scene.back} onChange={(back) => set({ back })} />
            </div>
            <Choice
              label="Method"
              options={descriptor.params.mode.enum}
              names={{ strip: "Strips", sheet: "Sheet" }}
              value={scene.mode}
              onChange={(mode) => set({ mode, overlay: mode === "sheet" })}
            />
            <div className="grid gap-1">
              <Toggle label="Crease lines" checked={scene.lines} onChange={(lines) => set({ lines })} />
              <Toggle label="Crease map" checked={scene.overlay} onChange={(overlay) => set({ overlay })} />
            </div>
            <Range label="Fold angle" unit="°" value={scene.angle} min={90} max={180} step={1} onChange={(angle) => set({ angle })} />
          </Group>

          <Group title="Light">
            <Range label="Shading" value={scene.shading} min={0} max={1} step={0.01} onChange={(shading) => set({ shading })} />
            <Range label="Light direction" unit="°" value={scene.light} min={0} max={360} step={1} onChange={(light) => set({ light })} />
            <Range label="Ambient" value={scene.ambient} min={0} max={1} step={0.01} onChange={(ambient) => set({ ambient })} />
            <Range label="Valley shadow" value={scene.shadow} min={0} max={1} step={0.01} onChange={(shadow) => set({ shadow })} />
          </Group>

          <Group title="Spring">
            <Range label="Damping" value={scene.damping} min={0.1} max={1} step={0.01} onChange={(damping) => set({ damping })} />
            <Range label="Response" unit="s" value={scene.response} min={0.1} max={3} step={0.05} onChange={(response) => set({ response })} />
            <p className="t-small text-ink-2">At 1 the paper settles without bounce. Lower it for a flick that overshoots.</p>
          </Group>
        </aside>
      </main>
    </div>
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

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-rule pt-5">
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

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = React.useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="t-small text-ink-2">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="target size-11 shrink-0 cursor-pointer border border-rule-strong bg-sheet p-1"
        />
        <span className="t-small tabular-nums text-ink-2">{value}</span>
      </div>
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

function Output({ scene }: { scene: Scene }) {
  const json = React.useMemo(() => sceneJSON(scene), [scene]);
  const code = React.useMemo(() => reactSnippet(scene), [scene]);
  return (
    <section id="output" aria-label="Output" className="grid min-w-0 gap-8 scroll-mt-4 xl:grid-cols-2">
      <Block title="Config" text={json} />
      <Block title="React" text={code} />
    </section>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  const [result, setResult] = React.useState<{ text: string; ok: boolean } | null>(null);
  const state = result?.text !== text ? "idle" : result.ok ? "copied" : "failed";
  return (
    <div className="grid min-w-0 gap-3">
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
      <pre
        tabIndex={0}
        className="max-h-96 min-w-0 overflow-auto bg-stage p-4 font-mono text-[0.8125rem] leading-6"
      >
        <code>{text}</code>
      </pre>
    </div>
  );
}
