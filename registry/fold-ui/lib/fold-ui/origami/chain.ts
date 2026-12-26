/**
 * Origami Chain Engine & Renderer.
 *
 * Morphes through an ordered chain of targets `A -> B -> C -> D -> E` with
 * continuous progress `0 .. n - 1`:
 * - Letters, SVGs, and standard shapes (square sheet, letter strip, diamond)
 *   are all first-class `OrigamiTarget`s.
 * - Each step `k -> k + 1` ends in the exact state that step `k + 1 -> k + 2`
 *   starts from (zero jump or discontinuity at step boundaries).
 * - In "fold" mode (default), paper area is conserved (= STANDARD_AREA within
 *   1e-6) across the entire chain via pure 3D hinge rotations (hinge gaps
 *   < 1e-12, zero 2D scale tricks).
 * - In "cut" mode, panels are cut along edges for direct overlap-preserving
 *   morphs between consecutive targets.
 * - Supports springs, direct manipulation (drag/flick/tap), and
 *   `prefers-reduced-motion` cross-fades.
 */
import {
  FADE_MS,
  project,
  rubberband,
  stepSpring,
  unband,
} from "../paper";
import {
  presets,
  type Clock,
  type MorphMode,
  type Scene,
  type Spring,
} from "./engine";
import { PLEAT_SHARE } from "./band";
import { compileLetters } from "./letters";
import { creaseOn, scheduleOf, type Fold, type FoldMark, type FoldTiming, type PaperTime, type Schedule } from "./fold-timing";
import { flat, map, type Joint, type Point, type Pose } from "./geometry";
import { EM } from "./layout";
import { faceLight, materialsFor, room, turnedToViewer } from "./material";
import {
  AREA_NORMALIZATION_RULE,
  STANDARD_AREA,
  compileCutMorph,
  cutBox,
  cutVerts,
  compileFromStandardStart,
  evaluateProgram,
  evaluateSheet,
  getStandardShape,
  normalizeRegionsToBox,
  phaseAt,
  resolveTarget,
  standardTarget,
  type CreaseSheet,
  type EvaluatedFrame,
  type EvaluatedPanel,
  type FoldProgram,
  type OrigamiTarget,
  type ResolveOptions,
  type SheetLook,
  type StandardShapeId,
} from "./morph";
import { manyColours, outlineOf, placed as movedTo, placement, printed, printsOn, swell, type Print } from "./print";
import type { PolygonRegion } from "./mesh";
import { paintOrder, screenHeight, signedArea, type PaintFace } from "./paint-order";
import { momentsOf, stepScene, stepView, type FoldStep, type TimedMoment } from "./steps";
import { DEFAULT_FIDELITY } from "./svg";
import { faceDown, holdOnTable, type Surface } from "./table";
import { addView, lookFrom, type View } from "./view";

export type ChainOptions = ResolveOptions & {
  /** Shared standard start shape for fold mode (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" (default, paper area conserved) or "cut" (allowed to cut along edges). */
  morphMode?: MorphMode;
  /** Non-physical uniform growth in fold mode so each silhouette reaches full size (default off). */
  stretch?: boolean;
  /** Fold on a table the paper lies on and never passes through (default "none"). Fold mode only. */
  surface?: Surface;
};

export type ChainStepReport = {
  fromLabel: string;
  toLabel: string;
  panels: number;
  visibleAreaFrom: number;
  visibleAreaTo: number;
  warnings: string[];
};

export type ChainReport = {
  startShape: StandardShapeId;
  morphMode: MorphMode;
  areaRule: string;
  standardArea: number;
  targets: number;
  steps: ChainStepReport[];
  warnings: string[];
};

export type ChainFrame = EvaluatedFrame & {
  /** Active step index in `0 .. max(0, steps - 1)`. */
  step: number;
  /** Progress within the active step in `[0, 1]`. */
  stepProgress: number;
  /** Clamped chain progress in `[0, maxProgress]`. */
  progress: number;
};

type CompiledFoldStep = {
  kind: "fold";
  from: FoldProgram;
  to: FoldProgram;
  fromIsStart: boolean;
  toIsStart: boolean;
  bounds: [number, number, number, number];
};

type CompiledCutStep = {
  kind: "cut";
  sheet: CreaseSheet;
  /** Colours printed on the figures at both ends. */
  prints: [Print[] | undefined, Print[] | undefined];
  bounds: [number, number, number, number];
};

type CompiledStep = CompiledFoldStep | CompiledCutStep;

/** What the paper looks like at a moment also depends on these. */
export type ChainScene = Pick<Scene, "angle" | "panelStagger"> & Partial<Scene> & { mark?: FoldMark };

export type CompiledChain = {
  targets: OrigamiTarget[];
  startShape: StandardShapeId;
  morphMode: MorphMode;
  /** What the paper is folded on. Always "none" in cut mode. */
  surface: Surface;
  /** Maximum valid progress (`Math.max(0, targets.length - 1)`). */
  maxProgress: number;
  report: ChainReport;
  /** Named moments of the fold, for styling each step. */
  moments: TimedMoment[];
  /** Global bounding box across all targets for stable camera framing. */
  bounds: [number, number, number, number];
  /** Evaluate the exact 3D panel state at `progress ∈ [0, maxProgress]`. */
  evaluate: (
    progress: number,
    /** Letters that fold one by one also follow its order and stagger. */
    scene?: ChainScene,
    /** Leave out paper nobody can see. For painting only. */
    shownOnly?: boolean,
  ) => ChainFrame;
  /** The folds that make a target, in order. Empty when it has no separate folds. */
  folds: (target: number, scene?: Partial<Scene>) => Fold[];
  /** The timing nearest to `wanted` that this fold can have without paper running into paper. */
  limit: (target: number, fold: string, wanted: FoldTiming) => FoldTiming;
};

const unionBox = (
  a: [number, number, number, number],
  b: [number, number, number, number],
): [number, number, number, number] => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];

/** The sheet has been turned face up by here, while the pleats are still open enough to tell their order. */
const TURNED_BY = 0.34;

type Axis = { across: boolean; centre: Point };

/** A line to turn the sheet over so that it lands on its own outline, if it has one. */
function turnAxis(outline: Point[]): Axis | null {
  const span = (k: 0 | 1) => {
    const all = outline.map((p) => p[k]);
    return (Math.min(...all) + Math.max(...all)) / 2;
  };
  const centre: Point = [span(0), span(1)];
  const lands = (across: boolean) =>
    outline.every(([x, y]) => {
      const to = across ? [x, 2 * centre[1] - y] : [2 * centre[0] - x, y];
      return outline.some((q) => Math.hypot(q[0] - to[0], q[1] - to[1]) < 1e-6);
    });
  return lands(true) ? { across: true, centre } : lands(false) ? { across: false, centre } : null;
}

/**
 * The paper lies inner side up at 0 and is turned over, whole, while the first folds go in. Only
 * the pose of the sheet changes: every fold, hinge and the finished figure stay as compiled.
 */
function turnOver(frame: EvaluatedFrame, t: number, axis: Axis | null): EvaluatedFrame {
  const u = Math.min(1, t / TURNED_BY);
  if (!axis || u >= 1) return frame;
  const angle = Math.PI * (1 - u * u * (3 - 2 * u));
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  type V3 = Pose[3];
  const spin = ([x, y, z]: V3): V3 =>
    axis.across ? [x, y * c - z * s, y * s + z * c] : [x * c + z * s, y, z * c - x * s];
  const [cx, cy] = axis.centre;
  return {
    ...frame,
    panels: frame.panels.map((panel) => {
      const [r, d, n, o] = panel.pose;
      const at = spin([o[0] - cx, o[1] - cy, o[2]]);
      return {
        ...panel,
        pose: [spin(r), spin(d), spin(n), [at[0] + cx, at[1] + cy, at[2]]],
        // Seen from behind, the pile is the other way up. When `stack` moves with the pose, layer stays put.
        layer: panel.stack ? panel.layer : c < 0 ? -panel.layer : panel.layer,
      };
    }),
  };
}

/**
 * Compile an ordered list of targets (`A -> B -> C -> ...`) into a pure,
 * synchronous, evaluatable chain. Never throws on malformed SVG or empty input.
 */
export function compileChain(
  inputTargets: readonly OrigamiTarget[],
  options: ChainOptions = {},
): CompiledChain {
  const letters = compileLetters(inputTargets, options, compileChain);
  if (letters) return letters;
  const startShape = options.startShape ?? "square";
  const morphMode: MorphMode = options.morphMode ?? "fold";
  const def = getStandardShape(startShape);
  const targets = inputTargets.length ? [...inputTargets] : [standardTarget(def.id)];
  const maxProgress = Math.max(0, targets.length - 1);
  const isStart = targets.map(
    (t) => t.type === "standard" && getStandardShape(t.shape).id === def.id,
  );

  const allWarnings = new Set<string>();
  const stepReports: ChainStepReport[] = [];
  const steps: CompiledStep[] = [];
  let globalBounds: [number, number, number, number] = [0, 0, EM, EM];

  if (morphMode === "fold") {
    // Compile every target once from the shared standard start shape!
    const programs = targets.map(({ folds: _, ...t }) =>
      compileFromStandardStart(t, { ...options, startShape: def.id, morphMode: "fold" }),
    );
    const resolvedLabels = targets.map((t, i) => t.label ?? (t.type === "text" ? t.text : t.type === "standard" ? getStandardShape(t.shape).label : `Shape ${i + 1}`));

    for (const prog of programs) {
      globalBounds = unionBox(globalBounds, prog.bounds);
      for (const w of prog.warnings) allWarnings.add(w);
    }

    for (let k = 0; k < targets.length - 1; k++) {
      const from = programs[k];
      const to = programs[k + 1];
      const stepWarnings = [...new Set([...from.warnings, ...to.warnings])];
      const stepPanels = Math.max(
        ...from.phases.map((p) => p.sheet.uncutFaceCount ?? p.sheet.panels.length),
        ...to.phases.map((p) => p.sheet.uncutFaceCount ?? p.sheet.panels.length),
      );
      steps.push({
        kind: "fold",
        from,
        to,
        fromIsStart: isStart[k],
        toIsStart: isStart[k + 1],
        bounds: unionBox(from.bounds, to.bounds),
      });
      stepReports.push({
        fromLabel: resolvedLabels[k],
        toLabel: resolvedLabels[k + 1],
        panels: stepPanels,
        visibleAreaFrom: from.visibleArea,
        visibleAreaTo: to.visibleArea,
        warnings: stepWarnings,
      });
    }

    const schedules = new Map<number, Schedule | undefined>();
    const scheduleAt = (k: number) => {
      if (!schedules.has(k)) schedules.set(k, isStart[k] || !programs[k] ? undefined : scheduleOf(programs[k]));
      return schedules.get(k);
    };
    /** The targets somebody retimed. All others fold exactly as solved. */
    const timed = targets.map(({ folds }, k) => {
      const schedule = folds && Object.keys(folds).length ? scheduleAt(k) : undefined;
      const pins = schedule?.fit(folds!);
      if (!schedule || !pins?.size) return undefined;
      const times = schedule.settle(pins);
      return { pins, times, at: schedule.timeOf(times) };
    });
    const paperAt = (k: number, t: number): PaperTime => timed[k]?.at(t) ?? { t };

    const axis = turnAxis(def.polygon);
    const onTable = options.surface === "table";
    // Every fold on the table finds its own way to turn the sheet over.
    const first = axis ? faceDown(axis.across) : undefined;
    const holds = new Map(
      onTable
        ? programs.map((program) => [
            program,
            holdOnTable((t) => evaluateProgram(program, t, undefined, true), first, program.fold),
          ])
        : [],
    );
    /** Folds that no longer turn together put the paper down in new ways. */
    const ownHolds = programs.map((program, k) => {
      const own = timed[k];
      const apart = own && Array.from({ length: 65 }, (_, i) => own.at(i / 64)).some((now) => now.turns);
      if (!onTable || !apart) return undefined;
      const key = program.fold === undefined ? undefined : [program.fold, own.times];
      return holdOnTable(
        (t) => {
          const now = own.at(t);
          return evaluateProgram(program, now.t, undefined, true, now.turns);
        },
        first,
        key,
      );
    });
    /** Target `k` when `t` of its fold is done. */
    const foldedTo = (k: number, t: number, scene?: ChainScene, shownOnly = false): EvaluatedFrame => {
      const program = programs[k];
      const now = paperAt(k, t);
      const paper = evaluateProgram(program, now.t, scene, shownOnly, now.turns);
      const frame = ownHolds[k]?.(paper, t) ?? holds.get(program)?.(paper, now.t) ?? turnOver(paper, now.t, axis);
      const mark = scene?.mark;
      const fold = mark?.target === k ? scheduleAt(k)?.folds[Number(mark.fold)] : undefined;
      if (!fold) return frame;
      const { phase, index, local } = phaseAt(program, now.t);
      if (index !== fold.phase) return frame;
      const growth = phase.sheet.stretch ? 1 + (phase.sheet.stretch.factor - 1) * local : 1;
      const creases = fold.creases.map((crease) => crease.map(([x, y]) => [x * growth, y * growth]) as Joint);
      return {
        ...frame,
        panels: frame.panels.map((panel) => {
          const marked = creases.flatMap((crease) => {
            const part = creaseOn(panel.poly, crease);
            return part ? [part] : [];
          });
          return marked.length ? { ...panel, marked } : panel;
        }),
      };
    };
    // Single-target degenerate chain: evaluate that target at t = 1.
    const evaluate = (
      progress: number,
      scene?: ChainScene,
      shownOnly = false,
    ): ChainFrame => {
      const p = Math.min(maxProgress, Math.max(0, Number.isFinite(progress) ? progress : 0));
      if (!steps.length) {
        const frame = foldedTo(0, 1, scene, shownOnly);
        return { ...frame, step: 0, stepProgress: 1, progress: 0 };
      }
      const stepIdx = p >= maxProgress ? steps.length - 1 : Math.floor(p);
      const u = p >= maxProgress ? 1 : p - stepIdx;
      const st = steps[stepIdx] as CompiledFoldStep;

      // Every fold starts from the same whole sheet, so a step folds one target back into it and
      // then folds the next one out of it.
      let [k, t] = [stepIdx + 1, 0];
      if (st.fromIsStart && !st.toIsStart) t = u;
      else if (st.toIsStart && !st.fromIsStart) [k, t] = [stepIdx, 1 - u];
      else if (!st.fromIsStart) [k, t] = u <= 0.5 ? [stepIdx, 1 - u * 2] : [stepIdx + 1, u * 2 - 1];
      const frame = foldedTo(k, t, scene, shownOnly);
      return { ...frame, step: stepIdx, stepProgress: u, progress: p };
    };

    /** Where on the chain `t` of the fold of target `k` is. */
    const progressAt = (k: number, t: number) => {
      if (!maxProgress) return 0;
      if (k) return isStart[k - 1] ? k - 1 + t : k - 1 + (1 + t) / 2;
      return isStart[1] ? 1 - t : (1 - t) / 2;
    };
    const folds = (k: number): Fold[] => {
      const schedule = scheduleAt(k);
      return (schedule?.folds ?? []).map(({ kind, creases, start, length }, i) => {
        const now = timed[k]?.times[i] ?? { start, length };
        return {
          id: String(i),
          kind,
          creases,
          ...now,
          usual: { start, length },
          from: progressAt(k, now.start),
          to: progressAt(k, now.start + now.length),
        };
      });
    };
    const limit = (k: number, id: string, wanted: FoldTiming): FoldTiming => {
      const schedule = scheduleAt(k);
      return schedule?.folds[Number(id)] ? schedule.limit(Number(id), wanted, timed[k]?.pins ?? new Map()) : wanted;
    };
    /** How much of its fold target `k` takes to become a strip. */
    const pressed = (k: number) => {
      const own = timed[k];
      const pleat = own ? scheduleAt(k)!.folds.findIndex((fold) => fold.kind === "pleat") : -1;
      return pleat < 0 ? PLEAT_SHARE : own!.times[pleat].start + own!.times[pleat].length;
    };

    return {
      targets,
      folds,
      limit,
      startShape: def.id,
      morphMode,
      surface: onTable ? "table" : "none",
      maxProgress,
      moments: momentsOf(isStart, false, pressed),
      bounds: globalBounds,
      report: {
        startShape: def.id,
        morphMode,
        areaRule: AREA_NORMALIZATION_RULE,
        standardArea: STANDARD_AREA,
        targets: targets.length,
        steps: stepReports,
        warnings: [...allWarnings],
      },
      evaluate,
    };
  }

  // ---- "cut" mode: resolve each target once to canonical regions, then direct cut-morphs ----
  const maxVerts = Math.max(
    24,
    Math.min(72, Math.round((options.fidelity?.maxPanels ?? DEFAULT_FIDELITY.maxPanels) * 0.36)),
  );
  const resolvedList = targets.map((t) => resolveTarget(t, options));
  const targetBox = cutBox(def, resolvedList);
  const normRegions: PolygonRegion[][] = [];
  const visAreas: number[] = [];
  const prints: (Print[] | undefined)[] = [];

  for (const res of resolvedList) {
    for (const w of res.warnings) allWarnings.add(w);
    if (res.kind === "standard") {
      normRegions.push(res.regions);
      visAreas.push(STANDARD_AREA);
      prints.push(undefined);
    } else {
      // With several colours the outline alone is cut, and the colours are printed on the pieces.
      const inked = res.preserveColors && manyColours(res.regions);
      const shape = inked ? outlineOf(res.regions) : res.regions;
      const norm = normalizeRegionsToBox(shape, targetBox, cutVerts(shape, maxVerts));
      prints.push(inked ? printed(movedTo(res.regions, placement(shape, norm.regions))) : undefined);
      if (norm.simplified) {
        allWarnings.add("Simplified complex target outline to stay smooth at 60fps");
      }
      normRegions.push(norm.regions);
      visAreas.push(norm.visibleArea);
    }
  }

  for (let k = 0; k < targets.length - 1; k++) {
    const sheet = compileCutMorph(normRegions[k], normRegions[k + 1], {
      preserveColors: resolvedList[k].preserveColors || resolvedList[k + 1].preserveColors,
    });
    const b = unionBox(sheet.startBounds, sheet.endBounds);
    globalBounds = unionBox(globalBounds, b);
    steps.push({ kind: "cut", sheet, prints: [prints[k], prints[k + 1]], bounds: b });
    stepReports.push({
      fromLabel: resolvedList[k].label,
      toLabel: resolvedList[k + 1].label,
      panels: sheet.panels.length,
      visibleAreaFrom: visAreas[k],
      visibleAreaTo: visAreas[k + 1],
      warnings: [...new Set([...resolvedList[k].warnings, ...resolvedList[k + 1].warnings])],
    });
  }

  const singleCutSheet =
    steps.length === 0
      ? compileCutMorph(normRegions[0], normRegions[0], {
          preserveColors: resolvedList[0].preserveColors,
        })
      : undefined;

  const evaluate = (
    progress: number,
    scene?: Pick<Scene, "angle" | "panelStagger">,
  ): ChainFrame => {
    const p = Math.min(maxProgress, Math.max(0, Number.isFinite(progress) ? progress : 0));
    if (!steps.length) {
      const frame = inkCut(evaluateSheet(singleCutSheet!, 1, scene), [prints[0], prints[0]], 1);
      return { ...frame, step: 0, stepProgress: 1, progress: 0 };
    }
    const stepIdx = p >= maxProgress ? steps.length - 1 : Math.floor(p);
    const u = p >= maxProgress ? 1 : p - stepIdx;
    const st = steps[stepIdx] as CompiledCutStep;
    const frame = inkCut(evaluateSheet(st.sheet, u, scene), st.prints, u, st.sheet);
    return { ...frame, step: stepIdx, stepProgress: u, progress: p };
  };

  return {
    targets,
    startShape: def.id,
    morphMode,
    surface: "none",
    maxProgress,
    moments: momentsOf(isStart, true),
    // Cut pieces all move at once.
    folds: () => [],
    limit: (_target, _fold, wanted) => wanted,
    bounds: globalBounds,
    report: {
      startShape: def.id,
      morphMode,
      areaRule: AREA_NORMALIZATION_RULE,
      standardArea: STANDARD_AREA,
      targets: targets.length,
      steps: stepReports,
      warnings: [...allWarnings],
    },
    evaluate,
  };
}

/** Prints the colours of both ends on cut paper: one fades out before the other fades in. */
function inkCut(
  frame: EvaluatedFrame,
  [before, after]: CompiledCutStep["prints"],
  t: number,
  sheet?: CreaseSheet,
): EvaluatedFrame {
  if (!before && !after) return frame;
  const look = (patches: Print[] | undefined, blend: number): SheetLook => ({
    ...frame,
    prints: patches && { patches, scale: 1 },
    colorBlend: patches ? Math.min(1, Math.max(0, blend)) : frame.colorBlend,
  });
  const leaving = look(before, 1);
  const coming = look(after, 1);
  const staying = t < 0.5 && before ? look(before, 1 - t * 2) : look(after, before ? t * 2 - 1 : t * 1.25);
  const roles = { exit: leaving, enter: coming, stay: staying };
  return {
    ...frame,
    panels: frame.panels.map((panel, i) => ({ ...panel, sheet: roles[sheet?.panels[i]?.cutRole ?? "stay"] })),
  };
}

// ---- Interactive Chain Engine (progress 0 .. n - 1, springs, reduced motion) ----

export type ChainFade = { from: number; amount: number };

export type ChainEngineOptions = {
  clock?: Clock;
  reducedMotion?: () => boolean;
  damping?: number;
  response?: number;
};

const FLICK = 0.8;
const frameClock = (): Clock | undefined =>
  typeof requestAnimationFrame === "function"
    ? {
        now: () => performance.now(),
        request: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
      }
    : undefined;

/**
 * Interactive animation & direct-manipulation engine for an origami chain of
 * `n` targets (`progress` in `0 .. n - 1`).
 */
export class OrigamiChainEngine {
  readonly maxProgress: number;
  /** The spring of every move that does not bring its own. */
  damping: number;
  response: number;
  private readonly clock?: Clock;
  private readonly reduced: () => boolean;
  private frame?: number;
  private position = 0;
  private speed = 0;
  private target?: number;
  private heading?: number;
  private fading?: ChainFade;
  private samples: [number, number][] = [];
  private base = 0;
  /** The pointer that holds the paper: where it went down and was last, and how far it strayed. */
  private hand?: { id: number; x: number; y: number; t: number; at: number; moved: number };
  onFrame?: (progress: number, fade?: ChainFade) => void;

  constructor(maxProgress: number, options: ChainEngineOptions = {}) {
    this.maxProgress = Math.max(0, maxProgress);
    this.damping = options.damping ?? presets.crisp.damping;
    this.response = options.response ?? presets.crisp.response;
    this.clock = options.clock ?? frameClock();
    this.reduced =
      options.reducedMotion ??
      (() => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }

  get progress() {
    return this.position;
  }
  get velocity() {
    return this.speed;
  }
  get animating() {
    return this.frame !== undefined;
  }

  /** Where the paper is heading, or where it rests. */
  get goal() {
    return this.target ?? this.position;
  }

  private clamp(v: number) {
    if (this.maxProgress <= 0) return 0;
    return v >= this.maxProgress - Number.EPSILON
      ? this.maxProgress
      : Math.min(this.maxProgress, Math.max(0, v));
  }

  private show(t: number, fade?: ChainFade) {
    this.position = t;
    this.onFrame?.(t, fade);
    return t;
  }

  setProgress(t: number) {
    if (!Number.isFinite(t)) throw new RangeError("Expected finite progress");
    return this.show(this.clamp(t));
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

  /**
   * Takes the paper over from another engine, which stops: where it was, how fast it went to `goal`
   * and the pointer that holds it. `bind` this one to the same element for the pointer to go on.
   */
  take(before: OrigamiChainEngine, goal = before.goal) {
    const { position, speed, hand, samples, heading } = before;
    before.pause();
    before.hand = undefined;
    this.stop();
    this.speed = 0;
    this.show(before.maxProgress === this.maxProgress ? position : this.clamp(position));
    if (hand) {
      const span = Math.max(1, this.maxProgress);
      this.hand = { ...hand, x: hand.at };
      this.base = unband(this.position / span) * span;
      this.samples = samples;
      this.heading = heading;
    }
    if (goal !== position) this.animateTo(goal, { velocity: speed });
  }

  /** Play forward through the chain toward `maxProgress`. */
  play(spring: Spring = {}) {
    this.animateTo(this.maxProgress, spring);
  }

  /** Reverse back toward `0`. */
  reverse(spring: Spring = {}) {
    this.animateTo(0, spring);
  }

  /** Animate directly to target index `k` in `0 .. maxProgress`. */
  stepTo(index: number, spring: Spring = {}) {
    this.animateTo(Math.round(index), spring);
  }

  animateTo(target: number, spring: Spring = {}) {
    if (!Number.isFinite(target)) throw new RangeError("Expected finite target");
    const goal = this.clamp(target);
    const velocity = spring.velocity ?? this.speed;
    const distance = Math.abs(goal - this.position);
    // Scale response gently for multi-step chains so each morph remains legible.
    const baseResponse = spring.response ?? this.response;
    const response =
      distance > 1.05 ? baseResponse * Math.min(3.5, Math.sqrt(distance) * 1.15) : baseResponse;
    const params = {
      damping: spring.damping ?? this.damping,
      response,
    };
    this.stop();
    if (!this.clock) {
      this.speed = 0;
      this.show(goal);
      return;
    }
    const clock = this.clock;
    if (this.reduced()) {
      const from = this.clamp(this.position);
      const start = clock.now();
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

  /** What a tap does: one shape folds or unfolds, a chain goes to its next stop and then round. */
  advance(at = this.target ?? this.position) {
    const stop = Math.round(this.clamp(at));
    this.animateTo((stop + 1) % (this.maxProgress + 1), { velocity: 0 });
  }

  grab(time = this.clock?.now() ?? 0) {
    this.heading = this.target;
    this.stop();
    this.speed = 0;
    const span = Math.max(1, this.maxProgress);
    this.base = unband(this.position / span) * span;
    this.samples = [[time, this.position]];
    return this.base;
  }

  drag(t: number, time = this.clock?.now() ?? 0) {
    if (!Number.isFinite(t)) return this.position;
    const span = Math.max(1, this.maxProgress);
    const shown = this.maxProgress > 0 ? rubberband(t / span) * span : 0;
    this.samples.push([time, shown]);
    while (this.samples.length > 2 && time - this.samples[0][0] > 100) this.samples.shift();
    return this.show(shown);
  }

  release(time = this.clock?.now() ?? 0) {
    const [t0, p0] = this.samples[0] ?? [time, this.position];
    const [t1, p1] = this.samples.at(-1) ?? [time, this.position];
    const velocity =
      time - t1 > 60 || t1 - t0 < 1 ? 0 : ((p1 - p0) / (t1 - t0)) * 1000;
    this.samples = [];
    const projected = this.position + project(velocity);
    const goal = this.clamp(Math.round(projected));
    const flick = Math.abs(velocity) > FLICK;
    this.animateTo(goal, {
      velocity,
      damping: flick ? Math.min(this.damping, 0.8) : undefined,
    });
    return goal;
  }

  bind(
    el: HTMLElement,
    { span = () => el.clientWidth / 2 }: { span?: () => number } = {},
  ) {
    // Let go while nothing listened.
    if (this.hand && !el.hasPointerCapture(this.hand.id)) {
      this.hand = undefined;
      this.release();
    }
    const down = (e: PointerEvent) => {
      if (this.hand || (e.pointerType === "mouse" && e.button !== 0)) return;
      el.setPointerCapture(e.pointerId);
      const { pointerId: id, clientX: x, clientY: y, timeStamp: t } = e;
      this.hand = { id, x, y, t, at: x, moved: 0 };
      this.grab(e.timeStamp);
    };
    const move = (e: PointerEvent) => {
      const hand = this.hand;
      if (e.pointerId !== hand?.id) return;
      hand.moved = Math.max(hand.moved, Math.hypot(e.clientX - hand.x, e.clientY - hand.y));
      hand.at = e.clientX;
      const stepSpan = Math.max(1, span() / Math.max(1, Math.min(this.maxProgress, 2.5)));
      this.drag(this.base + (e.clientX - hand.x) / stepSpan, e.timeStamp);
    };
    const up = (e: PointerEvent) => {
      const hand = this.hand;
      if (e.pointerId !== hand?.id) return;
      const tap = hand.moved < 6 && e.timeStamp - hand.t < 300;
      this.hand = undefined;
      if (tap && e.type === "pointerup") {
        this.advance(this.heading ?? this.base);
      } else {
        this.release(e.timeStamp);
      }
    };
    const events = [
      ["pointerdown", down],
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", up],
      ["lostpointercapture", up],
    ] as const;
    for (const [type, fn] of events) el.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of events) el.removeEventListener(type, fn as EventListener);
    };
  }
}

// ---- 60fps Canvas Renderer for CompiledChain -------------------------------

const FOCAL = 520;
/** Steps in which a turn is followed to find the room it needs. */
const SWEEP = 12;
type Rgb = [number, number, number];
const rgbOf = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mixRgb = (a: number, b: number, share: number) => {
  const [from, to] = [rgbOf(a), rgbOf(b)];
  return from.reduce((sum, v, c) => (sum << 8) | Math.round(v * (1 - share) + to[c] * share), 0);
};

/** Pleats closer together on screen than `FINE[0]` pixels blur into one tone; past `FINE[1]` each has its own. */
const FINE = [3, 9];

/**
 * Pleats finer than a few pixels would beat against the pixel grid and flicker as they move, so
 * their shading settles to the average of what shows of them. `size` is the area on screen in
 * pixels, negative when the lower side faces the viewer, and `length` the longest edge.
 */
export function pleatDetail(pleats: { size: number; length: number; color: Rgb }[]) {
  const net = pleats.reduce((sum, { size }) => sum + size, 0);
  // Where pleats double back, only those running the way the whole sheet runs are in view.
  const seen = pleats.map(({ size }) => Math.max(0, size * Math.sign(net)));
  const total = seen.reduce((sum, v) => sum + v, 0) || 1;
  const average = [0, 1, 2].map((c) =>
    pleats.reduce((sum, { color }, i) => sum + (color[c] * seen[i]) / total, 0),
  ) as Rgb;
  const every = (2 * Math.abs(net)) / pleats.length;
  const detail = pleats.map(({ size, length }, i) => {
    // Nothing covers the outermost pleats, so they repeat only with themselves.
    const outer = i === 0 || i === pleats.length - 1;
    const apart = (outer ? Math.max(every, 2 * Math.abs(size)) : every) / Math.max(length, 1e-9);
    return Math.min(1, Math.max(0, (apart - FINE[0]) / (FINE[1] - FINE[0])));
  });
  return { average, detail };
}

const longestEdge = (shape: Point[]) =>
  Math.max(...shape.map((p, i) => {
    const q = shape[(i + 1) % shape.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  }));

/** Pleats narrower than this many pixels show no steps, however far the sheet is tilted. */
const NARROW = 3;

/** Below this `room` the shadow of a face is so faint that it only counts where the face shows. */
const TIGHT = 0.1;

/** A face seen edge on that covers less than this share of a pixel is not worth painting. */
const TRACE = 0.02;

/** The corners of a convex outline around `points`, by index. */
function around(points: Point[]): number[] {
  const order = points.map((_, i) => i).sort((i, j) => points[i][0] - points[j][0] || points[i][1] - points[j][1]);
  const side = (list: number[]) => {
    const kept: number[] = [];
    for (const i of list) {
      while (kept.length > 1) {
        const [a, b, c] = [points[kept[kept.length - 2]], points[kept[kept.length - 1]], points[i]];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9) break;
        kept.pop();
      }
      kept.push(i);
    }
    return kept.slice(0, -1);
  };
  return [...side(order), ...side(order.reverse())];
}

/** Seen from straight above `x`, `y`. */
type Lens = { (point: [number, number, number]): Point; x: number; y: number; perspective: number };

/** One side of a panel as the viewer sees it. */
type Face = PaintFace & { panel: EvaluatedPanel; pose: Pose; up: boolean };

/** How much larger paper at height `z` looks than paper on the table. */
export const magnify = (z: number, perspective = 1, focal = FOCAL) =>
  focal / (focal - Math.min(z * perspective, focal * 0.8));

const makeLens = (cx: number, cy: number, perspective = 1): Lens =>
  Object.assign(
    ([x, y, z]: [number, number, number]): Point => {
      const k = magnify(z, perspective);
      return [cx + (x - cx) * k, cy + (y - cy) * k];
    },
    { x: cx, y: cy, perspective },
  );

function mixHex(aHex: string, bHex: string, ratio: number): number {
  const a = parseInt(aHex.slice(1), 16);
  const b = parseInt(bHex.slice(1), 16);
  const mix = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - ratio) + ((b >> shift) & 255) * ratio);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

/** How a crease is pointed out: a light line with a dark edge. */
const MARK = [
  [2.4, "rgba(0,0,0,0.8)"],
  [1.1, "#fff"],
] as const;

function strokeLine(ctx: CanvasRenderingContext2D, a: Point, b: Point, w: number, color: string) {
  if (!w) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

/**
 * Create a 60fps canvas painter for a `CompiledChain` using the active Wada
 * scene (shading, light, crease lines, crease map overlay, paper grain). `steps` change that style
 * and the view along the way. The view may also change with every frame; `dragged` is added to
 * whatever the steps make of it.
 */
export function chainRenderer(
  canvas: HTMLCanvasElement,
  compiled: CompiledChain,
  base: Scene,
  steps: readonly FoldStep[] = [],
) {
  const ctx = canvas.getContext("2d")!;
  const style = stepScene(compiled, base, steps);
  const viewAt = stepView(compiled, steps);
  const materialOf = materialsFor(ctx, base, style.grain);
  let corners = new Float64Array(0);

  function paintFrame(progress: number, stretch: number, alpha: number, from: View, mark?: FoldMark) {
    const scene = style.at(progress);
    const material = materialOf(scene);
    const frame = compiled.evaluate(progress, mark ? { ...scene, mark } : scene, true);
    const active = frame.panels.filter((p) => p.opacity > 0);
    if (!active.length) return;

    // Measure live frame bounds so a 500x20 strip fits cleanly without clipping,
    // while a 100x100 square fills the preview stage comfortably!
    // Keep camera rock-steady on the standard sheet bounds (for square/diamond) while
    // still allowing smooth framing when a wide 500x20 strip folds into a 100x100 shape.
    const [bx0, by0, bx1, by1] = frame.camera ?? frame.bounds;
    const sheet: Point[] =
      compiled.startShape === "strip" ? [] : [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]];
    let count = 0;
    for (const { poly } of active) count += poly.length;
    if (corners.length < count * 3) corners = new Float64Array(count * 4);
    /** Fills `corners` with x, y and height of every corner, and returns the box around them. */
    const place = (poses: Pose[], grounds: Pose[]) => {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      const reach = (x: number, y: number) => {
        if (x < box[0]) box[0] = x;
        if (y < box[1]) box[1] = y;
        if (x > box[2]) box[2] = x;
        if (y > box[3]) box[3] = y;
      };
      let c = 0;
      for (let i = 0; i < active.length; i++) {
        const [u, v, , o] = poses[i];
        for (const p of active[i].poly) {
          const x = (corners[c++] = o[0] + p[0] * u[0] + p[1] * v[0]);
          const y = (corners[c++] = o[1] + p[0] * u[1] + p[1] * v[1]);
          corners[c++] = o[2] + p[0] * u[2] + p[1] * v[2];
          reach(x, y);
        }
      }
      for (const ground of grounds) for (const p of sheet) {
        const [x, y] = map(ground, p);
        reach(x, y);
      }
      return box;
    };
    let poses = active.map((panel) => panel.pose);
    let box = place(poses, [flat]);
    const pivot: Point = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const { lamp, eye } = lookFrom(from, pivot);
    if (from.tilt || from.turn) {
      // Room for every turn on the way here: fitting each turn by itself would zoom the paper in
      // and out with every quarter turn.
      const turns = from.turn ? Array.from({ length: SWEEP + 1 }, (_, k) => k / SWEEP) : [1];
      poses = poses.map(eye);
      box = place(poses, turns.map((k) => lookFrom({ ...from, turn: from.turn * k }, pivot).eye(flat)));
    }
    const [x0, y0, x1, y1] = box;

    const smallest = frame.camera ? 1 : EM;
    const bw = Math.max(smallest, x1 - x0);
    const bh = Math.max(smallest, y1 - y0);
    // Lines and grain keep their size on screen while the camera closes in.
    const zoom = Math.min(1, Math.max(bw, bh) / EM);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    const padX = Math.max(32 * zoom, bw * 0.14);
    const padY = Math.max(40 * zoom, bh * 0.2);
    const table = eye(flat);
    const lenses = new Map<SheetLook, Lens>();
    const lensOf = ({ sheet: look = frame }: EvaluatedPanel) => {
      let lens = lenses.get(look);
      if (!lens) {
        const [ex, ey] = look.eye ? map(table, look.eye) : [cx, cy];
        lens = makeLens(ex, ey, look.perspective);
        lenses.set(look, lens);
      }
      return lens;
    };
    // Which side of a panel shows is decided on screen: perspective can reveal the lower side of a
    // panel that still leans towards the viewer.
    const faces: Face[] = [];
    // Paper reaching far up to the eye looks larger than its own size, so make room for that too.
    let wide = 0;
    let high = 0;
    for (let i = 0, c = 0; i < active.length; i++) {
      const panel = active[i];
      const pose = poses[i];
      const { x: ex, y: ey, perspective } = lensOf(panel);
      const m = panel.poly.length;
      const start = c;
      let twice = 0;
      for (let k = 0; k < m; k++, c += 3) {
        const larger = magnify(corners[c + 2], perspective);
        const x = (corners[c] = ex + (corners[c] - ex) * larger);
        const y = (corners[c + 1] = ey + (corners[c + 1] - ey) * larger);
        corners[c + 2] = screenHeight(corners[c + 2], larger);
        wide = Math.max(wide, Math.abs(x - cx));
        high = Math.max(high, Math.abs(y - cy));
        if (k) twice += corners[c - 3] * y - x * corners[c - 2];
      }
      twice += corners[c - 3] * corners[start + 1] - corners[start] * corners[c - 2];
      const up = twice * signedArea(panel.poly) >= 0;
      if (panel.outward && panel.outward > 0 !== up) continue;
      const shape: Point[] = new Array(m);
      const heights: number[] = new Array(m);
      for (let k = 0; k < m; k++) {
        shape[k] = [corners[start + k * 3], corners[start + k * 3 + 1]];
        heights[k] = corners[start + k * 3 + 2];
      }
      // Layers count upwards from the table (or along `panel.stack` of `pose[2]`); seen from the other side, they reverse.
      const layer = panel.stack
        ? panel.stack > 0 === up
          ? panel.layer
          : -panel.layer
        : panel.pose[2][2] < 0 === pose[2][2] < 0
          ? panel.layer
          : -panel.layer;
      faces.push({ panel, pose, shape, heights, layer, up });
    }
    const scale = Math.min(
      canvas.width / (bw + padX * 2),
      canvas.height / (bh + padY * 2),
      (canvas.width * 0.48) / wide,
      (canvas.height * 0.48) / high,
    );
    const seamWidth = 1.15 / (scale || 1);
    // About one screen pixel, whatever the canvas resolution.
    const unit = Math.max(canvas.width, canvas.height) / 760 / (scale || 1);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.resetTransform();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale * stretch, scale);
    ctx.translate(-cx, -cy);

    const colorOf = (panel: EvaluatedPanel, back: boolean, own = panel.color): Rgb => {
      const paperBase = parseInt((back ? scene.back : scene.paper).slice(1), 16);
      const look = panel.sheet ?? frame;
      const blend = look.preserveColors && own ? look.colorBlend : 0;
      const base = blend && own
        ? mixRgb(paperBase, back ? mixHex(own, "#e6ddd0", 0.55) : parseInt(own.slice(1), 16), blend)
        : paperBase;
      const light = faceLight(scene, lamp(panel.pose)) * 135;
      return rgbOf(base).map((v) => Math.min(255, Math.max(0, v + light))) as Rgb;
    };
    // The pleats of one sheet blur together, so every sheet has its own detail.
    const runs = new Map<SheetLook, { faces: Face[]; pleats: ReturnType<typeof pleatDetail>; next: number }>();
    for (const face of faces) {
      if (!face.panel.pleat) continue;
      const look = face.panel.sheet ?? frame;
      const run = runs.get(look);
      if (run) run.faces.push(face);
      else runs.set(look, { faces: [face], pleats: { average: [0, 0, 0], detail: [] }, next: 0 });
    }
    for (const run of runs.values()) run.pleats = pleatDetail(
      run.faces.map(({ shape, panel, up }) => ({
        size: Math.abs(signedArea(shape)) * scale * scale * (up ? 1 : -1),
        length: longestEdge(shape) * scale,
        color: colorOf(panel, !up !== panel.odd),
      })),
    );
    // A sheet whose pleats have all blurred is one plain face. A letter can have hundreds of them.
    const merged = new Map<SheetLook, Face>();
    for (const [look, run] of runs) {
      const plies = run.faces;
      if (scene.overlay || plies.length < 4 || run.pleats.detail.some((d) => d > 0)) continue;
      if (look.prints && look.colorBlend > 0) continue;
      const wide = plies.some(({ panel: { poly } }) =>
        Math.hypot(poly[2][0] - poly[1][0], poly[2][1] - poly[1][1]) * scale > NARROW);
      if (wide) continue;
      // All pleats open by one angle, so the first and the last two reach as far as any.
      const ends = [...plies.slice(0, 2), ...plies.slice(-2)];
      const points = ends.flatMap((face) => face.shape);
      const heights = ends.flatMap((face) => face.heights);
      const ring = around(points);
      if (ring.length < 3) continue;
      const net = plies.reduce((sum, { shape, up }) => sum + Math.abs(signedArea(shape)) * (up ? 1 : -1), 0);
      const front = plies.slice(0, 2).find(({ up }) => up === net >= 0) ?? plies[0];
      merged.set(look, { ...front, shape: ring.map((i) => points[i]), heights: ring.map((i) => heights[i]) });
    }
    const shown: Face[] = [];
    const details: { detail: number; average?: Rgb }[] = [];
    for (const face of faces) {
      const look = face.panel.sheet ?? frame;
      const run = face.panel.pleat && runs.get(look);
      if (!run) {
        if (turnedToViewer(face.pose) <= 0 && Math.abs(signedArea(face.shape)) * scale * scale < TRACE) continue;
        shown.push(face);
        details.push({ detail: 1 });
        continue;
      }
      const { average, detail } = run.pleats;
      const whole = merged.get(look);
      const at = run.next++;
      if (whole && at) continue;
      shown.push(whole ?? face);
      details.push({ detail: detail[at], average });
    }

    // Paper that shows through while it fades must be complete.
    if (alpha >= 1) for (const face of shown) face.coverable = room(face.shape, unit) < TIGHT;

    const trace = (ring: Point[]) => {
      ring.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };

    for (const i of paintOrder(shown)) {
      const { panel, pose, shape, up } = shown[i];
      const lens = lensOf(panel);
      const { prints, colorBlend } = panel.sheet ?? frame;
      const facing = turnedToViewer(pose);
      const edgeOn = facing <= 0;
      const { detail, average } = details[i];
      const pressed = Math.min(1, panel.foldAmount * 4) * facing * detail;
      const size = edgeOn ? 0 : room(shape, unit);
      if (!edgeOn) material.shadow(shape, unit, pressed, size);
      ctx.beginPath();
      trace(shape);

      const own = colorOf(panel, !up !== panel.odd);
      const fill = `rgb(${own.map((v, c) =>
        Math.round(average ? v * detail + average[c] * (1 - detail) : v),
      )})`;

      ctx.fillStyle = fill;
      ctx.fill();

      // Anti-crack seam stroke on front-facing panels, pleats and flat sheet panels (t ≈ 0);
      // never stroke edge-on panels, which would widen into a line.
      const seal =
        panel.visible || panel.layer === 0 || panel.pleat
          ? 1
          : Math.max(0, 1 - panel.foldAmount / 0.1);
      if (!edgeOn && seal > 0 && seamWidth > 0) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = seamWidth * facing * seal;
        ctx.lineJoin = "round";
        ctx.stroke();
      }

      if (!edgeOn && prints && colorBlend > 0) {
        const { patches, scale: size } = prints;
        const flatPoly = panel.poly.map(([x, y]): Point => [x / size, y / size]);
        const patch = printsOn(patches, flatPoly, up ? 1 : -1);
        if (patch.length) {
          ctx.save();
          ctx.beginPath();
          trace(swell(shape, seamWidth * facing * 0.5));
          ctx.clip();
          for (const { rings, color } of patch) {
            const ink = `rgb(${colorOf(panel, !color && !up !== panel.odd, color).map(Math.round)})`;
            ctx.beginPath();
            for (const ring of rings) trace(ring.map(([x, y]) => lens(map(pose, [x * size, y * size]))));
            ctx.fillStyle = ctx.strokeStyle = ink;
            ctx.fill("evenodd");
            // Neighbouring patches meet edge to edge; the stroke hides the crack between them.
            ctx.lineWidth = seamWidth * facing;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      if (!edgeOn) {
        const at = (x: number, y: number) => lens(map(pose, [x, y]));
        const [px, py] = panel.poly[0];
        const [o, u, v] = [at(px, py), at(px + 1, py), at(px, py + 1)];
        const [a, b, c, d] = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1]];
        material.fibres(shape, [a, b, c, d, o[0] - a * px - c * py, o[1] - b * px - d * py], unit);
        material.relief(shape, pressed);
        material.rims(shape, unit, pressed, size);
      }

      // Crease lines fade as a panel turns edge-on, instead of vanishing behind its neighbour.
      const drawn = facing * detail;
      const showCrease =
        (scene.lines || scene.thickness || scene.overlay) &&
        panel.parent >= 0 &&
        panel.isCrease &&
        (scene.overlay || (panel.foldAmount > 0.02 && drawn >= 0.005));
      if (showCrease) {
        ctx.save();
        ctx.clip();
        if (scene.lines) {
          const ca = lens(map(pose, panel.crease[0]));
          const cb = lens(map(pose, panel.crease[1]));
          const creaseAlpha =
            drawn *
            (scene.overlay
              ? 0.45
              : Math.min(0.45, Math.sin(panel.foldAmount * Math.PI) * 0.55 + 0.12));
          strokeLine(
            ctx,
            ca,
            cb,
            scene.lineWidth * 1.4 * zoom,
            `rgba(255,255,255,${creaseAlpha.toFixed(2)})`,
          );
        }
        if (scene.thickness) {
          const ca = lens(map(pose, panel.crease[0]));
          const cb = lens(map(pose, panel.crease[1]));
          const edgeAlpha = drawn * Math.min(0.5, Math.sin(panel.foldAmount * Math.PI) * 0.55);
          if (edgeAlpha > 0.02) {
            strokeLine(
              ctx,
              ca,
              cb,
              scene.thickness * 1.4 * zoom,
              `rgba(255,255,255,${edgeAlpha.toFixed(2)})`,
            );
          }
        }
        if (scene.overlay) {
          const ca = lens(map(pose, panel.crease[0]));
          const cb = lens(map(pose, panel.crease[1]));
          strokeLine(ctx, ca, cb, scene.lineWidth * 1.2 * zoom, "rgba(255,255,255,0.5)");
        }
        ctx.restore();
      }
      // Drawn with its panel, so paper that lies over the crease hides it. Light on dark shows on any paper.
      for (const [width, colour] of panel.marked ? MARK : [])
        for (const [a, b] of panel.marked!)
          strokeLine(ctx, lens(map(pose, a)), lens(map(pose, b)), width * zoom, colour);
    }
    material.falloff(cx, cy, Math.hypot(bw, bh) / 2);
    if (compiled.surface === "table") {
      // The shadow lies on the table, away from the lamp, which stands still while the table turns.
      const ground = lookFrom({ tilt: from.tilt, turn: 0 }, pivot).eye(flat);
      let height = 0;
      const shadow = active.map((panel) => {
        const lit = lamp(panel.pose);
        const lens = lensOf(panel);
        return panel.poly.map((p) => {
          const [x, y, z] = map(lit, p);
          height = Math.max(height, z);
          const [dx, dy] = material.castBy(z);
          return lens(map(ground, [x + dx, y + dy]));
        });
      });
      material.cast(shadow, height, scale, scale * stretch);
    }
    ctx.restore();
  }

  return (
    progress: number,
    fade?: ChainFade,
    view?: Partial<View>,
    dragged?: Partial<View>,
    /** A fold whose creases are pointed out on the paper. */
    mark?: FoldMark,
  ) => {
    const from = (at: number) => addView(viewAt(at, view), dragged);
    const clamped = Math.min(compiled.maxProgress, Math.max(0, progress));
    const over = progress - clamped;
    const stretch = 1 + over * 0.25;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fade) {
      paintFrame(fade.from, stretch, 1 - fade.amount, from(fade.from), mark);
      paintFrame(clamped, stretch, fade.amount, from(clamped), mark);
    } else {
      paintFrame(clamped, stretch, 1, from(clamped), mark);
    }
  };
}
