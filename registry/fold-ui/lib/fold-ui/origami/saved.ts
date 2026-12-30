/**
 * A fold worked out ahead of time, as plain data, and the chain it describes. `saveFold` writes it
 * and the saved player reads it. Nothing here solves anything.
 */
import { BandSheet, type BandPlan, type Rect } from "./band-sheet";
import { foldChain, type ChainStepReport, type CompiledChain, type CompiledFoldStep } from "./chain-play";
import type { FoldTiming } from "./fold-timing";
import type { OrigamiTarget } from "./targets";
import type { Point } from "./geometry";
import { FoldableSheet } from "./foldable-sheet";
import {
  buildStripToFrontUpSquare80,
  describeSheet,
  type CreaseSheet,
  type FoldPhase,
  type FoldProgram,
  type SheetFacts,
  type StandardShapeId,
} from "./program";
import { LEAN_COUNT, PATH_LENGTH, type Surface } from "./table";

/** Changes whenever the saved data means something else. */
export const SAVED_FOLD_FORMAT = 1;

/** What `saveFold` returns. Treat it as opaque: only the same format version reads it. */
export type SavedFold = {
  format: number;
  /** Faces of paper in the most detailed drawing. More of them animate more slowly. */
  faces: number;
  /** The shape the folds start from. */
  start: string;
  polygon: number[][];
  bounds: number[];
  labels: string[];
  /** Which targets are the start shape itself. */
  isStart: boolean[];
  /** Folds somebody retimed, for each target. */
  timing: unknown[];
  steps: ChainStepReport[];
  programs: unknown[];
  /** The path the sheet leans along on the table through each program's fold. */
  leans: (readonly number[])[];
};

type Alignment = { alignRot: number; alignTx: number; alignTy: number };

export type SavedSheet =
  /** A sheet that holds code, built again. */
  | { rebuild: NonNullable<CreaseSheet["rebuild"]> }
  /** A sheet that is already plain data. */
  | { flat: CreaseSheet }
  /** A solved uncut sheet: its paper, and what is known about it. */
  | (Omit<SheetFacts, "effectiveTargetRegions"> &
      ({ plain: object } | { band: { poly: Point[]; rect: Rect; route: BandPlan; align: Alignment } }) & {
        /** Colours of the faces that can show. */
        colours: (string | null)[];
      });

export type SavedProgram = Omit<FoldProgram, "phases" | "fold"> & {
  phases: (Omit<FoldPhase, "sheet"> & { sheet: SavedSheet })[];
};

function reviveSheet(saved: SavedSheet): CreaseSheet {
  if ("rebuild" in saved) return buildStripToFrontUpSquare80();
  if ("flat" in saved) return saved.flat;
  let sheet: FoldableSheet;
  let poly: Point[];
  if ("band" in saved) {
    const { poly: outline, rect, route, align } = saved.band;
    sheet = Object.assign(new BandSheet(outline, rect, route), align);
    poly = outline;
  } else {
    sheet = FoldableSheet.restore(saved.plain);
    poly = sheet.sheetPoly;
  }
  sheet.outside.forEach((face, i) => (face.color = saved.colours[i] ?? undefined));
  return describeSheet(poly, sheet, saved);
}

const AGAIN = "Run the save command again (pnpm folds:save, or node scripts/save-folds.mjs).";

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object";
const isList = (value: unknown, length: number) => Array.isArray(value) && value.length === length;
const isBox = (value: unknown) => isList(value, 4) && (value as unknown[]).every(Number.isFinite);
const isPhase = (phase: unknown) =>
  isObject(phase) && isObject(phase.sheet) && ["rebuild", "flat", "plain", "band"].some((kind) => kind in (phase.sheet as object));
const isProgram = (program: unknown) =>
  isObject(program) &&
  isBox(program.bounds) &&
  Array.isArray(program.warnings) &&
  Array.isArray(program.phases) &&
  program.phases.length > 0 &&
  program.phases.every(isPhase);
const isPath = (path: unknown) =>
  isList(path, PATH_LENGTH) &&
  (path as unknown[]).every((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < LEAN_COUNT);

/** What is wrong with the shape of a file of this format, or undefined. It does not look at the paper. */
function damage(fold: SavedFold): string | undefined {
  if (!Number.isFinite(fold.faces)) return "faces";
  if (typeof fold.start !== "string") return "start";
  if (!Array.isArray(fold.polygon) || fold.polygon.length < 3) return "polygon";
  if (!isBox(fold.bounds)) return "bounds";
  const { programs } = fold;
  if (!Array.isArray(programs) || !programs.length || !programs.every(isProgram)) return "programs";
  for (const key of ["labels", "isStart", "timing", "leans"] as const) if (!isList(fold[key], programs.length)) return key;
  if (!isList(fold.steps, programs.length - 1) || !fold.steps.every(isObject)) return "steps";
  if (!fold.leans.every(isPath)) return "leans";
}

/**
 * Throws the one error for a saved fold this player cannot read: another format, or a file that
 * is not whole. Call it before touching the page.
 */
export function checkFold(fold: SavedFold): void {
  if (fold?.format !== SAVED_FOLD_FORMAT)
    throw new Error(
      `This saved fold has format ${fold?.format}, and this player reads format ${SAVED_FOLD_FORMAT}. ${AGAIN}`,
    );
  const part = damage(fold);
  if (part) throw new Error(`This saved fold is damaged: its \`${part}\` cannot be read. ${AGAIN}`);
}

export function chainOfSaved(fold: SavedFold, { surface }: { surface?: Surface } = {}): CompiledChain {
  checkFold(fold);
  const programs = (fold.programs as SavedProgram[]).map((program): FoldProgram => ({
    ...program,
    phases: program.phases.map((phase) => ({ ...phase, sheet: reviveSheet(phase.sheet) })),
  }));
  const targets = fold.labels.map((label, k): OrigamiTarget => ({
    type: "standard",
    shape: fold.start as StandardShapeId,
    label,
    folds: (fold.timing[k] as Record<string, FoldTiming> | null) ?? undefined,
  }));
  const steps = fold.steps.map((_, k): CompiledFoldStep => {
    const [a, b] = [programs[k].bounds, programs[k + 1].bounds];
    return {
      kind: "fold",
      from: programs[k],
      to: programs[k + 1],
      fromIsStart: fold.isStart[k],
      toIsStart: fold.isStart[k + 1],
      bounds: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])],
    };
  });
  return foldChain({
    targets,
    startShape: fold.start as StandardShapeId,
    polygon: fold.polygon as Point[],
    isStart: fold.isStart,
    programs,
    steps,
    stepReports: fold.steps,
    warnings: [...new Set(programs.flatMap((program) => program.warnings))],
    bounds: fold.bounds as [number, number, number, number],
    surface,
    leans: fold.leans,
  });
}
