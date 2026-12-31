/**
 * Works a fold out ahead of time: `saveFold(targets, options)` returns plain data for the saved
 * player. This is the solver's side, for a build step; a page only needs `saved-origami`.
 */
import { BandSheet } from "./band-sheet";
import { labelOf, solveFolds, targetsOf, type FoldInput } from "./chain";
import { foldChain, type ChainOptions } from "./chain-play";
import type { DrawText, OrigamiTarget } from "./targets";
import { drawFrom, type Drawings } from "./glyph";
import type { CreaseSheet } from "./program";
import { SAVED_FOLD_FORMAT, type SavedFold, type SavedProgram, type SavedSheet } from "./saved";

export type SaveOptions = Pick<ChainOptions, "startShape" | "morphMode" | "fidelity" | "preserveColors"> & {
  /**
   * Every text as a browser drew it, under `drawingKey(text, font)`: there is no browser here to
   * draw with. `drawText` from `glyph` makes the drawing.
   */
  drawings?: Drawings;
};

const NO_EMOJI = "Emoji cannot be saved: use the full engine for them.";
const NO_CUT = "Cut mode cannot be saved. Leave morphMode as \"fold\".";

/** What can be refused in a word before it is drawn. The save command asks before it starts a browser. */
export function checkWord(text: string, { morphMode, perLetter }: { morphMode?: string; perLetter?: boolean } = {}) {
  if (morphMode === "cut") throw new Error(NO_CUT);
  if (/\p{Emoji_Presentation}|\uFE0F/u.test(text)) throw new Error(NO_EMOJI);
  if (perLetter) throw new Error(`"${text}" cannot be saved letter by letter. Leave perLetter out.`);
}

function checkText(target: OrigamiTarget, draw: DrawText) {
  if (target.type !== "text") return;
  const { text, font, perLetter } = target;
  checkWord(text, { perLetter });
  const drawing = font && draw(text, font);
  if (!drawing?.layers.some((layer) => layer.rings.length)) {
    throw new Error(
      `Text cannot be saved without its drawing: "${text}" has none. Draw it in a browser with drawText ` +
        "from glyph and pass drawings: [[drawingKey(text, font), drawing]], or give the save command a " +
        '"text" entry with a font file.',
    );
  }
  if (drawing.coloured) throw new Error(NO_EMOJI);
}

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

export function saveFold(targets: FoldInput | readonly FoldInput[], options: SaveOptions = {}): SavedFold {
  if (options.morphMode === "cut") throw new Error(NO_CUT);
  const list = targetsOf({ targets, startShape: options.startShape });
  if (!list.length) throw new Error("There is nothing to save: give at least one drawing.");
  const drawText = drawFrom(options.drawings ?? []);
  for (const target of list) checkText(target, drawText);
  const solved = solveFolds(list, {
    startShape: options.startShape ?? "square",
    morphMode: "fold",
    fidelity: options.fidelity,
    preserveColors: options.preserveColors ?? false,
    drawText,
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
