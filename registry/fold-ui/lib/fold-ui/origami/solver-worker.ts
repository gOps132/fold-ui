/**
 * The background thread that works out folds. It runs the same code as the page and sends back the
 * answers that took long, so the page can build the paper from them at once.
 */
import { answersOf, type Answer } from "./answers";
import { compileChain, type ChainOptions } from "./chain";
import { drawingKey, type Drawing, type FontSpec } from "./glyph";
import { adoptStandardShapes, type OrigamiTarget, type StandardShapeDef } from "./morph";

export type SolveRequest = {
  targets: readonly OrigamiTarget[];
  options: Omit<ChainOptions, "drawText">;
  /** Text already drawn, as only a page can do that. */
  drawings: readonly (readonly [text: string, drawing: Drawing | undefined])[];
  /** Every start sheet, with those the page added. */
  sheets: readonly StandardShapeDef[];
};

export function solve({ targets, options, drawings, sheets }: SolveRequest): Answer[] {
  adoptStandardShapes(sheets);
  const drawn = new Map(drawings);
  const drawText = (text: string, font?: FontSpec) => drawn.get(drawingKey(text, font));
  return answersOf(() => compileChain(targets, { ...options, drawText }));
}

type Thread = {
  addEventListener?: (type: "message", listener: (event: MessageEvent<SolveRequest>) => void) => void;
  postMessage: (answers: Answer[]) => void;
};
const thread = globalThis as unknown as Thread;
thread.addEventListener?.("message", ({ data }) => {
  let answers: Answer[] = [];
  try {
    answers = solve(data);
  } catch {
    // Without answers the page works the fold out itself, and shows the error where it can be caught.
  }
  thread.postMessage(answers);
});
