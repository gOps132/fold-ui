import { BandSheet, PLEAT_SHARE } from "./band-sheet";
import type { FoldProgram } from "./program";
import type { Joint, Point } from "./geometry";

/** When one fold happens, as shares of the whole fold: 0 is the flat sheet, 1 the finished figure. */
export type FoldTiming = { start: number; length: number };

/**
 * What a fold does: "pleat" turns the sheet into a strip, "turn" folds the strip over, "wall" takes
 * it across a gap standing up, and "fold" is one step of a sheet that folds directly.
 */
export type FoldKind = "pleat" | "turn" | "wall" | "fold";

/** One fold of a sheet as the solver found it. */
export type SheetFold = FoldTiming & { kind: FoldKind; /** Where it creases the flat sheet. */ creases: Joint[] };

/** One fold of a target, in the order they are made. */
export type Fold = SheetFold & {
  /** Names the fold in the target's `folds`. */
  id: string;
  /** The letter it folds, in text that folds letter by letter. */
  letter?: string;
  /** When it happens without any change. */
  usual: FoldTiming;
  /** Chain progress at which it begins and ends. Runs backwards for the first shape of a chain. */
  from: number;
  to: number;
};

/** One fold to point out on the paper. */
export type FoldMark = { /** Which target it belongs to, from 0. */ target: number; /** Its `id`. */ fold: string };

/** A moment of a retimed fold in the time of the fold as solved. */
export type PaperTime = {
  t: number;
  /** How far each crease of the strip has turned, when they do not all turn together. */
  turns?: number[];
};

const TINY = 1e-9;
/** The shortest a fold can get. */
const SHORTEST = 0.02;
/** Turns nobody placed always keep this much of the fold. */
const ROOM = 0.1;

/** Moments looked at for paper running into paper are no further apart than this. */
const STEP = 0.005;
const PASSES = [0, 4, 2, 6, 1, 5, 3, 7];

const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => {
  const x = within(v, 0, 1);
  return x * x * (3 - 2 * x);
};
const endOf = ({ start, length }: FoldTiming) => start + length;
const same = (a: FoldTiming, b: FoldTiming) =>
  Math.abs(a.start - b.start) < TINY && Math.abs(a.length - b.length) < TINY;

type Pins = Map<number, FoldTiming>;
/** Where a fold may start, and between which moments it has to end. */
type Bounds = { start: number; end: [number, number]; least: number };

/** The way a target folds, and how its folds can be moved in time. */
export type Schedule = {
  folds: (SheetFold & { /** Which of the program's sheets it creases. */ phase: number })[];
  /** When every fold happens with some of them placed by hand. */
  settle(pins: Pins): FoldTiming[];
  /** The timing nearest to `wanted` that keeps the paper clear, next to the other placed folds. */
  limit(index: number, wanted: FoldTiming, pins: Pins): FoldTiming;
  /** Keeps every change that is possible and limits the others. */
  fit(changes: Record<string, FoldTiming>): Pins;
  /** The time of the fold as solved at `t`. */
  timeOf(times: FoldTiming[]): (t: number) => PaperTime;
};

const isTiming = (v: unknown): v is FoldTiming =>
  !!v && Number.isFinite((v as FoldTiming).start) && Number.isFinite((v as FoldTiming).length);

/** Move a fold as little as possible to where it may be. A fold that only gets longer stays put. */
function place(wanted: FoldTiming, now: FoldTiming, { start: first, end: [soonest, latest], least }: Bounds) {
  const length = within(wanted.length, least, latest - first);
  const kept = Math.abs(wanted.start - now.start) < TINY;
  const start = kept
    ? within(wanted.start, first, latest - least)
    : within(wanted.start, Math.max(first, Math.min(soonest - length, latest - length)), latest - length);
  return { start, length: within(start + length, Math.max(soonest, start + least), latest) - start };
}

function fitWith(schedule: Pick<Schedule, "folds" | "limit">, changes: Record<string, FoldTiming>): Pins {
  const pins: Pins = new Map();
  schedule.folds.forEach((_, i) => {
    const wanted = Object.hasOwn(changes, i) ? changes[i] : undefined;
    if (isTiming(wanted)) pins.set(i, schedule.limit(i, wanted, pins));
  });
  return pins;
}

/**
 * Folds that come one after another. Folds nobody placed share the time between the placed ones as
 * they did before. The paper only ever takes shapes it takes anyway, so nothing new can collide.
 */
function inOrder(folds: Schedule["folds"]): Schedule {
  const least = Math.min(SHORTEST, 0.5 / folds.length);

  const settle = (pins: Pins) => {
    const times: FoldTiming[] = [];
    let begin = 0;
    for (let i = 0; i < folds.length; ) {
      const pin = pins.get(i);
      if (pin) {
        times[i++] = pin;
        begin = endOf(pin);
        continue;
      }
      let j = i;
      let total = 0;
      while (j < folds.length && !pins.has(j)) total += folds[j++].length;
      const share = ((pins.get(j)?.start ?? 1) - begin) / Math.max(total, TINY);
      for (; i < j; i++) {
        times[i] = { start: begin, length: folds[i].length * share };
        begin += times[i].length;
      }
    }
    return times;
  };

  const limit = (index: number, wanted: FoldTiming, pins: Pins) => {
    let [before, after] = [index - 1, index + 1];
    while (before >= 0 && !pins.has(before)) before--;
    while (after < folds.length && !pins.has(after)) after++;
    const start = (before < 0 ? 0 : endOf(pins.get(before)!)) + least * (index - before - 1);
    const latest = (pins.get(after)?.start ?? 1) - least * (after - index - 1);
    const others = new Map(pins);
    others.delete(index);
    const now = pins.get(index) ?? settle(others)[index];
    // Saved times are rounded, so the room left can fall a hair short of `least`.
    const room = latest - start;
    if (room <= 0) return now;
    return place(wanted, now, { start, end: [0, latest], least: Math.min(least, room) });
  };

  const timeOf = (times: FoldTiming[]) => (t: number): PaperTime => {
    if (t <= 0 || t >= 1) return { t: within(t, 0, 1) };
    let paper = 0;
    for (let i = 0; i < folds.length; i++) {
      if (t < times[i].start) break;
      const share = Math.min(1, (t - times[i].start) / Math.max(times[i].length, TINY));
      paper = folds[i].start + folds[i].length * share;
      if (share < 1) break;
    }
    return { t: paper };
  };

  const schedule = { folds, settle, limit, timeOf };
  return { ...schedule, fit: (changes) => fitWith(schedule, changes) };
}

/**
 * A pleated strip, whose turns can overlap. Every turn hangs from the one before it on its way out
 * from the piece that stays put, so it never ends before that one: folded over any earlier, it would
 * lie on the wrong side. Everything else is up to whether the paper stays clear of itself.
 */
function strip(sheet: BandSheet, folds: Schedule["folds"]): Schedule {
  const { arms, turnOf, turnsEnd } = sheet;
  const pleats = folds[0]?.kind === "pleat";
  const isTurn = (i: number) => i > 0 || !pleats;

  /** The folds on the way in to the piece that stays put, and those further out. */
  const around = (index: number) => {
    const [nearer, farther] = [new Set<number>(), new Set<number>()];
    for (const arm of arms) {
      const at = arm.indexOf(index);
      if (at < 0) continue;
      arm.slice(0, at).forEach((i) => nearer.add(i));
      arm.slice(at + 1).forEach((i) => farther.add(i));
    }
    return { nearer, farther };
  };
  const ways = folds.map((_, i) => around(i));
  const placed = (pins: Pins, of: Set<number>) => [...of].flatMap((i) => pins.get(i) ?? []);

  const settle = (pins: Pins) => {
    const pressed = pleats ? endOf(pins.get(0) ?? folds[0]) : PLEAT_SHARE;
    return folds.map((fold, i): FoldTiming => {
      const pin = pins.get(i);
      if (pin) return pin;
      if (!isTurn(i)) return { start: fold.start, length: fold.length };
      const start = Math.max(pressed, ...placed(pins, ways[i].nearer).map((p) => p.start));
      return { start, length: Math.min(turnsEnd, ...placed(pins, ways[i].farther).map(endOf)) - start };
    });
  };

  const timeOf = (times: FoldTiming[]) => {
    const turning = times.filter((_, i) => isTurn(i));
    const pressed = pleats ? times[0] : undefined;
    const first = turning.length ? Math.min(...turning.map((f) => f.start)) : pressed ? endOf(pressed) : PLEAT_SHARE;
    const last = turning.length ? Math.max(...turning.map(endOf)) : turnsEnd;
    const { start, length } = pressed ?? { start: 0, length: first };
    const together = turning.every((f) => same(f, turning[0]));
    return (t: number): PaperTime => {
      if (t <= 0 || t >= 1) return { t: within(t, 0, 1) };
      if (t <= first) return { t: PLEAT_SHARE * within((t - start) / Math.max(length, TINY), 0, 1) };
      // Whatever the strip does after its turns comes after the last of them here too.
      if (t > last && turnsEnd < 1) return { t: turnsEnd + (1 - turnsEnd) * ((t - last) / Math.max(1 - last, TINY)) };
      const paper = PLEAT_SHARE + (turnsEnd - PLEAT_SHARE) * within((t - first) / Math.max(last - first, TINY), 0, 1);
      if (together || paper >= turnsEnd) return { t: paper };
      return { t: paper, turns: turnOf.map((i) => smooth((t - times[i].start) / times[i].length)) };
    };
  };

  const clear = (pins: Pins) => {
    const times = settle(pins);
    const at = timeOf(times);
    const turning = times.filter((_, i) => isTurn(i));
    if (turning.every((f) => same(f, turning[0]))) return true;
    // Between two of these moments no turn starts or ends, so none can slip past unseen.
    const marks = [...new Set(turning.flatMap((f) => [f.start, endOf(f)]))].sort((a, b) => a - b);
    const moments = marks.slice(1).flatMap((to, i) => {
      const gap = to - marks[i];
      const steps = gap > TINY ? Math.max(6, Math.ceil(gap / STEP)) : 0;
      return Array.from({ length: steps }, (_, n) => marks[i] + (gap * (n + 0.5)) / steps);
    });
    // Far apart first, so a bad motion is turned down quickly. Each pass fills in the one before.
    for (const first of PASSES)
      for (let n = first; n < moments.length; n += PASSES.length)
        if (!sheet.isClear(at(moments[n]))) return false;
    return true;
  };

  const limit = (index: number, wanted: FoldTiming, pins: Pins) => {
    const others = new Map(pins);
    others.delete(index);
    const now = pins.get(index) ?? settle(others)[index];
    const starts = [...others].flatMap(([i, pin]) => (isTurn(i) ? [pin.start] : []));
    const bounds: Bounds = isTurn(index)
      ? {
          start: pleats ? endOf(others.get(0) ?? folds[0]) : 0,
          end: [
            Math.max(0, ...placed(others, ways[index].nearer).map(endOf)),
            Math.min(turnsEnd, ...placed(others, ways[index].farther).map(endOf)),
          ],
          least: SHORTEST,
        }
      : { start: 0, end: [0, Math.min(turnsEnd - ROOM, ...starts)], least: SHORTEST };
    if (bounds.end[1] - bounds.start < SHORTEST) return now;
    const near = place(wanted, now, bounds);
    const works = (timing: FoldTiming) => clear(new Map(others).set(index, timing));
    if (same(near, now) || works(near)) return near;
    const toward = (share: number) =>
      place(
        {
          start: near.start + (now.start - near.start) * share,
          length: near.length + (now.length - near.length) * share,
        },
        now,
        bounds,
      );
    const tries = 16;
    for (let k = 1; k < tries; k++) {
      if (!works(toward(k / tries))) continue;
      let [bad, good] = [(k - 1) / tries, k / tries];
      for (let n = 0; n < 4; n++) {
        const half = (bad + good) / 2;
        if (works(toward(half))) good = half;
        else bad = half;
      }
      return toward(good);
    }
    return now;
  };

  const fit = (changes: Record<string, FoldTiming>) => {
    const known = folds.flatMap((_, i) => (isTiming(changes[i]) ? [[i, changes[i]] as const] : []));
    // Timings that were limited before are fine together, whatever order they were set in.
    const all: Pins = new Map(known.map(([i, { start, length }]) => [i, { start, length }]));
    const pressed = pleats ? endOf(all.get(0) ?? folds[0]) : 0;
    const fits = known.every(([i, pin]) =>
      pin.length >= SHORTEST - TINY && pin.start >= (isTurn(i) ? pressed : 0) - TINY &&
      endOf(pin) <= (isTurn(i) ? turnsEnd : turnsEnd - ROOM) + TINY &&
      placed(all, ways[i].nearer).every((p) => endOf(p) <= endOf(pin) + TINY));
    return fits && clear(all) ? all : fitWith({ folds, limit }, changes);
  };

  return { folds, settle, limit, timeOf, fit };
}

/** The folds of a program and how they can be timed. Undefined when it has no separate folds. */
export function scheduleOf(program: FoldProgram): Schedule | undefined {
  const { phases } = program;
  const [first] = phases;
  const only = phases.length === 1 ? first.sheet.uncutSheet : undefined;
  if (only instanceof BandSheet) {
    const folds = only.folds().map((fold) => ({ ...fold, phase: 0 }));
    return folds.length ? strip(only, folds) : undefined;
  }
  const folds: Schedule["folds"] = [];
  for (const [phase, { sheet, from, to, reverse }] of phases.entries()) {
    if (!sheet.uncutSheet || reverse) return undefined;
    let own = sheet.uncutSheet.folds();
    if (sheet.uncutSheet instanceof BandSheet) {
      // After another sheet the strip only turns as a whole.
      const turns = own.filter((f) => f.kind !== "pleat");
      const whole = { kind: "turn" as const, creases: turns.flatMap((f) => f.creases), start: PLEAT_SHARE, length: 1 - PLEAT_SHARE };
      own = [...own.filter((f) => f.kind === "pleat"), ...(turns.length ? [whole] : [])];
    }
    for (const fold of own)
      folds.push({ ...fold, start: from + fold.start * (to - from), length: fold.length * (to - from), phase });
  }
  return folds.length ? inOrder(folds) : undefined;
}

/** The part of a crease that lies on a convex panel. */
export function creaseOn(poly: Point[], [a, b]: Joint): Joint | undefined {
  let area = 0;
  poly.forEach(([x, y], i) => {
    const [u, v] = poly[(i + 1) % poly.length];
    area += x * v - u * y;
  });
  const side = Math.sign(area);
  const near = 1e-6 * Math.sqrt(Math.abs(area));
  let [from, to] = [0, 1];
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i];
    const [u, v] = poly[(i + 1) % poly.length];
    const long = Math.hypot(u - x, v - y);
    if (long < 1e-12) continue;
    const off = ([px, py]: Point) => (side * ((u - x) * (py - y) - (v - y) * (px - x))) / long + near;
    const [p, q] = [off(a), off(b)];
    if (p < 0 && q < 0) return undefined;
    if (p < 0) from = Math.max(from, p / (p - q));
    if (q < 0) to = Math.min(to, p / (p - q));
  }
  const at = (s: number): Point => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
  return (to - from) * Math.hypot(b[0] - a[0], b[1] - a[1]) > 10 * near ? [at(from), at(to)] : undefined;
}
