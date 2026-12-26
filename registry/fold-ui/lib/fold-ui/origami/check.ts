/**
 * Says what is wrong with some fold options before they are used. `createOrigami` never throws over a
 * setting it cannot use, it leaves it out, so this is where a person or an agent finds out.
 */
import { presets, schema } from "./engine";
import { listStandardShapes } from "./morph";
import type { OrigamiOptions } from "./sdk";
import { momentsOf, type StyleKey, STYLE } from "./steps";
import { MAX_TILT } from "./view";

/** The part of JSON Schema used here. */
type Rule = {
  type?: string;
  description?: string;
  const?: string;
  enum?: readonly string[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  pattern?: string;
  minLength?: number;
  properties?: Readonly<Record<string, Rule>>;
  required?: readonly string[];
  additionalProperties?: false | Rule;
  minProperties?: number;
  items?: Rule;
  minItems?: number;
  anyOf?: readonly Rule[];
};

const object = (properties: Record<string, Rule>, required: string[] = [], description?: string): Rule => ({
  type: "object",
  ...(description ? { description } : {}),
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});
const text = (description: string): Rule => ({ type: "string", minLength: 1, description });
const flag = (description: string): Rule => ({ type: "boolean", description });
const choice = (values: readonly string[], description: string): Rule => ({
  type: "string",
  enum: values,
  description,
});

const from = schema.properties as unknown as Record<string, Rule>;
const pick = (keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, from[key]]));

/** Scene settings that change how shapes fold but cannot change on the way. */
const MOTION = ["angle", "seed", "damping", "response"] as const;
/** Scene settings only `OrigamiText`, which folds letter by letter, knows. */
const TEXT_ONLY = Object.keys(from).filter(
  (key) => ![...STYLE, ...MOTION, "morphMode"].some((known) => known === key),
);

const look = object({
  tilt: {
    type: "number",
    minimum: 0,
    maximum: MAX_TILT,
    description: "Degrees from straight above (0) towards the near edge of the table",
  },
  turn: { type: "number", description: "Degrees the paper is turned clockwise; in a step it counts on past 180" },
}, [], "Where the paper is seen from");

const fidelity = {
  tolerance: {
    type: "number",
    exclusiveMinimum: 0,
    maximum: 0.05,
    description: "How far a curve may stray, as a share of the drawing's size (default 0.0025)",
  },
  maxPanels: {
    type: "integer",
    minimum: 1,
    description: "Panels a drawing may use before it is simplified (default 180)",
  },
} satisfies Record<string, Rule>;

const label = text("Name of the shape, for people");
const share = { type: "number", maximum: 1 };
const folds: Rule = {
  type: "object",
  description: "When single folds happen, by the ids folds() gives; all others keep their own time",
  additionalProperties: object({
    start: { ...share, minimum: 0, description: "Share of the whole fold at which it begins" },
    length: { ...share, exclusiveMinimum: 0, description: "Share of the whole fold it takes" },
  }, ["start", "length"]),
};

const target: Rule = {
  description: "A shape: SVG markup, any other text to fold as letters, or an object with settings",
  anyOf: [
    text("SVG markup when it starts with <, otherwise text and emoji"),
    object({
      type: { type: "string", const: "svg" },
      svg: text("SVG markup"),
      options: object({ ...fidelity, preserveColors: flag("Print the drawing's own colours on the paper") }),
      label,
      folds,
    }, ["type", "svg"], "A drawing"),
    object({
      type: { type: "string", const: "text" },
      text: text("Text and emoji"),
      font: {
        ...from.font,
        properties: { ...from.font.properties, weight: { anyOf: [{ type: "number" }, text("CSS font-weight")] } },
      },
      preserveColors: flag("Keep the colours of emoji and colour fonts (default true)"),
      perLetter: flag("Fold every letter and emoji from a sheet of its own"),
      label,
      folds,
    }, ["type", "text"], "Text"),
    object({
      type: { type: "string", const: "standard" },
      shape: text("square, strip, diamond or a registered shape"),
      label,
      folds,
    }, ["type", "shape"], "A plain sheet"),
  ],
};

const mark = object({
  target: { type: "integer", minimum: 0, description: "The number of the shape" },
  fold: text("The id of the fold, from folds()"),
}, ["target", "fold"], "Points out the creases of one fold on the paper");

const step = object({
  at: {
    description: "When: chain progress, or every such moment of the fold",
    anyOf: [{ type: "number", minimum: 0 }, choice(["sheet", "strip", "figure"], "A named moment")],
  },
  target: { type: "integer", minimum: 0, description: "Only while folding the shape with this number" },
  scene: object(pick(STYLE), [], "Style from here on"),
  view: look,
}, ["at"], "Style and view at one moment of the fold");

/** `createOrigami`'s options as JSON Schema; the callbacks, being functions, are not in it. */
export const optionsSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Fold UI origami options",
  ...object({
    targets: {
      description: "One shape folds from the start sheet; a list folds from each into the next",
      anyOf: [...target.anyOf!, { type: "array", items: target, minItems: 1 }],
    },
    startShape: text("Sheet a fold starts from: square (default), strip, diamond or a registered shape"),
    morphMode: choice(from.morphMode.enum!, "fold (default) keeps one uncut sheet; cut may cut it"),
    surface: choice(["none", "table"], "table folds on a flat table the paper never passes through; needs morphMode fold"),
    fidelity: object(fidelity, [], "How closely drawings are followed"),
    preserveColors: flag("Print a drawing's own colours on the paper that shows (default false)"),
    mark,
    preset: choice(Object.keys(presets), "Style to start from (default crisp)"),
    scene: object(pick([...STYLE, ...MOTION]), [], "Style on top of the preset"),
    themed: flag("Read the --fold-* custom properties, which win over scene (default true)"),
    steps: { type: "array", items: step, description: "Style and view at moments of the fold, blended in between" },
    view: look,
    orbit: flag("Dragging looks around the paper instead of folding it (default false)"),
    autoplay: flag("Fold once by itself when first seen (default false)"),
    start: { type: "number", minimum: 0, description: "Progress to begin at (default 0)" },
    progress: { type: "number", minimum: 0, description: "Progress set from outside; dragging then no longer folds" },
    scroll: {
      description: "Fold as the page scrolls (default false); a CSS selector names the ancestor whose passing drives it",
      anyOf: [{ type: "boolean" }, text("CSS selector of an ancestor")],
    },
    label: text("Accessible name; gives the canvas a role and keyboard control"),
  }, ["targets"]),
};

const CALLBACKS = ["onStep", "onProgress", "onReport", "onViewChange", "onBaseViewChange"];
/** Taken as they are: only tests need them. */
const INTERNAL = ["clock", "reducedMotion"];

/** Letters to change to get from one word to another. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The known name a misspelt one most likely stands for. */
export function closest(word: string, known: readonly string[]) {
  const plain = (s: string) => s.toLowerCase().replace(/^-*(fold-)?|[-_\s]/g, "");
  const [best] = known
    .map((name) => ({ name, far: distance(plain(word), plain(name)) }))
    .sort((a, b) => a.far - b.far);
  return best && best.far <= Math.max(1, Math.floor(plain(word).length / 3)) ? best.name : undefined;
}

const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;

/** A value short enough to repeat in a message. */
function shown(value: unknown) {
  if (typeof value === "function") return "a function";
  if (typeof value === "number") return String(value);
  const json = JSON.stringify(value) ?? String(value);
  return json.length > 40 ? `${json.slice(0, 37)}…` : json;
}

const typeOf = (value: unknown) =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
const fits = (value: unknown, type: string) =>
  type === "integer" || type === "number"
    ? typeof value === "number" && Number.isFinite(value) && (type === "number" || Number.isInteger(value))
    : typeOf(value) === type;

function wanted(rule: Rule): string {
  if (rule.anyOf) return listed([...new Set(rule.anyOf.map(wanted))]);
  if (rule.enum) return listed(rule.enum.map((word) => `"${word}"`));
  if (rule.pattern) return "a colour as six hex digits, such as #a62c37";
  if (rule.type === "boolean") return "true or false";
  if (rule.type === "array") return "a list";
  if (rule.type === "object") return "an object";
  if (rule.type === "string") return "text";
  const noun = rule.type === "integer" ? "a whole number" : "a number";
  const { minimum, maximum, exclusiveMinimum } = rule;
  if (exclusiveMinimum !== undefined) return `${noun} above ${exclusiveMinimum} and up to ${maximum}`;
  if (minimum !== undefined && maximum !== undefined) return `${noun} from ${minimum} to ${maximum}`;
  return minimum === undefined ? noun : `${noun}, ${minimum} or more`;
}

const inRange = (value: number, { minimum = -Infinity, maximum = Infinity, exclusiveMinimum = -Infinity }: Rule) =>
  value >= minimum && value <= maximum && value > exclusiveMinimum;

/** The alternative a value is meant to be, going by its type and its `type` field. */
function meant(value: unknown, options: readonly Rule[]) {
  const same = options.filter((rule) => rule.type && fits(value, rule.type));
  if (typeOf(value) !== "object" || same.length < 2) return same[0];
  return same.find((rule) => rule.properties?.type?.const === (value as { type?: unknown }).type);
}

function walk(value: unknown, rule: Rule, path: string, problems: string[]) {
  if (rule.anyOf) {
    const branch = meant(value, rule.anyOf);
    if (branch) return walk(value, branch, path, problems);
    const kinds = rule.anyOf.flatMap(({ properties }) => properties?.type?.const ?? []);
    if (typeOf(value) === "object" && kinds.length) {
      const { type } = value as { type?: unknown };
      problems.push(`${path}.type is ${type === undefined ? "missing" : shown(type)}; use ${listed(kinds.map((k) => `"${k}"`))}.`);
    } else problems.push(`${path} is ${shown(value)}; use ${wanted(rule)}.`);
    return;
  }
  if (rule.type && !fits(value, rule.type)) {
    problems.push(`${path} is ${shown(value)}; use ${wanted(rule)}.`);
    return;
  }
  if (typeof value === "number" && !inRange(value, rule)) {
    problems.push(`${path} is ${shown(value)}; use ${wanted(rule)}.`);
  }
  if (typeof value === "string") {
    if (rule.minLength && !value.trim()) problems.push(`${path} is empty.`);
    else if ((rule.enum && !rule.enum.includes(value)) || (rule.pattern && !new RegExp(rule.pattern).test(value))) {
      problems.push(`${path} is ${shown(value)}; use ${wanted(rule)}.`);
    }
  }
  if (Array.isArray(value)) {
    if (rule.minItems && value.length < rule.minItems) problems.push(`${path} is an empty list.`);
    if (rule.items) value.forEach((item, i) => walk(item, rule.items!, `${path}[${i}]`, problems));
  } else if (rule.properties) {
    fields(value as Record<string, unknown>, rule, path, problems);
  } else if (rule.additionalProperties) {
    for (const [key, item] of Object.entries(value as object)) {
      if (item !== undefined) walk(item, rule.additionalProperties, `${path}["${key}"]`, problems);
    }
  }
}

function fields(value: Record<string, unknown>, rule: Rule, path: string, problems: string[]) {
  const known = rule.properties!;
  const at = (key: string) => (path ? `${path}.${key}` : key);
  for (const key of rule.required ?? []) {
    if (value[key] === undefined) problems.push(`${at(key)} is missing.`);
  }
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;
    if (Object.hasOwn(known, key)) walk(item, known[key], at(key), problems);
    else problems.push(`${at(key)} ${whyUnknown(key, path, Object.keys(known))}`);
  }
}

function whyUnknown(key: string, path: string, known: string[]) {
  const inStep = /^steps\[\d+\]\.scene$/.test(path);
  if (path === "scene" || inStep) {
    if (inStep && MOTION.some((name) => name === key)) return "cannot change during a fold; set it in scene.";
    if (key === "text" || key === "font") return "does nothing here; give the text or font to a target.";
    if (key === "morphMode") return "does nothing here; use the morphMode option.";
    if (TEXT_ONLY.includes(key)) return "only works in OrigamiText; leave it out.";
  }
  const near = closest(key, known);
  return near ? `is not an option. Did you mean ${near}?` : `is not an option; use ${listed(known)}.`;
}

/** What only shows when options are read together. */
function together(options: OrigamiOptions, problems: string[]) {
  const { targets, startShape = "square", morphMode, surface, progress, start, steps } = options;
  const cut = morphMode === "cut";
  if (options.scroll && progress !== undefined) {
    problems.push("scroll does nothing while progress is set; leave one of them out.");
  }
  if (options.scroll && options.autoplay) {
    problems.push("autoplay does nothing with scroll; leave one of them out.");
  }
  if (options.scroll && start !== undefined) {
    problems.push("start does nothing with scroll; leave one of them out.");
  }
  if (surface === "table" && cut) {
    problems.push('surface "table" does nothing with morphMode "cut"; leave one of them out.');
  }
  const retimed = (Array.isArray(targets) ? targets : [targets]).some((item) => typeOf(item) === "object" && item.folds);
  if (cut && (retimed || options.mark)) {
    problems.push(`${retimed ? "folds" : "mark"} does nothing with morphMode "cut", which has no separate folds; leave one of them out.`);
  }
  const shapes = listStandardShapes().map(({ id }) => id);
  const named: [string, unknown][] = [["startShape", startShape]];
  const list = Array.isArray(targets) ? targets : [targets];
  list.forEach((item, i) => {
    if (item?.type === "standard") {
      named.push([Array.isArray(targets) ? `targets[${i}].shape` : "targets.shape", item.shape]);
    }
  });
  for (const [path, id] of named) {
    if (typeof id !== "string" || !id.trim() || shapes.includes(id)) continue;
    problems.push(`${path} is ${shown(id)}; use ${listed(shapes.map((s) => `"${s}"`))}, or register it with registerStandardShape first.`);
  }

  // A single shape has the start sheet before it.
  const end = Array.isArray(targets) ? targets.length - 1 : 1;
  if (end < 0) return;
  for (const [path, at] of [["progress", progress], ["start", start]] as const) {
    if (typeof at === "number" && at > end) problems.push(`${path} is ${at}, but the last shape is at ${end}.`);
  }
  const marked = (options.mark as { target?: unknown } | undefined)?.target;
  if (typeof marked === "number" && marked > end) {
    problems.push(`mark.target is ${marked}, but the last shape is number ${end}.`);
  }
  const isSheet = Array.isArray(targets)
    ? targets.map((item) => item?.type === "standard" && item.shape === startShape)
    : [true, false];
  const moments = momentsOf(isSheet, cut);
  (Array.isArray(steps) ? steps : []).forEach((item, i) => {
    const { at, target: number } = (item ?? {}) as { at?: unknown; target?: unknown };
    const path = `steps[${i}]`;
    if (typeof at === "number") {
      if (at > end) problems.push(`${path}.at is ${at}, but the last shape is at ${end}.`);
      if (number !== undefined) problems.push(`${path}.target does nothing when at is a number.`);
      return;
    }
    if (typeof number === "number" && number > end) {
      problems.push(`${path}.target is ${number}, but the last shape is number ${end}.`);
      return;
    }
    if (typeof at !== "string" || !["sheet", "strip", "figure"].includes(at)) return;
    if (at === "figure" && number !== undefined) return;
    if (moments.some((m) => m.moment === at && (number === undefined || m.targets.includes(number as number)))) return;
    problems.push(
      cut && at !== "figure"
        ? `${path}.at is "${at}", which morphMode "cut" never reaches here; use a number.`
        : `${path}.at is "${at}", which this fold never reaches; use a number.`,
    );
  });
}

/**
 * Everything wrong with some options, one plain sentence each; an empty list means all of them have
 * an effect. Takes parsed JSON as well as real options.
 */
export function checkOrigami(options: unknown): string[] {
  if (typeOf(options) !== "object") return [`The options are ${shown(options)}; use an object.`];
  const problems: string[] = [];
  const rest = { ...(options as Record<string, unknown>) };
  for (const key of CALLBACKS) {
    if (rest[key] !== undefined && typeof rest[key] !== "function") {
      problems.push(`${key} is ${shown(rest[key])}; use a function.`);
    }
    delete rest[key];
  }
  for (const key of INTERNAL) delete rest[key];
  fields(rest, optionsSchema, "", problems);
  together(rest as OrigamiOptions, problems);
  return problems;
}

/** What each style setting means, for help text and tables. */
export const describeStyle = (key: StyleKey) => {
  const { description = "", minimum, maximum } = from[key];
  return { description, minimum, maximum };
};
