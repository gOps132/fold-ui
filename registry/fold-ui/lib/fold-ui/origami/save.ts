/**
 * Works a fold out ahead of time: `saveFold(targets, options)` returns plain data for the saved
 * player. This is the solver's side, for a build step; a page only needs `saved-origami`.
 */
import { BandSheet } from "./band-sheet";
import { labelOf, solveFolds } from "./chain";
import { foldChain } from "./chain-play";
import type { CreaseSheet } from "./program";
import { SAVED_FOLD_FORMAT, type SavedFold, type SavedProgram, type SavedSheet } from "./saved";
import { targetsOf, type OrigamiOptions } from "./sdk";

export type SaveOptions = Pick<OrigamiOptions, "startShape" | "morphMode" | "fidelity" | "preserveColors">;

function saveSheet(sheet: CreaseSheet): SavedSheet {
  if (sheet.rebuild) return { rebuild: sheet.rebuild };
  const paper = sheet.uncutSheet;
  if (!paper) {
    if (sheet.rootPoseAt) throw new Error("This fold moves its sheet with code, which cannot be saved.");
    return { flat: sheet };
  }
  const { alignRot, alignTx, alignTy } = paper;
  return {
    ...(paper instanceof BandSheet
      ? { band: { poly: paper.sheetPoly, ...paper.builtFrom, align: { alignRot, alignTx, alignTy } } }
      : { plain: paper.plain() }),
    preserveColors: sheet.preserveColors,
    prints: sheet.prints,
    backing: sheet.backing ?? 0,
    visibleArea: sheet.visibleArea,
    colours: paper.outside.map((face) => face.color ?? null),
  };
}

export function saveFold(targets: OrigamiOptions["targets"], options: SaveOptions = {}): SavedFold {
  if (options.morphMode === "cut") throw new Error("Cut mode cannot be saved. Leave morphMode as \"fold\".");
  const list = targetsOf({ targets, startShape: options.startShape });
  if (!list.length) throw new Error("There is nothing to save: give at least one drawing.");
  if (list.some((target) => target.type === "text")) {
    throw new Error("Text and emoji cannot be saved: give SVG markup, or use the full engine for them.");
  }
  const solved = solveFolds(list, {
    startShape: options.startShape ?? "square",
    morphMode: "fold",
    fidelity: options.fidelity,
    preserveColors: options.preserveColors ?? false,
  });
  const programs = solved.programs.map(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    ({ fold: _, phases, ...program }): SavedProgram => ({
      ...program,
      phases: phases.map(({ sheet, ...phase }) => ({ ...phase, sheet: saveSheet(sheet) })),
    }),
  );
  const faces = Math.max(
    ...solved.programs.flatMap((p) => p.phases.map(({ sheet }) => sheet.uncutFaceCount ?? sheet.panels.length)),
  );
  return {
    format: SAVED_FOLD_FORMAT,
    faces,
    start: solved.startShape,
    polygon: solved.polygon,
    bounds: solved.bounds,
    labels: solved.targets.map(labelOf),
    isStart: solved.isStart,
    timing: solved.targets.map((target) => target.folds ?? null),
    steps: solved.stepReports,
    programs,
    // Searched for here, as the full engine does in its solver thread.
    leans: foldChain({ ...solved, surface: "table" }).leans!,
  };
}
