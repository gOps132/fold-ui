/**
 * Works out folds without holding up the page. `chainNow` gives a chain at once when nothing in it
 * takes long; otherwise `chainLater` has a background thread do the work. Where there are no
 * background threads, `chainNow` always answers.
 */
import { ask, learn, type Answer } from "./answers";
import { compileChain, type ChainOptions, type CompiledChain } from "./chain";
import { drawText as drawOnPage, drawingKey, type Drawing } from "./glyph";
import { listStandardShapes, resolveTarget, standardTarget, type OrigamiTarget } from "./morph";
import type { SolveRequest } from "./solver-worker";

type Job = { key: string; request: SolveRequest; waiting: Set<() => void> };

let thread: Worker | undefined;
/** Set once background threads turn out not to work here. */
let alone = false;
/** The first is being worked on while `busy`. */
const jobs: Job[] = [];
let busy = false;

/** The chain, or undefined when working it out would hold up the page. */
export function chainNow(targets: readonly OrigamiTarget[], options: ChainOptions = {}): CompiledChain | undefined {
  if (alone || typeof Worker === "undefined") return compileChain(targets, options);
  return ask(() => compileChain(targets, options));
}

/** As many sheets as there are targets, all still flat: what to show until the chain is there. */
export const flatChain = (targets: readonly OrigamiTarget[], { startShape = "square" }: ChainOptions = {}) =>
  compileChain(targets.map(() => standardTarget(startShape)), { startShape });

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
  for (const target of targets) {
    if (target.type !== "text") continue;
    resolveTarget(target, {
      ...options,
      drawText: (text, font) => {
        const drawing = draw(text, font);
        drawings.set(drawingKey(text, font), drawing);
        return drawing;
      },
    });
  }
  return { targets, options, drawings: [...drawings], sheets: listStandardShapes() };
}

function next() {
  if (busy || !jobs.length) return;
  if (alone) return jobs.splice(0).forEach(settle);
  busy = true;
  try {
    thread ??= start();
    thread.postMessage(jobs[0].request);
  } catch {
    giveUp();
  }
}

function start() {
  const made = new Worker(new URL("./solver-worker.ts", import.meta.url), { type: "module" });
  made.addEventListener("message", ({ data }: MessageEvent<Answer[]>) => {
    if (made !== thread) return;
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
  });
  return made;
}

/** Each in a task of its own, so one that fails does not keep the others from their paper. */
const settle = (job: Job) => job.waiting.forEach((finish) => setTimeout(() => job.waiting.delete(finish) && finish()));

function giveUp() {
  alone = true;
  stop();
  next();
}

function stop() {
  thread?.terminate();
  thread = undefined;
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
