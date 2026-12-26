/**
 * The playground canvas as data: the folds on it, where they sit and how the window looks at them.
 * Everything here is pure, so it can be saved, copied out and tested without a page.
 */
import { presets, schema, type MorphMode, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { FoldTiming } from "@/registry/fold-ui/lib/fold-ui/origami/fold-timing";
import type { FontSpec } from "@/registry/fold-ui/lib/fold-ui/origami/glyph";
import { lanesOf } from "@/registry/fold-ui/lib/fold-ui/origami/letters";
import {
  listStandardShapes, standardTarget, svgTarget, textTarget, type OrigamiTarget, type StandardShapeId,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import type { OrigamiOptions } from "@/registry/fold-ui/lib/fold-ui/origami/sdk";
import {
  STYLE, momentsOf, usable, type FoldStep, type Moment, type StepStyle, type StyleKey,
} from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { DEFAULT_FIDELITY } from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import { MAX_TILT } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { configJSON, customFidelity, reactSnippet, type Printed } from "./playground-export";

export type Kind = "text" | "shape" | "chain";
/** How a piece folds: from strips, from printed sheets, or as one shape through the SDK. A sequence is always the last. */
export type Method = "strip" | "sheet" | "morph";
export type Starts = "press" | "load" | "scroll";
export type Colours = { face: string; back: string };
export type Ground = "washi" | "sheet" | "stage";
export type View = { x: number; y: number; zoom: number };

export type Item = {
  id: string;
  kind: Kind;
  /** Place and size on the sheet, in pixels at 100%. */
  x: number; y: number; w: number; h: number;
  /** The words of a text fold. */
  text: string;
  font?: FontSpec;
  method: Method;
  /** Uncut and cut paper: every letter from its own sheet, instead of the whole word from one. */
  perLetter?: boolean;
  /** What a shape folds into: SVG markup, or a character such as an emoji. */
  shape: string;
  /** The stops of a chain: SVG markup, "@" and a sheet shape, or words. */
  chain: string[];
  /** Optional font for each word stop in `chain`, aligned by index. */
  chainFonts?: (FontSpec | null)[];
  startShape: StandardShapeId;
  morphMode: MorphMode;
  table: boolean;
  preserveColors: boolean;
  tolerance: number;
  maxPanels: number;
  /** Style settings that differ from the start. */
  style: Partial<Scene>;
  /** Its own two faces, instead of the palette's. */
  colours?: Colours;
  tilt: number;
  turn: number;
  /** Dragging the selected piece looks around it instead of moving it. */
  orbit?: boolean;
  /** Style and view overrides at named moments or exact progress points of the fold. */
  steps?: FoldStep[];
  /** When folds happen that were moved by hand: by place in `targetsOf`, then by the fold's id. */
  folds?: Record<string, Record<string, FoldTiming>>;
  /** What starts the piece in exported code and preview: press, load or scroll. */
  starts?: Starts;
};

/** Version 1 folded shapes only through the SDK, and words there letter by letter. */
export type Board = { version: 2; ground: Ground; view: View; items: Item[] };

export const ZOOM = { min: 0.25, max: 4 } as const;
export const SIZE = { min: 80, max: 1600 } as const;
export const GROUNDS: readonly Ground[] = ["washi", "sheet", "stage"];
export const STARTS: readonly Starts[] = ["press", "load", "scroll"];
export const STAR = `<svg viewBox="0 0 100 100"><path d="M50 8 L60.3 39.8 L93.7 39.8 L66.7 59.4 L77 91.2 L50 71.6 L23 91.2 L33.3 59.4 L6.3 39.8 L39.7 39.8 Z"/></svg>`;
export const HEART = `<svg viewBox="0 0 100 100"><path fill="#b83232" d="M50 88 C22 68 8 52 8 34 C8 20 19 10 32 10 C40 10 46 14 50 21 C54 14 60 10 68 10 C81 10 92 20 92 34 C92 52 78 68 50 88 Z"/></svg>`;
export const SAMPLES = [
  { name: "Star", svg: STAR },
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
  { name: "Heart", svg: HEART },
] as const;
export const DEFAULT_CHAIN: readonly string[] = ["@square", HEART, "A"];

const SIZES: Record<Kind, { w: number; h: number }> = {
  text: { w: 360, h: 160 },
  shape: { w: 240, h: 240 },
  chain: { w: 240, h: 240 },
};

const BASE: Scene = { ...presets.crisp, stagger: 0.22 };

export const emptyBoard = (): Board => ({ version: 2, ground: "washi", view: { x: 0, y: 0, zoom: 1 }, items: [] });

const between = (value: unknown, min: number, max: number, or: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : or;

/** Ids only have to differ within one board. */
const nextId = (items: readonly Item[]) =>
  `fold-${items.reduce((top, item) => Math.max(top, Number(item.id.slice(5)) || 0), 0) + 1}`;

const fresh = (id: string, kind: Kind): Item => ({
  id,
  kind,
  x: 0,
  y: 0,
  ...SIZES[kind],
  text: "Fold",
  method: kind === "text" ? "strip" : "morph",
  shape: STAR,
  chain: [...DEFAULT_CHAIN],
  startShape: kind === "text" ? "strip" : "square",
  morphMode: "fold",
  table: false,
  preserveColors: false,
  tolerance: DEFAULT_FIDELITY.tolerance,
  maxPanels: DEFAULT_FIDELITY.maxPanels,
  style: {},
  tilt: 0,
  turn: 0,
});

type Point = { x: number; y: number };
/** A part of the sheet, in pixels at 100%. */
export type Room = { left: number; top: number; right: number; bottom: number };

/**
 * The middle for a new fold: the point nearest to `at`, ring by ring, where it covers no other. A point
 * inside `room` wins over a nearer one outside it.
 */
function clearSpot(items: Item[], size: { w: number; h: number }, at: Point, room?: Room): Point {
  const gap = 24;
  const free = ({ x, y }: Point) =>
    items.every((o) =>
      x + size.w / 2 + gap <= o.x || o.x + o.w + gap <= x - size.w / 2 ||
      y + size.h / 2 + gap <= o.y || o.y + o.h + gap <= y - size.h / 2,
    );
  const inside = ({ x, y }: Point) =>
    !room ||
    (x - size.w / 2 >= room.left && x + size.w / 2 <= room.right &&
      y - size.h / 2 >= room.top && y + size.h / 2 <= room.bottom);
  // The point of the room nearest to `at` is where to look from, when `at` is too close to its edge.
  const within = (v: number, from: number, to: number) =>
    from > to ? (from + to) / 2 : Math.min(to, Math.max(from, v));
  const from = room
    ? {
        x: within(at.x, room.left + size.w / 2, room.right - size.w / 2),
        y: within(at.y, room.top + size.h / 2, room.bottom - size.h / 2),
      }
    : at;
  let outside: Point | undefined;
  for (let ring = 0; ring <= 12; ring++) {
    const spots: Point[] = [];
    for (let i = -ring; i <= ring; i++)
      for (let j = -ring; j <= ring; j++)
        if (Math.max(Math.abs(i), Math.abs(j)) === ring)
          spots.push({ x: from.x + (i * (size.w + gap)) / 2, y: from.y + (j * (size.h + gap)) / 2 });
    spots.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    const open = spots.filter(free);
    const spot = open.find(inside);
    if (spot) return spot;
    outside ??= open[0];
  }
  return outside ?? from;
}

export function addItem(board: Board, kind: Kind, at: Point, room?: Room): Board {
  const item = fresh(nextId(board.items), kind);
  const spot = clearSpot(board.items, item, at, room);
  item.x = Math.round(spot.x - item.w / 2);
  item.y = Math.round(spot.y - item.h / 2);
  return { ...board, items: [...board.items, item] };
}

export function updateItem(board: Board, id: string, change: Partial<Omit<Item, "id" | "kind">>): Board {
  return {
    ...board,
    items: board.items.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, ...change };
      next.x = between(next.x, -1e5, 1e5, item.x);
      next.y = between(next.y, -1e5, 1e5, item.y);
      next.w = between(next.w, SIZE.min, SIZE.max, item.w);
      next.h = between(next.h, SIZE.min, SIZE.max, item.h);
      next.tilt = between(next.tilt, 0, MAX_TILT, item.tilt);
      next.turn = between(next.turn, -180, 180, item.turn);
      if (!next.orbit) delete next.orbit;
      const chainFonts = readChainFonts(next.chainFonts, next.chain);
      if (chainFonts) next.chainFonts = chainFonts;
      else delete next.chainFonts;
      const maxProgress = next.kind === "chain" ? Math.max(1, next.chain.length - 1) : 1;
      const steps = readSteps(next.steps, maxProgress);
      if (steps) next.steps = steps;
      else delete next.steps;
      const folds = readFolds("folds" in change ? next.folds : keptFolds(item, next), next);
      if (folds) next.folds = folds;
      else delete next.folds;
      if (next.starts !== "press" && next.starts !== "load" && next.starts !== "scroll") delete next.starts;
      if (next.kind === "chain") next.method = "morph";
      if (!next.perLetter) delete next.perLetter;
      return next;
    }),
  };
}

export function duplicateItem(board: Board, id: string): Board {
  const item = board.items.find((one) => one.id === id);
  if (!item) return board;
  const copy = { ...structuredClone(item), id: nextId(board.items), x: item.x + 24, y: item.y + 24 };
  return { ...board, items: [...board.items, copy] };
}

/**
 * What picking a font changes. The first font on a word made from strips moves it to uncut paper, which
 * has the font's real outlines; strips only follow the middle of each stroke. Strips can be picked again.
 */
export function fontChange(item: Item, font?: FontSpec): Partial<Omit<Item, "id" | "kind">> {
  return font && !item.font && item.method === "strip" ? { font, method: "morph", morphMode: "fold" } : { font };
}

/** Whether a word is drawn as simple strips instead of its font's real outlines. */
export const isSimplified = (item: Item) => item.kind === "text" && item.method === "strip";

/** Turns the simple strip look on, or goes back to the font's real outlines on uncut paper. */
export function simplifiedChange(on: boolean): Partial<Omit<Item, "id" | "kind">> {
  return on ? { method: "strip" } : { method: "morph", morphMode: "fold" };
}

export const removeItem = (board: Board, id: string): Board => ({ ...board, items: board.items.filter((i) => i.id !== id) });

/** The change a preset makes to one piece: replaces style overrides without touching content or colours. */
export function presetChange(item: Item, preset: Partial<Scene>): Partial<Omit<Item, "id" | "kind">> {
  const valid = readStyle(preset) as Record<string, unknown>;
  const base = BASE as unknown as Record<string, unknown>;
  const style = Object.fromEntries(
    Object.entries(valid).filter(([key, value]) => value !== base[key]),
  ) as Partial<Scene>;
  const next: Partial<Omit<Item, "id" | "kind">> = { style };
  if (isWords(item) && (preset.mode === "strip" || preset.mode === "sheet")) {
    next.method = preset.mode;
  }
  return next;
}

/** Applies a preset to one piece on the board, leaving every other piece as it was. */
export function applyPreset(board: Board, id: string, preset: Partial<Scene>): Board {
  const item = board.items.find((one) => one.id === id);
  if (!item) return board;
  return updateItem(board, id, presetChange(item, preset));
}

/** Zooms by `factor` while the point `at`, in window pixels, stays where it is. */
export function zoomAt(view: View, at: { x: number; y: number }, factor: number): View {
  const zoom = between(view.zoom * factor, ZOOM.min, ZOOM.max, view.zoom);
  const by = zoom / view.zoom;
  return { x: at.x - (at.x - view.x) * by, y: at.y - (at.y - view.y) * by, zoom };
}

/** The view that shows every fold, never closer than 100%. */
export function fitView({ items }: Board, window: { width: number; height: number }, margin = 48): View {
  if (!items.length) return { x: window.width / 2, y: window.height / 2, zoom: 1 };
  const left = Math.min(...items.map((i) => i.x));
  const top = Math.min(...items.map((i) => i.y));
  const width = Math.max(...items.map((i) => i.x + i.w)) - left;
  const height = Math.max(...items.map((i) => i.y + i.h)) - top;
  const zoom = between(
    Math.min(1, (window.width - 2 * margin) / width, (window.height - 2 * margin) / height), ZOOM.min, 1, 1,
  );
  return {
    x: window.width / 2 - (left + width / 2) * zoom,
    y: window.height / 2 - (top + height / 2) * zoom,
    zoom,
  };
}

/** The view moved no further than it takes to show all of one fold inside `room`, and smaller only if it cannot fit. */
export function reveal(view: View, item: Pick<Item, "x" | "y" | "w" | "h">, room: Room): View {
  const zoom = Math.max(ZOOM.min, Math.min(view.zoom, (room.right - room.left) / item.w, (room.bottom - room.top) / item.h));
  const within = (at: number, size: number, from: number, to: number) => Math.max(from, Math.min(to - size, at));
  const left = within(item.x * zoom + view.x, item.w * zoom, room.left, room.right);
  const top = within(item.y * zoom + view.y, item.h * zoom, room.top, room.bottom);
  return { x: left - item.x * zoom, y: top - item.y * zoom, zoom };
}

/** The sheet as it is, and as it was before each step that changed it. */
export type History = { now: Board; past: Board[]; step?: string };

const content = ({ ground, items }: Board) => JSON.stringify([ground, items]);

/** Moves to `now`. Changes under the same `step` are one: a drag, or a slider's movement. Looking around is none. */
export function commit(history: History, now: Board, step?: string): History {
  if (content(now) === content(history.now)) return { ...history, now };
  if (step && step === history.step) return { ...history, now };
  return { now, past: [...history.past, history.now].slice(-100), step };
}

/** The sheet as it was one step ago, seen from where it is looked at now. */
export function undo(history: History): History {
  const last = history.past.at(-1);
  if (!last) return history;
  return { now: { ...last, view: history.now.view }, past: history.past.slice(0, -1) };
}

type Rule = { type: string; minimum?: number; maximum?: number; enum?: readonly string[] };
/** The style settings a fold can carry. Text, colours and the folding method are set elsewhere. */
export const STYLE_PARAMS = Object.entries(schema.properties as Record<string, Rule & { description?: string }>).filter(
  ([key, rule]) =>
    !["text", "paper", "back", "mode", "morphMode", "font"].includes(key) && rule.type !== "array",
);

const graphemeCount = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment).filter((c) => c.trim()).length;

/**
 * The style keys that change the rendered picture or spring for this piece in its current mode.
 * Measured empirically across words (strip, sheet, morph), shapes and sequences (fold, cut).
 */
export function effectiveStyleParams(item: Item, scene: Scene): Set<string> {
  const keys = new Set<string>([
    "shading", "light", "ambient", "shadow", "lines", "overlay",
    "angle", "thickness", "grain", "damping", "response",
  ]);
  if (scene.lines || scene.overlay) keys.add("lineWidth");

  if (isWords(item)) {
    keys.add("squash");
    keys.add("stretch");
    keys.add("stagger");
    if (graphemeCount(piecesOf(item)) >= 2 && scene.stagger > 0) keys.add("order");
    if (item.method === "sheet") {
      keys.add("stripWidth");
    } else {
      keys.add("start");
      keys.add("connection");
      keys.add("envelope");
      keys.add("panelOrder");
      if (scene.connection === "loose" || scene.panelOrder !== "along-strip") keys.add("panelStagger");
    }
    return keys;
  }

  const lanes = lanesOf(targetsOf(item), item.startShape);
  if (lanes && lanes.length >= 1) {
    keys.add("stagger");
    if (lanes.length >= 2 && scene.stagger > 0) keys.add("order");
  }
  return keys;
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function readStyle(value: unknown): Partial<Scene> {
  const given = record(value);
  return Object.fromEntries(
    STYLE_PARAMS.flatMap(([key, rule]) => {
      const v = given[key];
      const fits =
        rule.type === "boolean"
          ? typeof v === "boolean"
          : rule.enum
            ? typeof v === "string" && rule.enum.includes(v)
            : typeof v === "number" && v >= (rule.minimum ?? -Infinity) && v <= (rule.maximum ?? Infinity) &&
              (rule.type !== "integer" || Number.isInteger(v));
      return fits ? [[key, v]] : [];
    }),
  ) as Partial<Scene>;
}

const hex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const MOMENTS: readonly Moment[] = ["sheet", "strip", "figure"];

function readFont(value: unknown): FontSpec | undefined {
  const font = record(value);
  if (typeof font.family !== "string" || !font.family.trim()) return undefined;
  return {
    family: font.family,
    ...(typeof font.weight === "number" || typeof font.weight === "string" ? { weight: font.weight } : {}),
  };
}

function readChainFonts(value: unknown, chain: readonly string[]): (FontSpec | null)[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = chain.map((entry, i) => (isWordStop(entry) ? (readFont(value[i]) ?? null) : null));
  return out.some(Boolean) ? out : undefined;
}

/** How many targets a piece folds through. */
const targetCount = (item: Item) => (item.kind === "chain" ? item.chain.length : 2);

/** Timings that name a fold a target of this piece could have. The SDK ignores folds a shape turns out not to have. */
function readFolds(value: unknown, item: Item): Item["folds"] {
  const out: NonNullable<Item["folds"]> = {};
  for (const [target, given] of Object.entries(record(value))) {
    if (!/^\d{1,4}$/.test(target) || Number(target) >= targetCount(item)) continue;
    const timings: Record<string, FoldTiming> = {};
    for (const [id, raw] of Object.entries(record(given))) {
      const { start, length } = record(raw);
      if (!/^(\d{1,4}\.)?\d{1,5}$/.test(id) || !Number.isFinite(start) || !Number.isFinite(length)) continue;
      timings[id] = { start: between(start, 0, 1, 0), length: between(length, 0, 1, 1) };
    }
    if (Object.keys(timings).length) out[target] = timings;
  }
  return Object.keys(out).length ? out : undefined;
}

/** What decides the folds of one target: with any of it changed, timings set for them mean nothing. */
function foldsFrom(item: Item, target: number) {
  const way = [item.startShape, item.morphMode, item.tolerance, item.maxPanels, item.perLetter ?? false];
  if (item.kind === "chain") return JSON.stringify([...way, item.chain[target], item.chainFonts?.[target] ?? null]);
  return JSON.stringify(item.kind === "text" ? [...way, item.method, item.text, item.font ?? null] : [...way, item.method, item.shape]);
}

const keptFolds = (before: Item, after: Item) =>
  before.folds &&
  Object.fromEntries(Object.entries(before.folds).filter(([k]) => foldsFrom(before, +k) === foldsFrom(after, +k)));

function readSteps(value: unknown, maxProgress: number): FoldStep[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: FoldStep[] = [];
  for (const raw of value) {
    const entry = record(raw);
    const at = entry.at;
    let base: { at: number } | { at: Moment; target?: number };
    if (typeof at === "number" && Number.isFinite(at)) {
      const clamped = Math.min(maxProgress, Math.max(0, at));
      base = { at: Math.round(clamped * 100) / 100 };
    } else if (typeof at === "string" && (MOMENTS as readonly string[]).includes(at)) {
      const target =
        typeof entry.target === "number" && Number.isInteger(entry.target) && entry.target >= 0 && entry.target <= maxProgress
          ? entry.target
          : undefined;
      base = target === undefined ? { at: at as Moment } : { at: at as Moment, target };
    } else {
      continue;
    }

    const rawScene = record(entry.scene);
    const scene: Partial<StepStyle> = {};
    for (const key of STYLE) {
      const cleaned = usable(key as StyleKey, rawScene[key]);
      if (cleaned !== undefined) (scene as Record<string, unknown>)[key] = cleaned;
    }

    const rawView = record(entry.view);
    const view: { tilt?: number; turn?: number } = {};
    if (typeof rawView.tilt === "number" && Number.isFinite(rawView.tilt)) {
      view.tilt = Math.min(MAX_TILT, Math.max(0, rawView.tilt));
    }
    if (typeof rawView.turn === "number" && Number.isFinite(rawView.turn)) {
      view.turn = Math.min(360, Math.max(-360, rawView.turn));
    }

    const step: FoldStep = {
      ...base,
      ...(Object.keys(scene).length ? { scene } : {}),
      ...(Object.keys(view).length ? { view } : {}),
    };
    out.push(step);
  }
  return out.length ? out : undefined;
}

/** Only steps that override at least one style or view value, ready for the SDK and exports. */
export function activeSteps(item: Item): FoldStep[] | undefined {
  if (isWords(item) || !item.steps?.length) return undefined;
  const maxProgress = item.kind === "chain" ? Math.max(1, item.chain.length - 1) : 1;
  const cleaned = readSteps(item.steps, maxProgress)?.filter((s) => s.scene || s.view);
  return cleaned?.length ? cleaned : undefined;
}

function timedMoments(item: Item) {
  const targets = targetsOf(item);
  const isStart = targets.map((t) => t.type === "standard" && t.shape === item.startShape);
  return { maxProgress: Math.max(0, targets.length - 1), moments: momentsOf(isStart, item.morphMode === "cut") };
}

/** Named moments that exist on this piece in its current mode. */
export function availableMoments(item: Item): Moment[] {
  const { moments } = timedMoments(item);
  return MOMENTS.filter((m) => moments.some((t) => t.moment === m));
}

/** The progress point a step lands on, so choosing it in the panel seeks the piece there. */
export function stepProgress(item: Item, step: FoldStep): number {
  const { maxProgress, moments } = timedMoments(item);
  if (typeof step.at === "number" && Number.isFinite(step.at)) {
    return Math.min(maxProgress, Math.max(0, step.at));
  }
  const { at, target } = step as { at: Moment; target?: number };
  if (at === "figure" && target !== undefined && Number.isInteger(target) && moments.some((m) => m.at === target)) {
    return target;
  }
  const hit = moments.find((m) => m.moment === at && (target === undefined || m.targets.includes(target)));
  return hit?.at ?? 0;
}

/** What starts this piece when exported: SVG shapes default to load; chains and text default to press. */
export function effectiveStarts(item: Item): Starts {
  if (item.starts) return item.starts;
  return item.kind === "shape" && drawing(item.shape) ? "load" : "press";
}

/** The exact SDK options used on the canvas for any non-strip piece. */
export function canvasFoldOptions(item: Item, paper?: Colours): OrigamiOptions {
  const style: Partial<Scene> = sceneOf(item, paper);
  delete style.text;
  delete style.mode;
  const steps = activeSteps(item);
  const starts = effectiveStarts(item);
  return {
    targets: targetsOf(item),
    startShape: item.startShape,
    morphMode: item.morphMode,
    surface: item.table ? "table" : "none",
    fidelity: { tolerance: item.tolerance, maxPanels: item.maxPanels },
    preserveColors: item.preserveColors,
    scene: style,
    themed: false,
    view: { tilt: item.tilt, turn: item.turn },
    ...(steps ? { steps } : {}),
    ...(starts === "load" ? { autoplay: true } : {}),
    ...(starts === "scroll" ? { scroll: true } : {}),
  };
}

function readItem(value: unknown, taken: Item[], version: 1 | 2): Item | undefined {
  const given = record(value);
  const kind = given.kind;
  if (kind !== "text" && kind !== "shape" && kind !== "chain") return;
  const id = typeof given.id === "string" && /^fold-\d+$/.test(given.id) && !taken.some((i) => i.id === given.id)
    ? given.id
    : nextId(taken);
  const item = fresh(id, kind);
  const string = (v: unknown, or: string) => (typeof v === "string" ? v : or);
  item.x = between(given.x, -1e5, 1e5, 0);
  item.y = between(given.y, -1e5, 1e5, 0);
  item.w = between(given.w, SIZE.min, SIZE.max, item.w);
  item.h = between(given.h, SIZE.min, SIZE.max, item.h);
  item.text = string(given.text, item.text).slice(0, 24);
  item.shape = string(given.shape, item.shape);
  if (Array.isArray(given.chain)) {
    const chain = given.chain.filter((v): v is string => typeof v === "string" && v !== "");
    if (chain.length >= 2) item.chain = chain;
  }
  item.startShape = listStandardShapes().find((s) => s.id === given.startShape)?.id ?? "square";
  item.morphMode = given.morphMode === "cut" ? "cut" : "fold";
  item.table = given.table === true;
  item.preserveColors = given.preserveColors === true;
  item.tolerance = between(given.tolerance, 0.0005, 0.02, item.tolerance);
  item.maxPanels = Math.round(between(given.maxPanels, 8, 600, item.maxPanels));
  item.style = readStyle(given.style);
  const font = readFont(given.font);
  if (font) item.font = font;
  if (kind !== "chain" && (given.method === "strip" || given.method === "sheet" || given.method === "morph")) item.method = given.method;
  if (version === 1) {
    if (kind === "shape") item.method = "morph";
    if (kind === "text" && font && item.method !== "morph") {
      item.method = "morph";
      item.morphMode = "fold";
    }
    if (kind !== "shape" && item.method === "morph") item.perLetter = true;
  } else if (given.perLetter === true) item.perLetter = true;
  const chainFonts = readChainFonts(given.chainFonts, item.chain);
  if (chainFonts) item.chainFonts = chainFonts;
  const colours = record(given.colours);
  if (hex(colours.face) && hex(colours.back)) item.colours = { face: colours.face, back: colours.back };
  item.tilt = between(given.tilt, 0, MAX_TILT, 0);
  item.turn = between(given.turn, -180, 180, 0);
  if (given.orbit === true) item.orbit = true;
  const maxProgress = item.kind === "chain" ? Math.max(1, item.chain.length - 1) : 1;
  const steps = readSteps(given.steps, maxProgress);
  if (steps) item.steps = steps;
  const folds = readFolds(given.folds, item);
  if (folds) item.folds = folds;
  if (given.starts === "press" || given.starts === "load" || given.starts === "scroll") item.starts = given.starts;
  return item;
}

/** Reads a saved board. Anything that cannot be used is left out; null when there is nothing to read. */
export function parseBoard(saved: string | null): Board | null {
  let data: Record<string, unknown>;
  try {
    data = record(JSON.parse(saved ?? ""));
  } catch {
    return null;
  }
  if ((data.version !== 1 && data.version !== 2) || !Array.isArray(data.items)) return null;
  const items: Item[] = [];
  for (const value of data.items) {
    const item = readItem(value, items, data.version);
    if (item) items.push(item);
  }
  const view = record(data.view);
  return {
    version: 2,
    ground: GROUNDS.find((g) => g === data.ground) ?? "washi",
    view: {
      x: between(view.x, -1e6, 1e6, 0),
      y: between(view.y, -1e6, 1e6, 0),
      zoom: between(view.zoom, ZOOM.min, ZOOM.max, 1),
    },
    items,
  };
}

const DRAWING_NAME = "Folded drawing";

/** The scene of a fold. `paper` is the palette's, unless the fold has its own two faces. */
export function sceneOf(item: Item, paper?: Colours): Scene {
  const faces = item.colours ?? paper;
  return {
    ...BASE,
    ...item.style,
    ...(faces ? { paper: faces.face, back: faces.back } : {}),
    text: item.kind === "text" || !isWords(item) ? item.text : drawing(item.shape) ? DRAWING_NAME : item.shape.trim() || " ",
    mode: item.method === "sheet" ? "sheet" : "strip",
    morphMode: item.morphMode,
    ...(item.kind === "text" && item.font ? { font: item.font } : {}),
    ...(isWords(item) && item.kind === "shape" && drawing(item.shape)
      ? { drawing: { svg: item.shape, ...(item.preserveColors ? { preserveColors: true } : {}) } }
      : {}),
  };
}

const stop = (value: string, font: FontSpec | null | undefined, perLetter: boolean): OrigamiTarget => {
  if (value.trimStart().startsWith("<")) return svgTarget(value);
  const sheet = listStandardShapes().find((s) => `@${s.id}` === value);
  return sheet ? standardTarget(sheet.id, sheet.label) : textTarget(value, undefined, { ...(font ? { font } : {}), ...(perLetter ? { perLetter } : {}) });
};

const emojiShape = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("<")) return false;
  const segments = [...new Intl.Segmenter().segment(trimmed)].filter((s) => /\S/.test(s.segment));
  return segments.length > 0 && segments.every((s) => /\p{Extended_Pictographic}/u.test(s.segment));
};

/** Whether a sequence stop is text that can take a font (not an SVG, sheet shape, or emoji). */
export const isWordStop = (value: string) =>
  !value.trimStart().startsWith("<") &&
  !listStandardShapes().some((s) => `@${s.id}` === value) &&
  !emojiShape(value);

const drawing = (value: string) => !emojiShape(value);

/** Whether strips or printed sheets fold it. Everything else goes through the SDK. */
export const isWords = (item: Item) => item.kind !== "chain" && item.method !== "morph";

/** What strips fold one after another: the letters, or a drawing as a single one. */
const piecesOf = (item: Item) => (item.kind === "text" ? item.text : drawing(item.shape) ? "x" : item.shape.trim());

/** What a fold of the SDK goes through, in order, with the timings set by hand. */
export function targetsOf(item: Item): OrigamiTarget[] {
  return shapesOf(item).map((target, i) => {
    const folds = item.folds?.[i];
    return folds ? { ...target, folds } : target;
  });
}

/** The markup a drawing is exported as. One with timings goes as a target, which can carry them. */
const markupOf = (item: Item) =>
  item.kind === "shape" && drawing(item.shape) && !item.folds ? item.shape : undefined;

function shapesOf(item: Item): OrigamiTarget[] {
  if (item.kind === "chain") return item.chain.map((value, i) => stop(value, item.chainFonts?.[i], item.perLetter ?? false));
  if (item.kind === "text") {
    return [
      standardTarget(item.startShape),
      textTarget(item.text.trim() || " ", undefined, { ...(item.font ? { font: item.font } : {}), ...(item.perLetter ? { perLetter: true } : {}) }),
    ];
  }
  return [
    standardTarget(item.startShape),
    drawing(item.shape) ? svgTarget(item.shape, { tolerance: item.tolerance, maxPanels: item.maxPanels, preserveColors: item.preserveColors }) : textTarget(item.shape.trim() || " ", undefined, { perLetter: true }),
  ];
}

function source(item: Item, theme: Printed & Partial<Colours>) {
  const palette = theme.face && theme.back ? { face: theme.face, back: theme.back } : undefined;
  const scene = sceneOf(item, palette);
  if (isWords(item)) return { scene, theme };
  const view = { tilt: item.tilt, turn: item.turn };
  const svg = markupOf(item);
  const steps = activeSteps(item);
  const starts = effectiveStarts(item);
  return {
    scene,
    theme,
    view,
    ...(item.orbit ? { orbit: true } : {}),
    ...(steps ? { steps } : {}),
    ...(starts === "load" ? { autoplay: true } : {}),
    ...(starts === "scroll" ? { scroll: true } : {}),
    ...(starts === "press" && svg ? { autoplay: false } : {}),
    ...(svg ? { svg } : { chain: targetsOf(item) }),
    svgOptions: { tolerance: item.tolerance, maxPanels: item.maxPanels, preserveColors: item.preserveColors },
    startShape: item.startShape,
    morphMode: item.morphMode,
    surface: item.table ? ("table" as const) : ("none" as const),
  };
}

/** One fold as JSON and as a component. */
export function itemConfig(item: Item, theme: Printed & Partial<Colours>) {
  return { json: configJSON(source(item, theme)), react: reactSnippet(source(item, theme)) };
}

/** A component with every fold where it sits on the sheet. */
export function sceneSnippet({ items }: Board, theme: Printed & Colours): string {
  const left = items.length ? Math.min(...items.map((i) => i.x)) : 0;
  const top = items.length ? Math.min(...items.map((i) => i.y)) : 0;
  const used = new Map<string, string>();
  let usesFold = false;
  const folds = items.map((item) => {
    const scene = sceneOf(item, theme);
    const { text, ...style } = scene;
    if (!isWords(item)) {
      delete (style as Partial<Scene>).mode;
      delete style.font;
    }
    const canvas = ` canvasClassName="block h-[${Math.round(item.h)}px] w-full"`;
    const props = [` scene={${JSON.stringify(style)}}`, " themed={false}", canvas, " caption={null}"];
    let element: string;
    if (isWords(item)) {
      used.set("OrigamiText", "origami-text");
      element = `<OrigamiText text={${JSON.stringify(text)}}${props.join("")} />`;
    } else {
      const starts = effectiveStarts(item);
      const isSvg = markupOf(item) !== undefined;
      const fidelity = customFidelity({ tolerance: item.tolerance, maxPanels: item.maxPanels });
      const view = { tilt: Math.round(item.tilt), turn: Math.round(item.turn) };
      const steps = activeSteps(item);
      const needsHook = (isSvg && starts === "press") || (!isSvg && starts === "load");
      if (needsHook) {
        usesFold = true;
        const opts: Record<string, unknown> = {
          targets: isSvg ? item.shape : targetsOf(item),
          label: isSvg ? "Folded drawing" : item.kind === "text" ? text : item.kind === "shape" ? "Folded drawing" : "Folded chain",
          scene: style,
          themed: false,
          ...(item.startShape !== "square" ? { startShape: item.startShape } : {}),
          ...(item.morphMode !== "fold" ? { morphMode: item.morphMode } : {}),
          ...(item.table ? { surface: "table" } : {}),
          ...(fidelity ? { fidelity } : {}),
          ...(item.preserveColors ? { preserveColors: true } : {}),
          ...(view.tilt || view.turn ? { view } : {}),
          ...(item.orbit ? { orbit: true } : {}),
          ...(steps ? { steps } : {}),
          ...(starts === "load" ? { autoplay: true } : {}),
        };
        element = `<FoldCanvas options={${JSON.stringify(opts)}} className="block h-[${Math.round(item.h)}px] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" />`;
      } else {
        if (item.morphMode !== "fold") props.push(` morphMode="${item.morphMode}"`);
        if (item.table) props.push(` surface="table"`);
        if (item.preserveColors) props.push(" preserveColors");
        if (item.startShape !== "square") props.push(` startShape="${item.startShape}"`);
        if (fidelity) props.push(` fidelity={${JSON.stringify(fidelity)}}`);
        if (view.tilt || view.turn) props.push(` view={${JSON.stringify(view)}}`);
        if (item.orbit) props.push(" orbit");
        if (steps) props.push(` steps={${JSON.stringify(steps)}}`);
        if (starts === "scroll") props.push(" scroll");
        if (isSvg) {
          used.set("OrigamiSvg", "origami-svg");
          element = `<OrigamiSvg svg={${JSON.stringify(item.shape)}} label="Folded drawing"${props.join("")} />`;
        } else {
          used.set("OrigamiChain", "origami-chain");
          element = `<OrigamiChain targets={${JSON.stringify(targetsOf(item))}} label={${JSON.stringify(item.kind === "text" ? text : item.kind === "shape" ? "Folded drawing" : "Folded chain")}}${props.join("")} />`;
        }
      }
    }
    const place = `position: "absolute", left: ${Math.round(item.x - left)}, top: ${Math.round(item.y - top)}, width: ${Math.round(item.w)}`;
    return `      <div style={{ ${place} }}>\n        ${element}\n      </div>`;
  });
  const height = items.length ? Math.round(Math.max(...items.map((i) => i.y + i.h)) - top) : 0;
  const imports = [...used].map(([name, file]) => `import { ${name} } from "@/components/ui/${file}";`);
  if (usesFold) {
    imports.push(`import { useFold } from "@/lib/fold-ui/origami/use-fold";`);
    imports.push(`import type { OrigamiOptions } from "@/lib/fold-ui/origami/sdk";`);
  }
  const helper = usesFold
    ? `\nfunction FoldCanvas({ options, className }: { options: OrigamiOptions; className: string }) {\n  const { canvas } = useFold(options);\n  return <canvas ref={canvas} className={className} />;\n}\n`
    : "";
  return `"use client";

${imports.join("\n")}
${helper}
// Wada No. ${theme.id}, ${theme.name}.
export function Scene() {
  return (
    <div style={{ position: "relative", height: ${height} }}>
${folds.join("\n")}
    </div>
  );
}
`;
}
