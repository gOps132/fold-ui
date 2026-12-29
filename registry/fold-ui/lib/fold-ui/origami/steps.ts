/**
 * Style for each step of a fold. A step names a moment of the fold and the style there, like a CSS
 * keyframe: each setting blends between the steps that set it, and the base style holds both ends.
 */
import { PLEAT_SHARE } from "./band-sheet";
import { parseColor } from "./color";
import { schema, type Scene } from "./engine";
import { MAX_TILT, viewOf, type View } from "./view";

/** The whole sheet lying flat, the sheet pleated into a strip, or a finished figure. */
export type Moment = "sheet" | "strip" | "figure";

/** A named moment of a compiled chain, and the targets the paper is folding into or out of there. */
export type TimedMoment = { at: number; moment: Moment; targets: number[] };

/** The scene settings that style folded paper and may change while it folds. */
export const STYLE = [
  "paper", "back", "shading", "light", "ambient", "shadow",
  "lines", "lineWidth", "overlay", "thickness", "grain",
] as const;
export type StyleKey = (typeof STYLE)[number];
/** The part of a scene that can change while the paper folds. */
export type StepStyle = Pick<Scene, StyleKey>;

export type FoldStep = {
  /** Style from here on; settings left out keep blending between the steps that name them. */
  scene?: Partial<StepStyle>;
  /** Where the paper is seen from here. `turn` counts on past 180: 0 to 360 is a full spin. */
  view?: Partial<View>;
} & (
  | { /** Chain progress, 0 to the number of targets less one. */ at: number }
  | { /** Every such moment of the chain. */ at: Moment; /** Only while folding this target. */ target?: number }
);

/** The named moments of a chain, in order. `isSheet` tells which targets are the start sheet itself. */
export function momentsOf(
  isSheet: boolean[],
  cut = false,
  /** How much of its fold a target takes to become a strip. */
  pressed: (target: number) => number = () => PLEAT_SHARE,
): TimedMoment[] {
  const moments: TimedMoment[] = [];
  isSheet.forEach((sheet, k) => {
    const beside = [k - 1, k, k + 1].filter((j) => j === k || isSheet[j] === false);
    moments.push({ at: k, moment: sheet ? "sheet" : "figure", targets: sheet ? beside : [k] });
    if (cut || k + 1 >= isSheet.length) return;
    // A fold between two figures goes back to the sheet halfway, so each has half the way.
    const [out, into] = [!sheet, !isSheet[k + 1]];
    const half = out && into ? 0.5 : 1;
    if (out) moments.push({ at: k + half * (1 - pressed(k)), moment: "strip", targets: [k] });
    if (out && into) moments.push({ at: k + 0.5, moment: "sheet", targets: [k, k + 1] });
    if (into) moments.push({ at: k + 1 - half * (1 - pressed(k + 1)), moment: "strip", targets: [k + 1] });
  });
  return moments;
}

type Timeline = { moments: readonly TimedMoment[]; maxProgress: number };
type Stop<T> = { at: number; value: T };

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where on the chain a step applies. */
function placesOf(step: FoldStep, { moments, maxProgress }: Timeline): number[] {
  if (finite(step.at)) return [within(step.at, 0, maxProgress)];
  const { at, target } = step as { at: Moment; target?: number };
  // Asked for by number, the start sheet counts as the finished figure too.
  if (at === "figure" && target !== undefined) {
    return moments.some((s) => s.at === target) && Number.isInteger(target) ? [target] : [];
  }
  return moments
    .filter((s) => s.moment === at && (target === undefined || s.targets.includes(target)))
    .map((s) => s.at);
}

/** What the steps set one setting to, in order. Of two at the same moment the later one wins. */
function stopsOf<T>(
  steps: readonly FoldStep[],
  chain: Timeline,
  read: (step: FoldStep) => T | undefined,
): Stop<T>[] {
  const found = new Map<number, Stop<T>>();
  for (const step of Array.isArray(steps) ? steps : []) {
    const value = step ? read(step) : undefined;
    if (value === undefined) continue;
    for (const at of placesOf(step, chain)) found.set(Math.round(at * 1e6), { at, value });
  }
  return [...found.values()].sort((a, b) => a.at - b.at);
}

/** The base style holds the ends of the chain that no step sets. */
function withEnds<T>(stops: Stop<T>[], base: T, end: number): Stop<T>[] {
  const all = [...stops];
  if (all[0].at > 1e-6) all.unshift({ at: 0, value: base });
  if (all[all.length - 1].at < end - 1e-6) all.push({ at: end, value: base });
  return all;
}

/** The stretch of the chain `x` is on: its first stop, and how far along it is, 0 to 1. */
function stretchAt<T>(stops: Stop<T>[], x: number): [k: number, u: number] {
  let k = 0;
  while (k < stops.length - 2 && x > stops[k + 1].at) k++;
  if (stops.length < 2) return [0, 0];
  return [k, within((x - stops[k].at) / (stops[k + 1].at - stops[k].at), 0, 1)];
}

/** Smooth through every stop, and never past the values on either side (Fritsch and Carlson). */
function blend(stops: Stop<number>[], x: number): number {
  const [k, u] = stretchAt(stops, x);
  if (u === 0) return stops[k].value;
  if (u === 1) return stops[k + 1].value;
  const wide = (i: number) => stops[i + 1].at - stops[i].at;
  const rise = (i: number) => (stops[i + 1].value - stops[i].value) / wide(i);
  const slope = (i: number) => {
    if (i === 0) return rise(0);
    if (i === stops.length - 1) return rise(i - 1);
    const [before, after] = [rise(i - 1), rise(i)];
    if (before * after <= 0) return 0;
    const [a, b] = [2 * wide(i) + wide(i - 1), wide(i) + 2 * wide(i - 1)];
    return (a + b) / (a / before + b / after);
  };
  const [from, to] = [stops[k].value, stops[k + 1].value];
  const eased = u * u * (3 - 2 * u);
  return (
    from + (to - from) * eased +
    wide(k) * u * (1 - u) * ((1 - u) * slope(k) - u * slope(k + 1))
  );
}

/** The nearer of the two stops, so a switch flips halfway. */
function nearest<T>(stops: Stop<T>[], x: number): T {
  const [k, u] = stretchAt(stops, x);
  return stops[u < 0.5 ? k : k + 1].value;
}

/** Directions counted on from the one before, so the light swings the shorter way round. */
function shorterWay(stops: Stop<number>[]): Stop<number>[] {
  let last = stops[0].value;
  return stops.map(({ at, value }) => {
    const turn = (((value - last) % 360) + 540) % 360 - 180;
    last += turn;
    return { at, value: last };
  });
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The colour at `x`. The base may be any CSS colour; one that cannot be read switches halfway. */
function colourAt(stops: Stop<string>[]): (x: number) => string {
  const read = stops.map(({ at, value }) => ({ at, value: parseColor(value)?.hex }));
  if (read.some(({ value }) => !value)) return (x) => nearest(stops, x);
  const tracks = [0, 1, 2].map((c) => read.map(({ at, value }) => ({ at, value: channels(value!)[c] })));
  return (x) =>
    `#${tracks.map((track) => Math.round(blend(track, x)).toString(16).padStart(2, "0")).join("")}`;
}

/** A value for one style setting: numbers are brought into range and anything unusable is left out. */
export function usable(key: StyleKey, value: unknown): string | number | boolean | undefined {
  const rule = schema.properties[key];
  if (rule.type === "number") {
    return finite(value) ? within(value, rule.minimum, rule.maximum) : undefined;
  }
  if (rule.type === "boolean") return typeof value === "boolean" ? value : undefined;
  return typeof value === "string" && new RegExp(rule.pattern).test(value) ? value : undefined;
}

/**
 * The scene at each moment of a chain. Without steps that is always `base` itself. `grain` is the
 * strongest the paper's grain gets.
 */
export function stepScene(chain: Timeline, base: Scene, steps: readonly FoldStep[] = []) {
  const end = chain.maxProgress;
  let grain = base.grain;
  const tracks = STYLE.flatMap((key): [StyleKey, (x: number) => string | number | boolean][] => {
    const own = stopsOf(steps, chain, (step) => usable(key, step.scene?.[key]));
    if (!own.length) return [];
    const stops = withEnds<string | number | boolean>(own, base[key], end);
    if (key === "grain") grain = Math.max(...stops.map((s) => s.value as number));
    if (key === "paper" || key === "back") {
      return [[key, colourAt(stops as Stop<string>[])]];
    }
    if (key === "lines" || key === "overlay") return [[key, (x) => nearest(stops, x)]];
    if (key !== "light") return [[key, (x) => blend(stops as Stop<number>[], x)]];
    const turned = shorterWay(stops as Stop<number>[]);
    return [[key, (x) => (((blend(turned, x) % 360) + 360) % 360)]];
  });
  const at = (progress: number): Scene =>
    tracks.length
      ? { ...base, ...Object.fromEntries(tracks.map(([key, value]) => [key, value(progress)])) }
      : base;
  return { at, grain };
}

/** The view at each moment of a chain, for a `base` view that may change at any time. */
export function stepView(chain: Timeline, steps: readonly FoldStep[] = []) {
  const read = (key: keyof View) =>
    stopsOf(steps, chain, ({ view }) => {
      const angle = view?.[key];
      if (!finite(angle)) return undefined;
      return key === "tilt" ? within(angle, 0, MAX_TILT) : angle;
    });
  const [tilts, turns] = [read("tilt"), read("turn")];
  return (progress: number, base?: Partial<View>): View => {
    const { tilt, turn } = viewOf(base);
    const at = (stops: Stop<number>[], value: number) =>
      stops.length ? blend(withEnds(stops, value, chain.maxProgress), progress) : value;
    return viewOf({ tilt: at(tilts, tilt), turn: at(turns, turn) });
  };
}
