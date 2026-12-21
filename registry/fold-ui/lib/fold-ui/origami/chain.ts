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
  random,
  type Clock,
  type MorphMode,
  type Scene,
  type Spring,
} from "./engine";
import { map, type Point, type Pose } from "./geometry";
import { EM } from "./layout";
import {
  AREA_NORMALIZATION_RULE,
  STANDARD_AREA,
  compileCutMorph,
  compileFromStandardStart,
  evaluateProgram,
  evaluateSheet,
  getStandardShape,
  normalizeRegionsToBox,
  resolveTarget,
  standardTarget,
  type CreaseSheet,
  type EvaluatedFrame,
  type EvaluatedPanel,
  type FoldProgram,
  type OrigamiTarget,
  type ResolveOptions,
  type StandardShapeId,
} from "./morph";
import type { PolygonRegion } from "./mesh";
import { DEFAULT_FIDELITY } from "./svg";

export type ChainOptions = ResolveOptions & {
  /** Shared standard start shape for fold mode (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" (default, paper area conserved) or "cut" (allowed to cut along edges). */
  morphMode?: MorphMode;
  /** Non-physical uniform growth in fold mode so each silhouette reaches full size (default off). */
  stretch?: boolean;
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
  bounds: [number, number, number, number];
};

type CompiledStep = CompiledFoldStep | CompiledCutStep;

export type CompiledChain = {
  targets: OrigamiTarget[];
  startShape: StandardShapeId;
  morphMode: MorphMode;
  /** Maximum valid progress (`Math.max(0, targets.length - 1)`). */
  maxProgress: number;
  report: ChainReport;
  /** Global bounding box across all targets for stable camera framing. */
  bounds: [number, number, number, number];
  /** Evaluate the exact 3D panel state at `progress ∈ [0, maxProgress]`. */
  evaluate: (progress: number, scene?: Pick<Scene, "angle" | "panelStagger">) => ChainFrame;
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

/**
 * Compile an ordered list of targets (`A -> B -> C -> ...`) into a pure,
 * synchronous, evaluatable chain. Never throws on malformed SVG or empty input.
 */
export function compileChain(
  inputTargets: readonly OrigamiTarget[],
  options: ChainOptions = {},
): CompiledChain {
  const startShape = options.startShape ?? "square";
  const morphMode: MorphMode = options.morphMode ?? "fold";
  const def = getStandardShape(startShape);
  const targets = inputTargets.length ? [...inputTargets] : [standardTarget(def.id)];
  const maxProgress = Math.max(0, targets.length - 1);

  const allWarnings = new Set<string>();
  const stepReports: ChainStepReport[] = [];
  const steps: CompiledStep[] = [];
  let globalBounds: [number, number, number, number] = [0, 0, EM, EM];

  if (morphMode === "fold") {
    // Compile every target once from the shared standard start shape!
    const programs = targets.map((t) =>
      compileFromStandardStart(t, { ...options, startShape: def.id, morphMode: "fold" }),
    );
    const resolvedLabels = targets.map((t, i) => t.label ?? (t.type === "text" ? t.text : t.type === "standard" ? getStandardShape(t.shape).label : `Shape ${i + 1}`));
    const isStart = targets.map(
      (t) => t.type === "standard" && getStandardShape(t.shape).id === def.id,
    );

    for (const prog of programs) {
      globalBounds = unionBox(globalBounds, prog.bounds);
      for (const w of prog.warnings) allWarnings.add(w);
    }

    for (let k = 0; k < targets.length - 1; k++) {
      const from = programs[k];
      const to = programs[k + 1];
      const stepWarnings = [...new Set([...from.warnings, ...to.warnings])];
      const stepPanels = Math.max(
        ...from.phases.map((p) => p.sheet.panels.length),
        ...to.phases.map((p) => p.sheet.panels.length),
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

    // Single-target degenerate chain: evaluate that target at t = 1.
    const singleProg = programs[0];

    const evaluate = (
      progress: number,
      scene?: Pick<Scene, "angle" | "panelStagger">,
    ): ChainFrame => {
      const p = Math.min(maxProgress, Math.max(0, Number.isFinite(progress) ? progress : 0));
      if (!steps.length) {
        const frame = evaluateProgram(singleProg, 1, scene);
        return { ...frame, step: 0, stepProgress: 1, progress: 0 };
      }
      const stepIdx = p >= maxProgress ? steps.length - 1 : Math.floor(p);
      const u = p >= maxProgress ? 1 : p - stepIdx;
      const st = steps[stepIdx] as CompiledFoldStep;

      let frame: EvaluatedFrame;
      if (st.fromIsStart && !st.toIsStart) {
        // Standard sheet -> Target: direct fold 0 -> 1.
        frame = evaluateProgram(st.to, u, scene);
      } else if (st.toIsStart && !st.fromIsStart) {
        // Target -> Standard sheet: direct unfold 1 -> 0.
        frame = evaluateProgram(st.from, 1 - u, scene);
      } else if (st.fromIsStart && st.toIsStart) {
        frame = evaluateProgram(st.to, 0, scene);
      } else if (u <= 0.5) {
        // Target A -> Standard sheet (first half: 1 -> 0).
        frame = evaluateProgram(st.from, 1 - u * 2, scene);
      } else {
        // Standard sheet -> Target B (second half: 0 -> 1).
        frame = evaluateProgram(st.to, (u - 0.5) * 2, scene);
      }
      return { ...frame, step: stepIdx, stepProgress: u, progress: p };
    };

    return {
      targets,
      startShape: def.id,
      morphMode,
      maxProgress,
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
  const targetBox: [number, number, number, number] =
    def.kind === "strip" ? [10, 10, 90, 90] : def.safeBox;

  const resolvedList = targets.map((t) => resolveTarget(t, options));
  const normRegions: PolygonRegion[][] = [];
  const visAreas: number[] = [];

  for (const res of resolvedList) {
    for (const w of res.warnings) allWarnings.add(w);
    if (res.kind === "standard") {
      normRegions.push(res.regions);
      visAreas.push(STANDARD_AREA);
    } else {
      const norm = normalizeRegionsToBox(res.regions, targetBox, maxVerts);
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
    steps.push({ kind: "cut", sheet, bounds: b });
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
      const frame = evaluateSheet(singleCutSheet!, 1, scene);
      return { ...frame, step: 0, stepProgress: 1, progress: 0 };
    }
    const stepIdx = p >= maxProgress ? steps.length - 1 : Math.floor(p);
    const u = p >= maxProgress ? 1 : p - stepIdx;
    const st = steps[stepIdx] as CompiledCutStep;
    const frame = evaluateSheet(st.sheet, u, scene);
    return { ...frame, step: stepIdx, stepProgress: u, progress: p };
  };

  return {
    targets,
    startShape: def.id,
    morphMode,
    maxProgress,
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
  readonly damping: number;
  readonly response: number;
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
      moved = Math.max(moved, Math.hypot(e.clientX - active.x, e.clientY - active.y));
      const stepSpan = Math.max(1, span() / Math.max(1, Math.min(this.maxProgress, 2.5)));
      this.drag(this.base + (e.clientX - active.x) / stepSpan, e.timeStamp);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== active?.id) return;
      const tap = moved < 6 && e.timeStamp - active.t < 300;
      active = undefined;
      if (tap && e.type === "pointerup") {
        if (this.maxProgress <= 1) {
          this.animateTo((this.heading ?? Math.round(this.base)) >= 0.5 ? 0 : this.maxProgress, {
            velocity: 0,
          });
        } else {
          const cur = Math.round(this.clamp(this.heading ?? this.base));
          this.animateTo((cur + 1) % (this.maxProgress + 1), { velocity: 0 });
        }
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
type Lens = (point: [number, number, number]) => Point;

const makeLens =
  (cx: number, cy: number, focal = FOCAL): Lens =>
  ([x, y, z]) => {
    const k = focal / (focal - Math.min(z, focal * 0.8));
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  };

function lightAmount(s: Scene, [, , n]: Pose) {
  const a = (s.light * Math.PI) / 180;
  const facing = n[2] < 0 ? -1 : 1;
  const [x, y, z] = [n[0] * facing, n[1] * facing, Math.abs(n[2])];
  const lit = (x * Math.cos(a) + y * Math.sin(a)) * 0.55 - (1 - z) * 0.9;
  return (lit + 0.14 * z) * s.shading - (1 - s.ambient) * 0.6 - s.shadow * (1 - z);
}

function mixHex(aHex: string, bHex: string, ratio: number): number {
  const a = parseInt(aHex.slice(1), 16);
  const b = parseInt(bHex.slice(1), 16);
  const mix = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - ratio) + ((b >> shift) & 255) * ratio);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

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
 * scene (shading, light, crease lines, crease map overlay, paper grain).
 */
export function chainRenderer(
  canvas: HTMLCanvasElement,
  compiled: CompiledChain,
  scene: Scene,
) {
  const ctx = canvas.getContext("2d")!;
  let texture: HTMLCanvasElement | null = null;
  if (scene.grain > 0 && typeof document !== "undefined") {
    const el = document.createElement("canvas");
    el.width = 240;
    el.height = 240;
    const tctx = el.getContext("2d")!;
    const seed = random(scene.seed);
    tctx.fillStyle = `rgba(255,255,255,${scene.grain})`;
    for (let i = 0; i < 1600; i++) tctx.fillRect(seed() * 240, seed() * 240, 1, 1);
    texture = el;
  }

  function paintFrame(progress: number, stretch: number, alpha: number) {
    const frame = compiled.evaluate(progress, scene);
    const active = frame.panels.filter((p) => p.opacity > 0);
    if (!active.length) return;

    // Measure live frame bounds so a 500x20 strip fits cleanly without clipping,
    // while a 100x100 square fills the preview stage comfortably!
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    const projectedCache: {
      panel: EvaluatedPanel;
      pts3d: [number, number, number][];
      depth: number;
    }[] = [];

    for (let i = 0; i < active.length; i++) {
      const panel = active[i];
      const pts3d: [number, number, number][] = [];
      let sumZ = 0;
      for (let k = 0; k < panel.poly.length; k++) {
        const p3 = map(panel.pose, panel.poly[k]);
        pts3d.push(p3);
        sumZ += p3[2];
        if (p3[0] < x0) x0 = p3[0];
        if (p3[1] < y0) y0 = p3[1];
        if (p3[0] > x1) x1 = p3[0];
        if (p3[1] > y1) y1 = p3[1];
      }
      // True 3D depth dominates during motion; tiny layer bias keeps hidden tucked
      // layers cleanly behind visible front panels when flat at t = 1!
      const avgZ = sumZ / (pts3d.length || 1);
      projectedCache.push({ panel, pts3d, depth: avgZ + panel.layer * 1e-3 });
    }

    // Keep camera rock-steady on the standard sheet bounds (for square/diamond) while
    // still allowing smooth framing when a wide 500x20 strip folds into a 100x100 shape.
    if (compiled.startShape !== "strip") {
      const [bx0, by0, bx1, by1] = frame.bounds;
      if (bx0 < x0) x0 = bx0;
      if (by0 < y0) y0 = by0;
      if (bx1 > x1) x1 = bx1;
      if (by1 > y1) y1 = by1;
    }

    const bw = Math.max(EM, x1 - x0);
    const bh = Math.max(EM, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    const padX = Math.max(32, bw * 0.14);
    const padY = Math.max(40, bh * 0.2);
    const scale = Math.min(canvas.width / (bw + padX * 2), canvas.height / (bh + padY * 2));
    const view = makeLens(cx, cy);
    const seamWidth = 1.15 / (scale || 1);

    // Painter's order: farthest / deepest layer first.
    projectedCache.sort((a, b) => a.depth - b.depth);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.resetTransform();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale * stretch, scale);
    ctx.translate(-cx, -cy);

    for (let i = 0; i < projectedCache.length; i++) {
      const { panel, pts3d } = projectedCache[i];
      const shape = pts3d.map(view);
      ctx.beginPath();
      for (let k = 0; k < shape.length; k++) {
        if (k === 0) ctx.moveTo(shape[k][0], shape[k][1]);
        else ctx.lineTo(shape[k][0], shape[k][1]);
      }
      ctx.closePath();

      const back = panel.pose[2][2] < 0 !== panel.odd;
      const paperBase = parseInt((back ? scene.back : scene.paper).slice(1), 16);
      const svgBase =
        frame.preserveColors && panel.color
          ? back
            ? mixHex(panel.color, "#e6ddd0", 0.55)
            : parseInt(panel.color.slice(1), 16)
          : paperBase;
      const blend = frame.preserveColors && panel.color ? frame.colorBlend : 0;
      const mixInt = (a: number, b: number, r: number) => {
        const ch = (shift: number) =>
          Math.round(((a >> shift) & 255) * (1 - r) + ((b >> shift) & 255) * r);
        return (ch(16) << 16) | (ch(8) << 8) | ch(0);
      };
      const baseHex = blend >= 0.999 ? svgBase : blend <= 0.001 ? paperBase : mixInt(paperBase, svgBase, blend);
      const amt = lightAmount(scene, panel.pose);
      const r = Math.min(255, Math.max(0, Math.round(((baseHex >> 16) & 255) + amt * 135)));
      const g = Math.min(255, Math.max(0, Math.round(((baseHex >> 8) & 255) + amt * 135)));
      const b = Math.min(255, Math.max(0, Math.round((baseHex & 255) + amt * 135)));
      const fill = `rgb(${r},${g},${b})`;

      ctx.fillStyle = fill;
      ctx.fill();

      // Anti-crack seam stroke on front-facing panels and flat sheet panels (t ≈ 0);
      // never stroke 90° edge-on tucked bridge panels (|nz| < 0.05).
      const edgeOn = Math.abs(panel.pose[2][2]) < 0.05;
      if (!edgeOn && (panel.visible || panel.layer === 0 || panel.foldAmount < 0.05) && seamWidth > 0) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = seamWidth;
        ctx.lineJoin = "round";
        ctx.stroke();
      }

      const showCrease = panel.isCrease && (scene.overlay || panel.foldAmount > 0.02);
      if (showCrease || texture) {
        ctx.save();
        ctx.clip();
        if (showCrease && scene.lines && panel.parent >= 0) {
          const ca = view(map(panel.pose, panel.crease[0]));
          const cb = view(map(panel.pose, panel.crease[1]));
          const creaseAlpha = scene.overlay
            ? 0.45
            : Math.min(0.45, Math.sin(panel.foldAmount * Math.PI) * 0.55 + 0.12);
          strokeLine(
            ctx,
            ca,
            cb,
            scene.lineWidth * 1.4,
            `rgba(255,255,255,${creaseAlpha.toFixed(2)})`,
          );
        }
        if (showCrease && scene.thickness && panel.parent >= 0) {
          const ca = view(map(panel.pose, panel.crease[0]));
          const cb = view(map(panel.pose, panel.crease[1]));
          const edgeAlpha = Math.min(0.5, Math.sin(panel.foldAmount * Math.PI) * 0.55);
          if (edgeAlpha > 0.02) {
            strokeLine(
              ctx,
              ca,
              cb,
              scene.thickness * 1.4,
              `rgba(255,255,255,${edgeAlpha.toFixed(2)})`,
            );
          }
        }
        if (scene.overlay && panel.isCrease && panel.parent >= 0) {
          const ca = view(map(panel.pose, panel.crease[0]));
          const cb = view(map(panel.pose, panel.crease[1]));
          strokeLine(ctx, ca, cb, scene.lineWidth * 1.2, "rgba(255,255,255,0.5)");
        }
        if (texture) {
          const [tx, ty] = shape[0];
          ctx.drawImage(texture, tx - 15, ty - 15, 120, 120);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  return (progress: number, fade?: ChainFade) => {
    const clamped = Math.min(compiled.maxProgress, Math.max(0, progress));
    const over = progress - clamped;
    const stretch = 1 + over * 0.25;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fade) {
      paintFrame(fade.from, stretch, 1 - fade.amount);
      paintFrame(clamped, stretch, fade.amount);
    } else {
      paintFrame(clamped, stretch, 1);
    }
  };
}
