/**
 * Answers that take long to work out, kept as plain data. A background thread can work them out and
 * hand them over; building the paper from them again takes a moment.
 */

export type Answer = readonly [question: string, answer: unknown];

/** Folds kept. The one used longest ago goes first. */
const KEPT = 400;
const known = new Map<string, unknown>();
/** Set while only known answers may be used. */
let asking = false;
/** Set while the answers used are written down. */
let used: Map<string, unknown> | undefined;

class Unknown extends Error {}

/** The answer to `question`, worked out only when it is not known. It must not be changed afterwards. */
export function answer<T>(question: unknown, work: () => T): T {
  const key = JSON.stringify(question);
  let found: unknown;
  if (known.has(key)) {
    found = known.get(key);
    known.delete(key);
  } else {
    if (asking) throw new Unknown();
    found = work();
  }
  known.set(key, found);
  if (known.size > KEPT) known.delete(known.keys().next().value!);
  used?.set(key, found);
  return found as T;
}

/** Runs `work` with known answers only. Returns undefined when one is missing. */
export function ask<T>(work: () => T): T | undefined {
  const before = asking;
  asking = true;
  try {
    return work();
  } catch (error) {
    if (error instanceof Unknown) return undefined;
    throw error;
  } finally {
    asking = before;
  }
}

/** Runs `work` and lists every answer it used. */
export function answersOf(work: () => unknown): Answer[] {
  const before = used;
  const mine = (used = new Map());
  try {
    work();
  } finally {
    used = before;
  }
  return [...mine];
}

/** Takes over answers worked out elsewhere. */
export function learn(answers: readonly Answer[]) {
  for (const [key, value] of answers) {
    // Last in line to be let go, also when it was known before.
    known.delete(key);
    known.set(key, value);
  }
}
