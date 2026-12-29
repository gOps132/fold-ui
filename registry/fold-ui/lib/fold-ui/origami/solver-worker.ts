/**
 * The background thread that works out folds. It runs the same code as the page and sends back the
 * answers that took long, so the page can build the paper from them at once. For a fold that takes
 * long it asks the page for helpers: more of these threads, which it then hands the work directly.
 */
import { answersOf, type Answer } from "./answers";
import { Slow, helpedKey, hurried, sweepOf, type Tried } from "./band";
import { compileChain } from "./chain";
import type { ChainOptions } from "./chain-play";
import type { Point } from "./geometry";
import { drawingKey, type Drawing, type FontSpec } from "./glyph";
import { adoptStandardShapes, type OrigamiTarget, type StandardShapeDef } from "./morph";

export type SolveRequest = {
  targets: readonly OrigamiTarget[];
  options: Omit<ChainOptions, "drawText">;
  /** Text already drawn, as only a page can do that. */
  drawings: readonly (readonly [text: string, drawing: Drawing | undefined])[];
  /** Every start sheet, with those the page added. */
  sheets: readonly StandardShapeDef[];
  /** Whether the page can give helpers. */
  helpers?: boolean;
};

/** What the page sends: a job, the helpers asked for, or to a helper the port it gets work through. */
export type ToThread = SolveRequest | { ports: MessagePort[] } | { lead: MessagePort };
/** What the page gets: the answers, or a call for helpers. */
export type FromThread = Answer[] | "help";
type Task = { sweep: number; index: number; judge: boolean; rings?: Point[][] };
type Done = { sweep: number; index: number; tried: Tried };

export function solve({ targets, options, drawings, sheets }: SolveRequest): Answer[] {
  adoptStandardShapes(sheets);
  const drawn = new Map(drawings);
  const drawText = (text: string, font?: FontSpec) => drawn.get(drawingKey(text, font));
  return answersOf(() => compileChain(targets, { ...options, drawText }));
}

/** A sweep that takes longer than this is shared; starting threads for less does not pay. */
const PATIENCE = 120;

/** The same, with helpers for what takes long. */
export async function solveShared(
  request: SolveRequest,
  helpers: () => Promise<MessagePort[]>,
  patience = PATIENCE,
): Promise<Answer[]> {
  const helped = new Map<string, Tried[]>();
  for (;;) {
    try {
      return hurried(patience, helped, () => solve(request));
    } catch (error) {
      if (!(error instanceof Slow)) throw error;
      helped.set(helpedKey(error.rings), await share(error, await helpers()));
    }
  }
}

let sweeps = 0;

/** Widths a helper has at hand, so it never waits while this thread is busy with its own. */
const AHEAD = 2;

/** Tries the widths that are left together with the helpers, in order, until enough are known. */
async function share({ rings, tried: before }: Slow, helpers: MessagePort[]): Promise<Tried[]> {
  const id = ++sweeps;
  const sweep = sweepOf(rings);
  const tried: (Tried | undefined)[] = [...before];
  let next = tried.length;
  const judge = () => !tried.some((one) => one && one !== "over" && one.good);
  const give = (port: MessagePort, first = false) => {
    if (next < sweep.widths)
      port.postMessage({ sweep: id, index: next++, judge: judge(), rings: first ? rings : undefined } satisfies Task);
  };
  let came = () => {};
  const turn = new MessageChannel();
  turn.port1.onmessage = () => came();
  for (const port of helpers) {
    port.onmessage = ({ data }: MessageEvent<Done>) => {
      // Widths of an earlier sweep that turned out not to be needed.
      if (data.sweep !== id) return;
      tried[data.index] = data.tried;
      give(port);
      if (next >= sweep.widths) came();
    };
    for (let i = 0; i < AHEAD; i++) give(port, !i);
  }
  let count: number | undefined;
  while ((count = sweep.enough(tried)) === undefined) {
    const more = new Promise<void>((resolve) => (came = resolve));
    if (next < sweep.widths) {
      const index = next++;
      tried[index] = sweep.at(index, judge());
      // Behind every answer the helpers have sent by now, so all of them are taken in first.
      turn.port2.postMessage(0);
    }
    await more;
  }
  // Nothing more is handed out for this one.
  next = sweep.widths;
  turn.port1.close();
  return tried.slice(0, count) as Tried[];
}

/** Works for the thread at the other end of `port`. */
export function help(port: MessagePort) {
  let sweep: ReturnType<typeof sweepOf>;
  port.onmessage = ({ data: { rings, index, judge, ...task } }: MessageEvent<Task>) => {
    if (rings) sweep = sweepOf(rings);
    port.postMessage({ ...task, index, tried: sweep.at(index, judge) } satisfies Done);
  };
}

type Thread = {
  addEventListener?: (type: "message", listener: (event: MessageEvent<ToThread>) => void) => void;
  postMessage: (message: FromThread) => void;
};
const thread = globalThis as unknown as Thread;
let helpers: MessagePort[] | undefined;
let arrived = () => {};
const callHelpers = async () => {
  if (!helpers) {
    const wait = new Promise<void>((resolve) => (arrived = resolve));
    thread.postMessage("help");
    await wait;
  }
  return helpers!;
};
thread.addEventListener?.("message", async ({ data }) => {
  if ("lead" in data) return help(data.lead);
  if ("ports" in data) {
    helpers = data.ports;
    return arrived();
  }
  let answers: Answer[] = [];
  try {
    answers = data.helpers ? await solveShared(data, callHelpers) : solve(data);
  } catch {
    // Without answers the page works the fold out itself, and shows the error where it can be caught.
  }
  thread.postMessage(answers);
});
