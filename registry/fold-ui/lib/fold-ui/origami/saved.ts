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
import type { Surface } from "./table";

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

/** The same answer for every saved fold this player cannot read. */
export function checkFormat(fold: SavedFold): void {
  if (fold?.format === SAVED_FOLD_FORMAT) return;
  throw new Error(
    `This saved fold has format ${fold?.format}, and this player reads format ${SAVED_FOLD_FORMAT}. ` +
      "Run the save command again (pnpm folds:save, or node scripts/save-folds.mjs).",
  );
}

export function chainOfSaved(fold: SavedFold, { surface }: { surface?: Surface } = {}): CompiledChain {
  checkFormat(fold);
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
