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
import { type MorphMode, type Scene } from "./engine";
import {
  compileCutMorph,
  cutBox,
  cutVerts,
  compileFromStandardStart,
  getStandardShape,
  normalizeRegionsToBox,
  resolveTarget,
  standardTarget,
  svgTarget,
  textTarget,
  type OrigamiTarget,
} from "./morph";
import { manyColours, outlineOf, placed as movedTo, placement, printed } from "./print";
import { EM } from "./units";
import {
  AREA_NORMALIZATION_RULE,
  STANDARD_AREA,
  evaluateSheet,
  type CreaseSheet,
  type EvaluatedFrame,
  type SheetLook,
  type StandardShapeId,
} from "./program";
import { type Print } from "./prints";
import { compileLetters } from "./letters";
import type { PolygonRegion } from "./mesh";
import { momentsOf } from "./steps";
import { DEFAULT_FIDELITY } from "./svg";
import {
  foldChain,
  type CompiledChain,
  type ChainFrame,
  type ChainStepReport,
  type CompiledFoldStep,
  type ChainOptions,
  type SolvedFolds,
} from "./chain-play";
export { chainRenderer, pleatDetail, magnify, OrigamiChainEngine, foldChain } from "./chain-play";
export type {
  ChainFade,
  CompiledChain,
  ChainFrame,
  ChainScene,
  ChainReport,
  ChainStepReport,
  ChainEngineOptions,
  SolvedFolds,
  ChainOptions,
} from "./chain-play";

type CompiledCutStep = {
  kind: "cut";
  sheet: CreaseSheet;
  /** Colours printed on the figures at both ends. */
  prints: [Print[] | undefined, Print[] | undefined];
  bounds: [number, number, number, number];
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

/** A shape to fold: SVG markup, text, or a target with its own settings. */
export type FoldInput = string | OrigamiTarget;

const targetOf = (input: FoldInput): OrigamiTarget =>
  typeof input !== "string" ? input : /^\s*</.test(input) ? svgTarget(input) : textTarget(input);

/** The chain some targets describe: a single shape folds from the start sheet. */
export function targetsOf({
  targets,
  startShape = "square",
}: {
  targets: FoldInput | readonly FoldInput[];
  startShape?: StandardShapeId;
}) {
  return Array.isArray(targets)
    ? (targets as readonly FoldInput[]).map(targetOf)
    : [standardTarget(startShape), targetOf(targets as FoldInput)];
}

/** What a chain calls its `i`th target. */
export const labelOf = (t: OrigamiTarget, i: number) =>
  t.label ?? (t.type === "text" ? t.text : t.type === "standard" ? getStandardShape(t.shape).label : `Shape ${i + 1}`);

/** Everything fold mode has to solve. `foldChain` turns it into a chain. */
export function solveFolds(targets: readonly OrigamiTarget[], options: ChainOptions = {}): SolvedFolds {
  const def = getStandardShape(options.startShape ?? "square");
  const isStart = targets.map(
    (t) => t.type === "standard" && getStandardShape(t.shape).id === def.id,
  );
  const allWarnings = new Set<string>();
  const stepReports: ChainStepReport[] = [];
  const steps: CompiledFoldStep[] = [];
  let globalBounds: [number, number, number, number] = [0, 0, EM, EM];

  // Compile every target once from the shared standard start shape!
  const programs = targets.map(({ folds: _, ...t }) =>
    compileFromStandardStart(t, { ...options, startShape: def.id, morphMode: "fold" }),
  );
  const resolvedLabels = targets.map(labelOf);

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

  return {
    targets: [...targets],
    startShape: def.id,
    polygon: def.polygon,
    isStart,
    programs,
    steps,
    stepReports,
    warnings: [...allWarnings],
    bounds: globalBounds,
    surface: options.surface,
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

  if (morphMode === "fold") return foldChain(solveFolds(targets, options));

  const allWarnings = new Set<string>();
  const stepReports: ChainStepReport[] = [];
  const steps: CompiledCutStep[] = [];
  let globalBounds: [number, number, number, number] = [0, 0, EM, EM];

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
    const st = steps[stepIdx];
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
