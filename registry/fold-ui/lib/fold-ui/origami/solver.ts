/**
 * Works out folds without holding up the page. `chainNow` gives a chain at once when nothing in it
 * takes long; otherwise `chainLater` has a background thread do the work. Where there are no
 * background threads, `chainNow` always answers.
 */
import { ask, learn } from "./answers";
import { compileChain } from "./chain";
import type { ChainOptions, CompiledChain } from "./chain-play";
import { drawText as drawOnPage, drawingKey, type Drawing } from "./glyph";
import { flatSheets, lanesOf, wordBoxes } from "./letters";
import { listStandardShapes, resolveTarget, type OrigamiTarget } from "./morph";
import type { FromThread, SolveRequest, ToThread } from "./solver-worker";

type Job = { key: string; request: SolveRequest; waiting: Set<() => void> };

let thread: Worker | undefined;
/** Set once background threads turn out not to work here. */
let alone = false;
/** The first is being worked on while `busy`. */
const jobs: Job[] = [];
let busy = false;

/** Threads that help the first one with a fold that takes long. */
let helpers: Worker[] = [];
let most: number | undefined;
/** Set when helpers failed once; folds are then worked out by one thread. */
let unaided = false;
let idle: ReturnType<typeof setTimeout> | undefined;
/** Helpers left idle this long are let go, with the thread they help. */
const REST = 10_000;

export type OptimizeOptions = {
  /**
   * How many background threads may share a fold that takes long; the fold is the same with any
   * number (default: one fewer than the computer has cores, at most 4). With 1 nothing is shared.
   */
  threads?: number;
};

/** How hard the computer may work on new folds, for the whole page. */
export function optimize({ threads }: OptimizeOptions) {
  most = threads;
}

function helpersWanted(): number {
  if (unaided) return 0;
  const cores = typeof navigator === "undefined" ? 1 : (navigator.hardwareConcurrency ?? 1);
  const count = most !== undefined && most >= 0 ? Math.min(16, Math.floor(most)) : Math.min(4, cores - 1);
  return Math.max(0, count - 1);
}

/** The chain, or undefined when working it out would hold up the page. */
export function chainNow(targets: readonly OrigamiTarget[], options: ChainOptions = {}): CompiledChain | undefined {
  if (alone || typeof Worker === "undefined") return compileChain(targets, options);
  return ask(() => compileChain(targets, options));
}

/** As many sheets as there are targets, all still flat: what to show until the chain is there. */
export const flatChain = (targets: readonly OrigamiTarget[], { startShape = "square" }: ChainOptions = {}) =>
  flatSheets(targets, { startShape }, compileChain);

/** Works the chain out in the background, then calls `done`. Returns a function that calls it off. */
export function chainLater(
  targets: readonly OrigamiTarget[],
  options: ChainOptions,
  done: (chain: CompiledChain) => void,
): () => void {
  const request = requestOf(targets, options);
  const key = JSON.stringify(request);
  const finish = () => done(chainNow(targets, options) ?? compileChain(targets, options));
  let job = jobs.find((other) => other.key === key);
  if (!job) jobs.push((job = { key, request, waiting: new Set() }));
  job.waiting.add(finish);
  queueMicrotask(next);
  return () => {
    job.waiting.delete(finish);
    // A page that takes a fold away and puts it straight back should not start over.
    if (!job.waiting.size) setTimeout(() => drop(job));
  };
}

function requestOf(targets: readonly OrigamiTarget[], { drawText, ...options }: ChainOptions): SolveRequest {
  const draw = drawText ?? drawOnPage;
  const drawings = new Map<string, Drawing | undefined>();
  const record: typeof drawOnPage = (text, font) => {
    const drawing = draw(text, font);
    drawings.set(drawingKey(text, font), drawing);
    return drawing;
  };
  const lanes = lanesOf(targets, options.startShape);
  for (const target of lanes?.flat() ?? targets)
    if (target.type === "text") resolveTarget(target, { ...options, drawText: record });
  if (lanes) for (const target of targets) if (target.type === "text") wordBoxes(target, record);
  return { targets, options, drawings: [...drawings], sheets: listStandardShapes() };
}

function next() {
  clearTimeout(idle);
  if (busy) return;
  if (!jobs.length) {
    if (helpers.length) idle = setTimeout(stop, REST);
    return;
  }
  if (alone) return jobs.splice(0).forEach(settle);
  busy = true;
  try {
    thread ??= start();
    send(thread, { ...jobs[0].request, helpers: helpersWanted() > 0 });
  } catch {
    giveUp();
  }
}

const send = (to: Worker, message: ToThread, ports: MessagePort[] = []) => to.postMessage(message, ports);

function start(): Worker {
  const made = new Worker(new URL("./solver-worker.ts", import.meta.url), { type: "module" });
  made.addEventListener("message", ({ data }: MessageEvent<FromThread>) => {
    if (made !== thread) return;
    if (data === "help") return bringHelpers(made);
    learn(data);
    const job = jobs.shift();
    busy = false;
    queueMicrotask(next);
    if (job) settle(job);
  });
  // The page may not allow background threads, or the file may be missing.
  made.addEventListener("error", (event) => {
    event.preventDefault();
    if (made === thread) giveUp();
    else if (helpers.includes(made)) goUnaided();
  });
  return made;
}

function bringHelpers(lead: Worker) {
  try {
    const ports = Array.from({ length: Math.max(1, helpersWanted()) }, () => {
      const { port1, port2 } = new MessageChannel();
      const helper = start();
      helpers.push(helper);
      send(helper, { lead: port1 }, [port1]);
      return port2;
    });
    send(lead, { ports }, ports);
  } catch {
    goUnaided();
  }
}

/** Starts the job again without helpers. */
function goUnaided() {
  unaided = true;
  stop();
  next();
}

/** Each in a task of its own, so one that fails does not keep the others from their paper. */
const settle = (job: Job) => job.waiting.forEach((finish) => setTimeout(() => job.waiting.delete(finish) && finish()));

function giveUp() {
  alone = true;
  stop();
  next();
}

function stop() {
  for (const each of [thread, ...helpers]) each?.terminate();
  thread = undefined;
  helpers = [];
  busy = false;
}

/** Forgets a job nobody waits for any more, also when it is being worked on. */
function drop(job: Job) {
  const at = jobs.indexOf(job);
  if (at < 0 || job.waiting.size) return;
  jobs.splice(at, 1);
  if (at || !busy) return;
  stop();
  next();
}
