/**
 * Origami text engine. Public API (stable):
 *
 * - `schema`, `validate(input)`, `presets`, `descriptor`: the JSON scene
 *   format, including the spring (`damping` ratio, `response` in seconds).
 * - `new OrigamiEngine(scene, options?)` / `OrigamiEngine.fromJSON(json)`.
 * - `engine.setProgress(t)`: the pure core. Maps t in [0, 1] to one value per
 *   grapheme (0 folded, 1 open) and emits `onFrame`. Same input, same output.
 * - `engine.play(spring?)`, `engine.reverse(spring?)`, `engine.animateTo(t)`:
 *   spring toward 1 or 0 from the live value and velocity, so they can be
 *   called at any moment, including mid-flight or mid-drag.
 * - `engine.pause()`, `engine.seek(t)`: stop where it is, or jump.
 * - `engine.grab()`, `engine.drag(t, time)`, `engine.release(time)`: direct
 *   manipulation in progress units, with rubber-banding past 0 and 1,
 *   velocity handoff and momentum projection on release.
 * - `engine.bind(element, { span })`: wires pointer events to grab/drag/release
 *   with pointer capture; drag right to open. Returns an unbind function.
 * - `connection`: `letter` hinges each letter's panels into one strip that
 *   folds along its creases, `word` runs one strip through each word, `loose`
 *   lets panels travel on their own. Hinged strips always share their crease.
 * - `start`, `envelope`, `panelOrder`, `panelStagger`: what progress 0 looks
 *   like, how far panels may stray from the final shape, and the order they
 *   open in (see layout.ts). Hinged strips take every start as a whole;
 *   `panelOrder` then orders strips, not panels.
 * - `engine.onFrame(values, progress, fade?)`: `progress` may leave [0, 1]
 *   while rubber-banding or bouncing; `values` never do. Under reduced motion
 *   animations become a short cross-fade, reported as `fade`.
 */
import {
  FADE_MS,
  project,
  rubberband,
  stepSpring,
  unband,
} from "../paper";
import type { DrawingSpec } from "./drawing";
import type { FontSpec } from "./glyph";

const num = (minimum: number, maximum: number, description: string) =>
  ({ type: "number", minimum, maximum, description }) as const;
const color = (description: string) =>
  ({ type: "string", pattern: "^#[0-9a-fA-F]{6}$", description }) as const;
const flag = (description: string) =>
  ({ type: "boolean", description }) as const;
const params = {
  text: { type: "string", description: "Unicode text, segmented by grapheme" },
  paper: color("Paper color"),
  back: color("Back color"),
  mode: {
    type: "string",
    enum: ["strip", "sheet"],
    description: "Folding method",
  },
  morphMode: {
    type: "string",
    enum: ["fold", "cut"],
    description:
      "How shapes transition: fold conserves paper area using only creases and 3D rotations; cut allows cutting panels along edges",
  },
  shading: num(0, 1, "Crease shading"),
  light: num(0, 360, "Light direction (degrees)"),
  ambient: num(0, 1, "Ambient light"),
  shadow: num(0, 1, "Valley shadow"),
  lines: flag("Crease lines"),
  lineWidth: num(0, 4, "Line width (% em)"),
  overlay: flag("Crease map"),
  angle: num(90, 180, "Max angle (degrees)"),
  squash: num(0.2, 1, "Folded height ratio"),
  stretch: num(1, 1.6, "Folded width ratio"),
  stripWidth: num(10, 28, "Crease map band height (% em)"),
  thickness: num(0, 4, "Edge highlight (% em)"),
  grain: num(0, 0.2, "Paper grain"),
  seed: { ...num(0, 2147483647, "Random seed"), type: "integer" },
  damping: num(0.1, 1, "Spring damping ratio (1 = no bounce)"),
  response: num(0.1, 3, "Spring response (seconds)"),
  stagger: num(0, 0.95, "Stagger"),
  order: {
    type: "string",
    enum: ["left-to-right", "center-out", "random-seeded", "custom"],
    description: "Glyph order",
  },
  start: {
    type: "string",
    enum: ["strip", "blob", "pile", "fan", "pinwheel"],
    description:
      "Shape at progress 0: flat strip, gathered blob, stacked pile, fan or pinwheel",
  },
  connection: {
    type: "string",
    enum: ["letter", "word", "loose"],
    description:
      "How panels hold together: hinged in one strip per letter, in one strip through each word, or as loose pieces",
  },
  envelope: num(0, 40, "Margin around the final shape that panels stay inside (% em)"),
  panelOrder: {
    type: "string",
    enum: ["along-strip", "left-to-right", "center-out", "random-seeded"],
    description: "Order panels of one glyph open in",
  },
  panelStagger: num(0, 0.9, "Share of a glyph's unfold spent staggering its panels"),
  custom: {
    type: "array",
    items: { type: "integer", minimum: 0 },
    uniqueItems: true,
    description:
      "Priority indices starting at 0; remaining glyphs follow in reading order",
  },
} as const;
type Param = (typeof params)[keyof typeof params];
type Value<T extends Param> = T extends { enum: readonly (infer V)[] }
  ? V
  : T extends { type: "string" }
    ? string
    : T extends { type: "boolean" }
      ? boolean
      : T extends { type: "array" }
        ? number[]
        : number;
export type Scene = {
  -readonly [K in keyof typeof params]: Value<(typeof params)[K]>;
} & {
  /** Font to fold, as in CSS. Left out, letters use the built-in strip alphabet. */
  font?: FontSpec;
  /** An SVG to fold in place of the text. */
  drawing?: DrawingSpec;
};
const font = {
  type: "object",
  description: "Font to fold, as in CSS; without it letters use the built-in alphabet",
  properties: {
    family: { type: "string", minLength: 1, description: "Family list or var(--name)" },
    weight: { type: ["number", "string"], description: "CSS font-weight" },
    style: { type: "string", enum: ["normal", "italic", "oblique"] },
  },
  required: ["family"],
  additionalProperties: false,
} as const;
const isFont = (v: unknown): v is FontSpec => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const { family, weight, style, ...rest } = v as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    typeof family === "string" &&
    family.trim() !== "" &&
    (weight === undefined || typeof weight === "string" || Number.isFinite(weight)) &&
    (style === undefined || font.properties.style.enum.some((s) => s === style))
  );
};
const drawing = {
  type: "object",
  description: "An SVG to fold in place of the text",
  properties: {
    svg: { type: "string", minLength: 1, description: "SVG markup" },
    preserveColors: { type: "boolean", description: "Print the drawing's own colours" },
  },
  required: ["svg"],
  additionalProperties: false,
} as const;
const isDrawing = (v: unknown): v is DrawingSpec => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const { svg, preserveColors, ...rest } = v as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    typeof svg === "string" &&
    svg !== "" &&
    (preserveColors === undefined || typeof preserveColors === "boolean")
  );
};
/** Stands in `glyphs` for the one item a drawing is. */
export const DRAWING = "\ufffc";
export const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  properties: { ...params, font, drawing },
  required: Object.keys(params),
  additionalProperties: false,
} as const;
export function validate(input: unknown): input is Scene {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  )
    return false;
  const { font: wanted, drawing: picture, ...rest } = input as Record<string, unknown>;
  if (wanted !== undefined && !isFont(wanted)) return false;
  if (picture !== undefined && !isDrawing(picture)) return false;
  if (Object.keys(rest).length !== schema.required.length) return false;
  return Object.entries(params).every(([key, p]) => {
    if (!Object.hasOwn(input, key)) return false;
    const v = (input as Record<string, unknown>)[key];
    switch (p.type) {
      case "array":
        return (
          Array.isArray(v) &&
          new Set(v).size === v.length &&
          Array.from(v).every(
            (i) => Number.isInteger(i) && i >= p.items.minimum,
          )
        );
      case "boolean":
        return typeof v === "boolean";
      case "string":
        return (
          typeof v === "string" &&
          ("enum" in p
            ? p.enum.some((item) => item === v)
            : !("pattern" in p) || new RegExp(p.pattern).test(v))
        );
      default:
        return (
          typeof v === "number" &&
          (p.type !== "integer" || Number.isInteger(v)) &&
          v >= p.minimum &&
          v <= p.maximum
        );
    }
  });
}
const plain: Scene = {
  text: "FOLD",
  mode: "strip",
  morphMode: "fold",
  paper: "#171b24",
  back: "#8290aa",
  shading: 0,
  light: 65,
  ambient: 1,
  shadow: 0,
  lines: false,
  lineWidth: 0.45,
  overlay: false,
  angle: 180,
  squash: 1,
  stretch: 1,
  stripWidth: 22,
  thickness: 0,
  grain: 0,
  seed: 17,
  damping: 1,
  response: 0.7,
  stagger: 0.24,
  order: "left-to-right",
  start: "strip",
  connection: "letter",
  envelope: 10,
  panelOrder: "along-strip",
  panelStagger: 0.5,
  custom: [],
};
const crisp: Scene = {
  ...plain,
  paper: "#24304b",
  back: "#8999bf",
  shading: 0.7,
  shadow: 0.45,
  ambient: 0.86,
  lines: true,
  thickness: 0.3,
  grain: 0.1,
};
export const presets = {
  plain,
  crisp,
  /** Washi: low contrast, fibre grain, no drawn creases. */
  soft: {
    ...plain,
    shading: 0.4,
    shadow: 0.14,
    ambient: 0.94,
    grain: 0.09,
  } satisfies Scene,
  "crease-map": {
    ...crisp,
    mode: "sheet" as const,
    paper: "#213ec3",
    back: "#9baef7",
    overlay: true,
  },
};
/**
 * Spring feel, separate from the look so the two combine. Bounce only where a
 * fold should feel thrown.
 */
export const feels = {
  calm: { damping: 1, response: 0.95, stagger: 0.32 },
  brisk: { damping: 1, response: 0.45, stagger: 0.16 },
  springy: { damping: 0.72, response: 0.6, stagger: 0.22 },
} satisfies Record<string, Pick<Scene, "damping" | "response" | "stagger">>;
export const descriptor = {
  name: "Origami text",
  params,
  presets,
  feels,
  examples: [
    { ...crisp, text: "折り紙", order: "center-out" },
    { ...plain, text: "Origami", order: "custom", custom: [3, 1, 5] },
  ],
};
export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const clamp = (v: number) =>
  v >= 1 - Number.EPSILON ? 1 : Math.min(1, Math.max(0, v));
/** When each of `n` letters starts, from 0 (first) to 1 (last). */
export function delays(scene: Pick<Scene, "order" | "seed" | "custom">, n: number) {
  const ids = Array.from({ length: n }, (_, i) => i);
  if (scene.order === "center-out")
    return ids.map((i) =>
      n <= 2
        ? 0
        : (Math.abs(2 * i - n + 1) - (n % 2 === 0 ? 1 : 0)) /
          (n % 2 === 0 ? n - 2 : n - 1),
    );
  if (scene.order === "random-seeded") {
    const next = random(scene.seed);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  const order =
    scene.order === "custom"
      ? [...new Set([...scene.custom.filter((i) => i < n), ...ids])]
      : ids;
  const ranks: number[] = [];
  order.forEach((id, i) => (ranks[id] = i / Math.max(1, n - 1)));
  return ranks;
}
export type Spring = {
  /** Damping ratio: 1 settles without overshoot, lower values bounce. */
  damping?: number;
  /** Seconds for an undamped cycle; lower is snappier. Not a duration. */
  response?: number;
  /** Initial velocity in progress per second. Defaults to the live velocity. */
  velocity?: number;
};
/** @deprecated Fixed durations were replaced by springs; use `Spring`. */
export type Playback = Spring;
export type Fade = { from: number[]; amount: number };
export type Clock = {
  now(): number;
  request(callback: (time: number) => void): number;
  cancel(id: number): void;
};
export type MorphMode = Scene["morphMode"];
export type EngineOptions = {
  /** Frame clock in milliseconds. Defaults to requestAnimationFrame. */
  clock?: Clock;
  /** Defaults to the prefers-reduced-motion media query. */
  reducedMotion?: () => boolean;
  /** Override the scene's morph mode ("fold" conserves paper, "cut" allows edge cuts). */
  morphMode?: MorphMode;
};

export { stepSpring, rubberband, project };

const FLICK = 0.8;
const frameClock = (): Clock | undefined =>
  typeof requestAnimationFrame === "function"
    ? {
        now: () => performance.now(),
        request: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
      }
    : undefined;

export class OrigamiEngine {
  readonly glyphs: string[];
  readonly morphMode: MorphMode;
  private readonly config: Scene;
  private readonly offsets: number[];
  private readonly clock?: Clock;
  private readonly reduced: () => boolean;
  private frame?: number;
  private position = 0;
  private speed = 0;
  private target?: number;
  private heading?: number;
  private fading?: Fade;
  private samples: [number, number][] = [];
  private base = 0;
  onFrame?: (values: number[], progress: number, fade?: Fade) => void;
  constructor(scene: Scene, options: EngineOptions = {}) {
    if (!validate(scene)) throw new TypeError("Invalid origami scene");
    this.config = structuredClone(scene);
    this.morphMode = options.morphMode ?? this.config.morphMode;
    this.glyphs = scene.drawing
      ? [DRAWING]
      : Array.from(new Intl.Segmenter().segment(scene.text), (s) => s.segment);
    this.offsets = delays(scene, this.glyphs.length);
    this.clock = options.clock ?? frameClock();
    this.reduced =
      options.reducedMotion ??
      (() =>
        !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  /** Accepts scenes saved before the spring and start keys existed. */
  static fromJSON(input: unknown, options?: EngineOptions) {
    const scene =
      input && typeof input === "object" && !Array.isArray(input)
        ? {
            damping: plain.damping,
            response: plain.response,
            start: plain.start,
            connection: plain.connection,
            envelope: plain.envelope,
            panelOrder: plain.panelOrder,
            panelStagger: plain.panelStagger,
            morphMode: plain.morphMode,
            ...(input as object),
          }
        : input;
    if (!validate(scene)) throw new TypeError("Invalid origami scene");
    return new OrigamiEngine(scene, options);
  }
  toJSON() {
    return structuredClone(this.config);
  }
  /** Live (presentation) value; briefly outside [0, 1] when rubber-banding. */
  get progress() {
    return this.position;
  }
  /** Live velocity in progress per second. */
  get velocity() {
    return this.speed;
  }
  get animating() {
    return this.frame !== undefined;
  }
  /** Where the running spring is going, or undefined at rest. */
  get goal() {
    return this.target;
  }
  private values(t: number) {
    const p = clamp(t),
      s = this.config.stagger;
    return this.offsets.map((offset) =>
      p === 1 ? 1 : clamp((p - offset * s) / (1 - s)),
    );
  }
  private show(t: number, fade?: Fade) {
    this.position = t;
    const values = this.values(t);
    this.onFrame?.(values, t, fade);
    return values;
  }
  setProgress(t: number) {
    if (!Number.isFinite(t)) throw new RangeError("Expected finite progress");
    return this.show(clamp(t));
  }
  seek(t: number) {
    this.stop();
    this.speed = 0;
    return this.setProgress(t);
  }
  pause() {
    this.stop();
    this.speed = 0;
  }
  private stop() {
    if (this.frame !== undefined) this.clock?.cancel(this.frame);
    this.frame = undefined;
    if (this.fading) {
      this.fading = undefined;
      this.show(this.position);
    }
    this.target = undefined;
  }
  play(spring: Spring = {}) {
    this.animateTo(1, spring);
  }
  reverse(spring: Spring = {}) {
    this.animateTo(0, spring);
  }
  /** Spring to `target` from the live value, keeping the live velocity. */
  animateTo(target: number, spring: Spring = {}) {
    if (!Number.isFinite(target)) throw new RangeError("Expected finite target");
    const goal = clamp(target);
    const velocity = spring.velocity ?? this.speed;
    const params = {
      damping: spring.damping ?? this.config.damping,
      response: spring.response ?? this.config.response,
    };
    this.stop();
    if (!this.clock) {
      this.speed = 0;
      this.show(goal);
      return;
    }
    const clock = this.clock;
    if (this.reduced()) {
      const from = this.values(this.position),
        start = clock.now();
      this.speed = 0;
      this.position = goal;
      this.fading = { from, amount: 0 };
      const tick = (now: number) => {
        const amount = Math.min(1, (now - start) / FADE_MS);
        this.frame = amount < 1 ? clock.request(tick) : undefined;
        this.fading = amount < 1 ? { from, amount } : undefined;
        this.show(goal, this.fading);
      };
      this.show(goal, this.fading);
      this.frame = clock.request(tick);
      return;
    }
    this.target = goal;
    this.speed = velocity;
    let last = clock.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000;
      last = Math.max(last, now);
      const [x, v] = stepSpring(this.position, this.speed, goal, params, dt);
      const settled = Math.abs(x - goal) < 5e-4 && Math.abs(v) < 5e-3;
      this.speed = settled ? 0 : v;
      this.frame = settled ? undefined : clock.request(tick);
      if (settled) this.target = undefined;
      this.show(settled ? goal : x);
    };
    this.frame = clock.request(tick);
  }
  /** Start direct manipulation: stops any motion exactly where it is. */
  grab(time = this.clock?.now() ?? 0) {
    this.heading = this.target;
    this.stop();
    this.speed = 0;
    this.base = unband(this.position);
    this.samples = [[time, this.position]];
    return this.base;
  }
  /**
   * Track the pointer. `t` is the unresisted progress (grab value plus the
   * pointer's travel); past 0 and 1 the text follows with resistance.
   */
  drag(t: number, time = this.clock?.now() ?? 0) {
    if (!Number.isFinite(t)) return this.values(this.position);
    const shown = rubberband(t);
    this.samples.push([time, shown]);
    while (this.samples.length > 2 && time - this.samples[0][0] > 100)
      this.samples.shift();
    return this.show(shown);
  }
  /**
   * End direct manipulation: hand the release velocity to a spring aimed at
   * whichever end the momentum projects to. Only a flick adds bounce.
   */
  release(time = this.clock?.now() ?? 0) {
    const [t0, p0] = this.samples[0] ?? [time, this.position];
    const [t1, p1] = this.samples.at(-1) ?? [time, this.position];
    const velocity =
      time - t1 > 60 || t1 - t0 < 1 ? 0 : ((p1 - p0) / (t1 - t0)) * 1000;
    this.samples = [];
    const target = this.position + project(velocity) >= 0.5 ? 1 : 0;
    const flick = Math.abs(velocity) > FLICK;
    this.animateTo(target, {
      velocity,
      damping: flick ? Math.min(this.config.damping, 0.8) : undefined,
    });
    return target;
  }
  /**
   * Let people grab the text: horizontal drags open (right) or close (left)
   * it 1:1 over `span` pixels; a tap toggles. Returns an unbind function.
   */
  bind(
    el: HTMLElement,
    { span = () => el.clientWidth / 2 }: { span?: () => number } = {},
  ) {
    let active: { id: number; x: number; y: number; t: number } | undefined;
    let moved = 0;
    const down = (e: PointerEvent) => {
      if (active || (e.pointerType === "mouse" && e.button !== 0)) return;
      el.setPointerCapture(e.pointerId);
      active = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
      moved = 0;
      this.grab(e.timeStamp);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== active?.id) return;
      moved = Math.max(
        moved,
        Math.hypot(e.clientX - active.x, e.clientY - active.y),
      );
      this.drag(
        this.base + (e.clientX - active.x) / Math.max(1, span()),
        e.timeStamp,
      );
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== active?.id) return;
      const tap = moved < 6 && e.timeStamp - active.t < 300;
      active = undefined;
      if (tap && e.type === "pointerup")
        this.animateTo((this.heading ?? Math.round(this.base)) >= 0.5 ? 0 : 1, {
          velocity: 0,
        });
      else this.release(e.timeStamp);
    };
    const events = [
      ["pointerdown", down],
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", up],
      ["lostpointercapture", up],
    ] as const;
    for (const [type, fn] of events)
      el.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of events)
        el.removeEventListener(type, fn as EventListener);
    };
  }
}
