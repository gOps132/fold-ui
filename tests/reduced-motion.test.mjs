import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as paper from "../registry/fold-ui/lib/fold-ui/paper.ts";

/** A forced media query: the one place `matchMedia` is faked. */
function forceMedia(reduce) {
  const listeners = new Set();
  const query = {
    get matches() { return reduce.value; },
    addEventListener: (_t, f) => listeners.add(f),
    removeEventListener: (_t, f) => listeners.delete(f),
  };
  globalThis.matchMedia = (q) => {
    assert.match(q, /prefers-reduced-motion: reduce/);
    return query;
  };
  return { fire: () => listeners.forEach((f) => f()), size: () => listeners.size };
}

test("one hook reads the forced prefers-reduced-motion media and follows changes", () => {
  assert.equal(typeof paper.useReducedMotion, "function", "paper.ts must export useReducedMotion");
  const reduce = { value: true };
  const media = forceMedia(reduce);
  assert.equal(paper.prefersReducedMotion(), true);
  let calls = 0;
  const stop = paper.subscribeReducedMotion(() => calls++);
  reduce.value = false;
  media.fire();
  assert.equal(calls, 1);
  assert.equal(paper.prefersReducedMotion(), false);
  stop();
  assert.equal(media.size(), 0);
  delete globalThis.matchMedia;
});

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("no registry file reads the reduced-motion media except the shared hook", () => {
  const root = new URL("../registry/fold-ui", import.meta.url).pathname;
  for (const file of walk(root).filter((f) => /\.(tsx?|css)$/.test(f))) {
    if (file.endsWith("lib/fold-ui/paper.ts")) continue;
    const src = readFileSync(file, "utf8");
    assert.ok(!/prefers-reduced-motion/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")), `${file} queries prefers-reduced-motion itself`);
    assert.ok(!/motion-reduce:/.test(src), `${file} uses a motion-reduce: class`);
  }
});

test("every component that animates uses the shared hook", () => {
  for (const f of ["fold-drawer/fold-drawer.tsx", "scroll-fold-stack/scroll-fold-stack.tsx", "viewport-unfold/viewport-unfold.tsx"]) {
    const src = readFileSync(new URL(`../registry/fold-ui/${f}`, import.meta.url), "utf8");
    assert.match(src, /useReducedMotion\(/, f);
  }
});
