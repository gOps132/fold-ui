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
  stripWidth: num(10, 28, "Strip width (% em)"),
  thickness: num(0, 4, "Edge highlight (% em)"),
  grain: num(0, 0.2, "Paper grain"),
  seed: { ...num(0, 2147483647, "Random seed"), type: "integer" },
  stagger: num(0, 0.95, "Stagger"),
  order: {
    type: "string",
    enum: ["left-to-right", "center-out", "random-seeded", "custom"],
    description: "Glyph order",
  },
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
};
export const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  properties: params,
  required: Object.keys(params),
  additionalProperties: false,
} as const;
export function validate(input: unknown): input is Scene {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== schema.required.length
  )
    return false;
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
  stagger: 0.24,
  order: "left-to-right",
  custom: [],
};
const crisp: Scene = {
  ...plain,
  paper: "#24304b",
  back: "#8999bf",
  shading: 0.7,
  shadow: 0.32,
  ambient: 0.86,
  lines: true,
  thickness: 0.3,
  grain: 0.04,
};
export const presets = {
  plain,
  crisp,
  "crease-map": {
    ...crisp,
    mode: "sheet" as const,
    paper: "#213ec3",
    back: "#9baef7",
    overlay: true,
  },
};
export const descriptor = {
  name: "Origami text",
  params,
  presets,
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
function delays(scene: Scene, n: number) {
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
export type Playback = { duration?: number; easing?: (t: number) => number };
export class OrigamiEngine {
  readonly glyphs: string[];
  private readonly config: Scene;
  private readonly offsets: number[];
  private frame?: number;
  private position = 0;
  onFrame?: (values: number[], progress: number) => void;
  constructor(scene: Scene) {
    if (!validate(scene)) throw new TypeError("Invalid origami scene");
    this.config = structuredClone(scene);
    this.glyphs = Array.from(
      new Intl.Segmenter().segment(scene.text),
      (s) => s.segment,
    );
    this.offsets = delays(scene, this.glyphs.length);
  }
  static fromJSON(input: unknown) {
    if (!validate(input)) throw new TypeError("Invalid origami scene");
    return new OrigamiEngine(input);
  }
  toJSON() {
    return structuredClone(this.config);
  }
  get progress() {
    return this.position;
  }
  setProgress(t: number) {
    if (!Number.isFinite(t)) throw new RangeError("Expected finite progress");
    this.position = clamp(t);
    const s = this.config.stagger;
    const values = this.offsets.map((offset) =>
      this.position === 1 ? 1 : clamp((this.position - offset * s) / (1 - s)),
    );
    this.onFrame?.(values, this.position);
    return values;
  }
  seek(t: number) {
    this.pause();
    return this.setProgress(t);
  }
  pause() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }
  play(options: Playback = {}) {
    this.animate(1, options);
  }
  reverse(options: Playback = {}) {
    this.animate(0, options);
  }
  private animate(
    target: number,
    { duration = 3000, easing = (t) => t }: Playback,
  ) {
    this.pause();
    if (
      typeof requestAnimationFrame === "undefined" ||
      globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      this.setProgress(1);
      return;
    }
    const from = this.position === target ? 1 - target : this.position;
    const start = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - start) / (duration * Math.abs(target - from)));
      this.frame = undefined;
      if (t < 1) this.frame = requestAnimationFrame(tick);
      this.setProgress(t === 1 ? target : from + (target - from) * easing(t));
    };
    this.frame = requestAnimationFrame(tick);
  }
}

// Follow the silhouette from the first occupied scanline to the last.
export function route(
  alpha: Uint8Array,
  width: number,
  height: number,
  step: number,
) {
  const bands = [];
  for (let y = 0; y < height; y++) {
    if (!alpha.subarray(y * width, (y + 1) * width).some((a) => a > 0))
      continue;
    let left = width,
      right = 0,
      bottom = y;
    for (
      let row = y;
      row < Math.min(y + Math.max(1, Math.round(step)), height);
      row++
    ) {
      for (let x = 0; x < width; x++)
        if (alpha[row * width + x]) {
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          bottom = row;
        }
    }
    bands.push({ x: left, y, w: right - left, h: bottom - y + 1 });
    y = bottom;
  }
  return bands;
}
