import * as React from "react";

/**
 * The material every fold-ui piece shares: paper colours, the crease
 * shadow, how a hinged panel foreshortens, and the spring that moves it.
 *
 * Components fold one flat panel about one crease. The origami engine folds
 * many. Both shade a face by its angle the same way and move on the same
 * closed-form spring, so a drawer and a folded word settle alike.
 */
/**
 * Default two-sided paper: Black and Carmine Red from Sanzo Wada's
 * combination 221. Set `--fold-face`, `--fold-back` and `--fold-crease` in
 * your theme to change it everywhere.
 */
export const paper = {
  face: "#111314",
  back: "#a62c37",
  /** "r g b" triplet used inside rgb(), so alpha can vary per frame. */
  crease: "var(--fold-crease, 17 19 20)",
} as const;

/** The theme's paper colours as hex, for canvas drawing. */
export function themePaper(element?: Element | null) {
  const target = element ?? globalThis.document?.documentElement;
  if (!target) return { face: paper.face, back: paper.back, textile: "", ground: "" };
  const style = getComputedStyle(target);
  const hex = (name: string, fallback: string) => {
    const value = style.getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  };
  return {
    face: hex("--fold-face", paper.face),
    back: hex("--fold-back", paper.back),
    /** The theme's cloth (`--fold-textile`), or empty when it names none. */
    textile: style.getPropertyValue("--fold-textile").trim(),
    /** The colour the word is read against: the nearest painted ancestor. */
    ground: groundOf(target),
  };
}

/** Hex of the first opaque background at or above `element`; empty if none. */
export function groundOf(element: Element) {
  for (let el: Element | null = element; el; el = el.parentElement) {
    const m = getComputedStyle(el).backgroundColor.match(/^rgba?\(([^)]+)\)$/);
    if (!m) continue;
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (a < 1) continue;
    return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  }
  return "";
}

export type SpringConfig = {
  /** Damping ratio: 1 settles without overshoot, lower values bounce. */
  damping: number;
  /** Seconds for an undamped cycle; lower is snappier. Not a duration. */
  response: number;
};

/** Critically damped: the default for anything that was not flicked. */
export const settle: SpringConfig = { damping: 1, response: 0.38 };
/** A little bounce, only after a gesture that carried momentum. */
export const flick: SpringConfig = { damping: 0.8, response: 0.34 };

/**
 * Advance a damped spring by `dt` seconds with the closed-form solution, so
 * the result depends only on the inputs, not on the frame rate.
 */
export function stepSpring(
  x: number,
  v: number,
  target: number,
  { damping, response }: SpringConfig,
  dt: number,
): [number, number] {
  const w = (2 * Math.PI) / response,
    z = Math.min(1, damping),
    x0 = x - target;
  const decay = Math.exp(-z * w * dt);
  if (z >= 1) {
    const b = v + w * x0;
    return [target + decay * (x0 + b * dt), decay * (v - w * b * dt)];
  }
  const wd = w * Math.sqrt(1 - z * z),
    b = (v + z * w * x0) / wd;
  const c = Math.cos(wd * dt),
    s = Math.sin(wd * dt);
  return [
    target + decay * (x0 * c + b * s),
    decay * ((b * wd - z * w * x0) * c - (x0 * wd + z * w * b) * s),
  ];
}

/** Where a release at `velocity` (units per second) would coast to. */
export const project = (velocity: number, rate = 0.998) =>
  ((velocity / 1000) * rate) / (1 - rate);

const BAND = 0.55;
/** Resistance past 0 and 1: follows less the further it goes. */
export function rubberband(t: number) {
  if (t >= 0 && t <= 1) return t;
  const d = t < 0 ? -t : t - 1,
    r = (d * BAND) / (1 + BAND * d);
  return t < 0 ? -r : 1 + r;
}
/** Inverse of rubberband, so a grab past an edge continues without a jump. */
export function unband(p: number) {
  if (p >= 0 && p <= 1) return p;
  const r = Math.min(p < 0 ? -p : p - 1, 0.99),
    d = r / (BAND * (1 - r));
  return p < 0 ? -d : 1 + d;
}

const RAD = Math.PI / 180;

/**
 * Height on screen of a panel `length` px long, hinged at its top edge and
 * turned `angle` degrees away from the viewer, under `perspective` px.
 */
export function projectedLength(
  length: number,
  angle: number,
  perspective: number,
) {
  const a = Math.abs(angle) * RAD;
  if (a >= Math.PI / 2) return 0;
  return (length * Math.cos(a) * perspective) /
    (perspective + length * Math.sin(a));
}

/**
 * The angle at which a hinged panel of `length` px covers `visible` px, so
 * layout can shrink by exactly what the fold hides: no gap, no overlap.
 */
export function angleForLength(
  length: number,
  visible: number,
  perspective: number,
) {
  if (visible >= length) return 0;
  if (visible <= 0 || length <= 0) return 90;
  let lo = 0,
    hi = 90;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (projectedLength(length, mid, perspective) > visible) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * How much a face turned `angle` degrees from the viewer darkens, 0 to 1.
 * Light comes from above and in front, so a flat face keeps its colour and
 * a face turned edge-on loses most of it.
 */
export function shade(angle: number) {
  return 1 - Math.cos(Math.min(90, Math.abs(angle)) * RAD);
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const REDUCE = "(prefers-reduced-motion: reduce)";
export function prefersReducedMotion() {
  return !!globalThis.matchMedia?.(REDUCE).matches;
}
/** For useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false). */
export function subscribeReducedMotion(change: () => void) {
  const query = globalThis.matchMedia?.(REDUCE);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
}
/**
 * The one reduced-motion switch. Every component reads it here; none queries
 * the media itself. False on the server and on first paint.
 */
export function useReducedMotion() {
  return React.useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}
/** Reduced motion replaces a fold with a cross-fade this long. */
export const FADE_MS = 180;

export type SpringValue = {
  get(): number;
  /** Retarget from the live value and velocity. */
  to(target: number, options?: Partial<SpringConfig> & { velocity?: number }): void;
  /** Jump without animating. */
  set(value: number): void;
  stop(): void;
};

/**
 * One spring-driven number. `onChange` runs every frame with the live value;
 * retargeting mid-flight keeps the velocity, so reversals never jolt.
 */
export function createSpring(
  initial: number,
  onChange: (value: number) => void,
  config: SpringConfig = settle,
): SpringValue {
  let x = initial,
    v = 0,
    target = initial,
    spring = config,
    frame = 0,
    last = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    [x, v] = stepSpring(x, v, target, spring, dt);
    if (Math.abs(x - target) < 1e-4 && Math.abs(v) < 1e-3) {
      x = target;
      v = 0;
      frame = 0;
    } else frame = requestAnimationFrame(tick);
    onChange(x);
  };
  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
  return {
    get: () => x,
    to(next, options = {}) {
      target = next;
      spring = { ...config, ...options };
      if (options.velocity !== undefined) v = options.velocity;
      if (typeof requestAnimationFrame !== "function") return this.set(next);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    set(value) {
      stop();
      x = target = value;
      v = 0;
      onChange(x);
    },
    stop,
  };
}
