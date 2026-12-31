/**
 * Dragging the paper to look around it. The front of the table follows the pointer: sideways turns
 * the table, up and down tilts the eye. Arrow keys do the same and Home goes back.
 */
import { prefersReducedMotion, project } from "../paper";
import { OVERHEAD, addView, viewOf, type View } from "./view";

export type OrbitOptions = {
  /** The view on screen now. */
  view: () => View;
  onView: (view: View) => void;
  /** A press that did not drag, or Enter and Space. */
  onTap?: () => void;
  /** Where Home goes back to; straight above when left out. */
  home?: () => View;
};

const KEY_STEP = 5;
/** Degrees a second a release needs to keep turning. */
const FLICK = 40;
/** A pointer that rested this long before letting go did not flick. */
const REST_MS = 60;

const KEYS: Record<string, View> = {
  ArrowLeft: { tilt: 0, turn: KEY_STEP },
  ArrowRight: { tilt: 0, turn: -KEY_STEP },
  ArrowUp: { tilt: KEY_STEP, turn: 0 },
  ArrowDown: { tilt: -KEY_STEP, turn: 0 },
};

/**
 * Keeps what dragging adds apart from the view the fold gives, so both can move at once: the steps
 * of a fold turn the paper on while the visitor looks from somewhere else.
 */
export function lookAround(view?: Partial<View>) {
  let home = viewOf(view);
  let dragged = OVERHEAD;
  let last = home;
  let lastBase = home;
  /** Asks for a new view and drops what was dragged. */
  const set = (next?: Partial<View>) => {
    home = last = lastBase = viewOf(next);
    dragged = OVERHEAD;
  };
  const same = (a: View, b: View) => a.tilt === b.tilt && a.turn === b.turn;
  return {
    /** The view asked for, before steps and dragging. */
    home: () => home,
    /** What dragging has added to it. */
    dragged: () => dragged,
    set,
    /** Returns a way back to the view as it is now. */
    mark() {
      const kept = [home, dragged, last, lastBase] as const;
      return () => {
        [home, dragged, last, lastBase] = kept;
      };
    },
    /**
     * Takes a view from a prop: the one just reported is already on screen and changes nothing.
     * Pass `base = true` when the prop holds the base view rather than the stepped on-screen view.
     */
    place(next?: Partial<View>, base = false) {
      const fresh = !same(viewOf(next), base ? lastBase : last);
      if (fresh) set(next);
      return fresh;
    },
    /** Options for `bindOrbit`. `stepped` turns the view asked for into the one the fold has now. */
    steer: (stepped: (home: View) => View, changed: (view: View, base: View) => void) => ({
      view: () => addView(stepped(home), dragged),
      home: () => stepped(home),
      onView: (next: View) => {
        const from = stepped(home);
        dragged = { tilt: next.tilt - from.tilt, turn: next.turn - from.turn };
        last = next;
        lastBase = addView(home, dragged);
        changed(next, lastBase);
      },
    }),
  };
}

/** Lets `el` be dragged to change the view. Returns a function that stops listening. */
export function bindOrbit(
  el: HTMLElement,
  { view, onView, onTap, home = () => OVERHEAD }: OrbitOptions,
) {
  let active: { id: number; x: number; y: number; t: number; moved: number } | undefined;
  let last = { x: 0, y: 0 };
  let samples: [time: number, x: number, y: number][] = [];
  let frame: number | undefined;

  const stop = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
  /** Degrees per pixel at which the paper's front edge keeps up with the pointer. */
  const rate = () => 180 / Math.PI / Math.max(40, el.clientHeight * 0.35);
  const by = (dx: number, dy: number) => {
    const { tilt, turn } = view();
    onView(viewOf({ tilt: tilt - dy * rate(), turn: turn - dx * rate() }));
  };

  /** Carries on from a release at `vx`, `vy` pixels a second and slows to rest. */
  const glide = (vx: number, vy: number) => {
    const [x, y] = [project(vx), project(vy)];
    const start = performance.now();
    let done = 0;
    const tick = (now: number) => {
      const share = 1 - 0.998 ** Math.max(0, now - start);
      by(x * (share - done), y * (share - done));
      done = share;
      frame = Math.hypot(x, y) * (1 - share) > 0.2 ? requestAnimationFrame(tick) : undefined;
    };
    frame = requestAnimationFrame(tick);
  };

  const down = (e: PointerEvent) => {
    if (active || (e.pointerType === "mouse" && e.button !== 0)) return;
    el.setPointerCapture(e.pointerId);
    stop();
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 };
    last = { x: e.clientX, y: e.clientY };
    samples = [[e.timeStamp, e.clientX, e.clientY]];
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== active?.id) return;
    active.moved = Math.max(active.moved, Math.hypot(e.clientX - active.x, e.clientY - active.y));
    by(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    samples.push([e.timeStamp, e.clientX, e.clientY]);
    while (samples.length > 2 && e.timeStamp - samples[0][0] > 100) samples.shift();
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== active?.id) return;
    const tap = active.moved < 6 && e.timeStamp - active.t < 300;
    active = undefined;
    if (e.type !== "pointerup") return;
    if (tap) return onTap?.();
    const [t0, x0, y0] = samples[0];
    const [t1, x1, y1] = samples[samples.length - 1];
    if (e.timeStamp - t1 > REST_MS || t1 - t0 < 1 || prefersReducedMotion()) return;
    const [vx, vy] = [((x1 - x0) / (t1 - t0)) * 1000, ((y1 - y0) / (t1 - t0)) * 1000];
    if (Math.hypot(vx, vy) * rate() > FLICK) glide(vx, vy);
  };
  const back = () => {
    stop();
    onView(viewOf(home()));
  };
  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = KEYS[e.key];
    if (step) {
      stop();
      const { tilt, turn } = view();
      onView(viewOf({ tilt: tilt + step.tilt, turn: turn + step.turn }));
    } else if (e.key === "Home") back();
    else if (e.key === "Enter" || e.key === " ") {
      if (!e.repeat) onTap?.();
    } else return;
    e.preventDefault();
  };

  const events = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", up],
    ["lostpointercapture", up],
    ["keydown", key],
  ] as const;
  for (const [type, fn] of events) el.addEventListener(type, fn as EventListener);
  // A finger moving up or down tilts the paper; otherwise the browser takes it to scroll the page.
  const { touchAction } = el.style;
  el.style.touchAction = "none";
  return () => {
    stop();
    el.style.touchAction = touchAction;
    for (const [type, fn] of events) el.removeEventListener(type, fn as EventListener);
  };
}

/** What a canvas that can be looked around needs besides its picture: focus, a role and a hint. */
export const orbitProps = (label: string) =>
  ({
    role: "application",
    tabIndex: 0,
    "aria-label": `${label}. Drag or use the arrow keys to look around, Home to go back.`,
  }) as const;
