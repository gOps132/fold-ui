"use client";

import * as React from "react";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { FoldWord } from "@/components/fold-word";
import {
  FoldAlertDialog, FoldAlertDialogAction, FoldAlertDialogCancel, FoldAlertDialogContent, FoldAlertDialogDescription,
  FoldAlertDialogFooter, FoldAlertDialogHeader, FoldAlertDialogTitle, FoldAlertDialogTrigger,
} from "@/registry/fold-ui/fold-alert-dialog/fold-alert-dialog";
import {
  GROUNDS, HEART, STAR, SIZE, STYLE_PARAMS, isWords, itemConfig, sceneOf, sceneSnippet,
  type Board, type Colours, type Item,
} from "@/lib/playground-canvas";
import { download, savePicture } from "@/lib/save-fold";
import { listStandardShapes } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { MAX_TILT } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { EmojiRow, FontPicker } from "./editor/fonts";
import { Act, Slip, Toggle } from "./editor/parts";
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
/** The settings a shape or a chain answers to. The rest only shape lettering. */
const PAPER = new Set([
  "shading", "light", "ambient", "shadow", "lines", "lineWidth", "overlay", "angle",
  "thickness", "grain", "damping", "response", "stagger",
]);
/** Every way a line of text can fold, as one choice. */
const WAYS = { strip: "Strips", sheet: "Sheet", fold: "Uncut paper", cut: "Cut paper" } as const;
const GROUND_NAMES = { washi: "Textured", sheet: "Plain", stage: "Tinted" } as const;
const SHAPES = [{ name: "Star", svg: STAR }, { name: "Heart", svg: HEART }];

const words = (value: string) => value.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

function Range({ label, min, max, step, value, onChange }: {
  label: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void;
}) {
  const id = React.useId();
  return (
    <div className="p-range">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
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
          <li>Tap a piece to set it and fold it.</li>
          <li>Drag it to move it, or its corner to size it.</li>
          <li>Drag the sheet to pan. Pinch to zoom.</li>
        </ul>
        <div className="grid gap-1.5">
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

function Stops({ item, onChange }: { item: Item; onChange: (change: Partial<Item>) => void }) {
  const [next, setNext] = React.useState("");
  const add = (value: string) => onChange({ chain: [...item.chain, value] });
  const sheets = listStandardShapes();
  const name = (value: string) =>
    value.trimStart().startsWith("<") ? (SHAPES.find((s) => s.svg === value)?.name ?? "Drawing")
      : (sheets.find((s) => `@${s.id}` === value)?.label ?? value);
  const move = (i: number, by: -1 | 1) => {
    const chain = [...item.chain];
    [chain[i], chain[i + by]] = [chain[i + by], chain[i]];
    onChange({ chain });
  };
  return (
    <div className="grid gap-2">
      <ol className="grid">
        {item.chain.map((value, i) => (
          <li key={`${i}-${value}`} className="p-stop">
            <span className="min-w-0 flex-1 truncate">{name(value)}</span>
            <Act aria-label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</Act>
            <Act aria-label={`Move stop ${i + 1} down`} disabled={i === item.chain.length - 1} onClick={() => move(i, 1)}>↓</Act>
            <Act aria-label={`Remove stop ${i + 1}`} disabled={item.chain.length <= 2} onClick={() => onChange({ chain: item.chain.filter((_, at) => at !== i) })}>×</Act>
          </li>
        ))}
      </ol>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (next.trim()) add(next.trim());
          setNext("");
        }}
      >
        <input className="p-line" aria-label="New stop: words, emoji or SVG" placeholder="Words, emoji or SVG" value={next} onChange={(e) => setNext(e.target.value)} />
        <Act data-line="" onClick={(e) => e.currentTarget.form?.requestSubmit()}>Add</Act>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {SHAPES.map((s) => <Act key={s.name} onClick={() => add(s.svg)}>Add {s.name}</Act>)}
        {sheets.slice(0, 4).map((s) => <Act key={s.id} onClick={() => add(`@${s.id}`)}>Add {s.label}</Act>)}
      </div>
    </div>
  );
}

export function FoldSettings({ item, printed, handle, onChange, onDuplicate, onDelete }: {
  item: Item;
  printed: Printed;
  handle: () => Handle | undefined;
  onChange: (change: Partial<Item>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const id = React.useId();
  const [said, say] = React.useState("");
  const text = item.kind === "text";
  const plain = isWords(item);
  const scene = sceneOf(item, printed) as unknown as Record<string, unknown>;
  const restyle = (key: string, value: unknown) => onChange({ style: { ...item.style, [key]: value } });
  const picture = async () => {
    const now = handle();
    if (!now) return;
    try {
      download(await savePicture(now.canvas, now.repaint), "fold.png");
      say("Picture saved.");
    } catch {
      say("This browser could not make the picture.");
    }
  };

  return (
    <>
      <Group title={text ? "Text" : item.kind === "shape" ? "Shape" : "Sequence"}>
        <div className="flex flex-wrap gap-2">
          <Act data-line="" onClick={() => handle()?.toggle()}>
            <FoldWord read={() => handle()?.at()} />
          </Act>
          <Act data-line="" onClick={onDuplicate}>Duplicate</Act>
          <Act data-line="" onClick={onDelete}>Delete</Act>
        </div>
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
            <FontPicker id={`${id}-font`} value={item.font} onChange={(font) => onChange({ font })} />
            <Choice
              label="Made from"
              value={item.method === "morph" ? item.morphMode : item.method}
              options={item.font ? (["fold", "cut"] as const) : (["strip", "sheet", "fold", "cut"] as const)}
              name={(way) => WAYS[way]}
              onChange={(way) => onChange(way === "fold" || way === "cut" ? { method: "morph", morphMode: way } : { method: way })}
            />
          </>
        )}
        {item.kind === "shape" && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {SHAPES.map((s) => <Slip key={s.name} on={item.shape === s.svg} onClick={() => onChange({ shape: s.svg })}>{s.name}</Slip>)}
            </div>
            <EmojiRow onPick={(shape) => onChange({ shape })} />
            <label htmlFor={id} className="t-small text-ink-2">SVG markup or an emoji</label>
            <textarea id={id} className="p-area" rows={4} spellCheck={false} value={item.shape} onChange={(e) => onChange({ shape: e.target.value })} />
          </>
        )}
        {item.kind === "chain" && <Stops item={item} onChange={onChange} />}
        {!plain && (
          <>
            {!text && <Choice label="Made from" value={item.morphMode} options={["fold", "cut"] as const} name={(way) => WAYS[way]} onChange={(morphMode) => onChange({ morphMode })} />}
            <Choice
              label="Start sheet"
              value={item.startShape}
              options={listStandardShapes().map((s) => s.id)}
              name={(shape) => listStandardShapes().find((s) => s.id === shape)!.label}
              onChange={(startShape) => onChange({ startShape })}
            />
            <Toggle label="On a table" checked={item.table} onChange={(table) => onChange({ table })} />
            <Toggle label="Keep the drawing's colours" checked={item.preserveColors} onChange={(preserveColors) => onChange({ preserveColors })} />
            <Range label="Tolerance" min={0.0005} max={0.02} step={0.0005} value={item.tolerance} onChange={(tolerance) => onChange({ tolerance })} />
            <Range label="Most panels" min={8} max={600} step={1} value={item.maxPanels} onChange={(maxPanels) => onChange({ maxPanels })} />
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
          </>
        )}
      </Group>
      <Group title="Paper">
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
        {STYLE_PARAMS.filter(([key]) => plain || PAPER.has(key)).map(([key, rule]) => {
          const label = NAMES[key] ?? words(key);
          const value = scene[key];
          if (rule.type === "boolean") return <Toggle key={key} label={label} checked={value === true} onChange={(v) => restyle(key, v)} />;
          if (rule.enum)
            return <Choice key={key} label={label} value={value as string} options={rule.enum.filter((o) => o !== "custom")} onChange={(v) => restyle(key, v)} />;
          const [min, max] = [rule.minimum!, rule.maximum!];
          const step = rule.type === "integer" || max - min >= 20 ? 1 : max - min > 2 ? 0.1 : 0.01;
          if (key === "seed") return null;
          return <Range key={key} label={label} min={min} max={max} step={step} value={value as number} onChange={(v) => restyle(key, v)} />;
        })}
        <Act data-line="" disabled={!Object.keys(item.style).length} onClick={() => onChange({ style: {} })}>Reset the paper</Act>
      </Group>
      <Group title="Take it with you">
        <Copy
          label="This piece"
          sources={[
            { name: "React", code: () => itemConfig(item, printed).react },
            { name: "JSON", code: () => itemConfig(item, printed).json },
          ]}
        />
        <Act data-line="" onClick={picture}>Save picture</Act>
        <p role="status" className="t-small min-h-[1.45em] text-ink-2">{said}</p>
      </Group>
    </>
  );
}
