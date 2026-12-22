import assert from "node:assert/strict";
import { test } from "node:test";
import { checkOrigami } from "../registry/fold-ui/lib/fold-ui/origami/check.ts";
import { scrollSpan } from "../registry/fold-ui/lib/fold-ui/origami/scroll.ts";
import { createOrigami } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";

const SQUARE = '<svg viewBox="0 0 10 10"><path d="M1 1H9V9H1Z"/></svg>';
globalThis.devicePixelRatio ??= 1;

/** A page `height` tall, seen through a window of 800, with one canvas 200 tall at `top`. */
function fakePage({ top, height, track }) {
  const heard = new Map();
  const on = (type, fn) => heard.set(type, new Set([...(heard.get(type) ?? []), fn]));
  const off = (type, fn) => heard.get(type)?.delete(fn);
  const root = { scrollTop: 0, clientHeight: 800, scrollHeight: height };
  const box = (top, height) => () => ({ top: top - root.scrollTop, height, width: 300 });
  const section = track && { parentElement: null, getRootNode: () => ({}), getBoundingClientRect: box(track.top, track.height) };
  const ctx = new Proxy({}, {
    get: (_, name) => (...args) =>
      name === "createImageData"
        ? { data: new Uint8ClampedArray(args[0] * args[1] * 4) }
        : String(name).startsWith("create") ? { addColorStop() {} } : undefined,
    set: () => true,
  });
  const canvas = {
    width: 300, height: 200, clientWidth: 300, style: { removeProperty() {} },
    parentElement: null, getRootNode: () => ({}),
    closest: (selector) => (selector === ".track" && section) || null,
    getContext: () => ctx, getBoundingClientRect: box(top, 200),
    addEventListener() {}, removeEventListener() {}, getAttribute: () => null, setAttribute() {}, removeAttribute() {},
  };
  const old = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  globalThis.document = { scrollingElement: root, documentElement: root, addEventListener: on, removeEventListener: off };
  globalThis.addEventListener = on;
  globalThis.removeEventListener = off;
  return {
    canvas,
    listening: () => [...heard.values()].reduce((sum, fns) => sum + fns.size, 0),
    to(y) {
      root.scrollTop = y;
      heard.get("scroll")?.forEach((fn) => fn());
    },
    close() {
      globalThis.document = old.document;
      globalThis.addEventListener = old.add;
      globalThis.removeEventListener = old.remove;
    },
  };
}

test("a drawing folds on its way up to the middle of the view", () => {
  const [from, to] = scrollSpan(2000, 200, 800, 5000);
  assert.equal(to, 1700, "finished with its middle in the middle of the view");
  assert.equal(from, 1400, "begun with all of it in view");
});

test("near either end of the page a fold still begins and finishes", () => {
  for (const [top, max] of [[0, 3000], [500, 3000], [3500, 3000], [3000, 3000], [100, 90], [700, 40]]) {
    const [from, to] = scrollSpan(top, 200, 800, max);
    assert.ok(from >= 0 && to <= max && to > from, `${top} of ${max}: ${from} to ${to}`);
  }
  const [from, to] = scrollSpan(300, 200, 800, 0);
  assert.equal(from, to, "a page that cannot scroll has no way to go");
});

test("a pinned section lasts while it passes, unless it is hardly taller than the view", () => {
  assert.deepEqual(scrollSpan(1000, 2000, 800, 5000, true), [1000, 2200]);
  assert.deepEqual(scrollSpan(1000, 900, 800, 5000, true), scrollSpan(1000, 900, 800, 5000));
});

test("scrolling folds and unfolds the paper until it is destroyed", () => {
  const page = fakePage({ top: 2000, height: 5000 });
  try {
    const fold = createOrigami(page.canvas, { targets: SQUARE, preset: "plain", scroll: true, reducedMotion: () => false });
    assert.equal(fold.progress, 0);
    page.to(1550);
    assert.equal(fold.progress, 0.5);
    page.to(4000);
    assert.equal(fold.progress, 1);
    page.to(0);
    assert.equal(fold.progress, 0);
    fold.destroy();
    assert.equal(page.listening(), 0);
  } finally {
    page.close();
  }
});

test("the ancestor a selector names drives the fold", () => {
  const page = fakePage({ top: 1300, height: 5000, track: { top: 1000, height: 2000 } });
  try {
    const fold = createOrigami(page.canvas, { targets: SQUARE, preset: "plain", scroll: ".track", reducedMotion: () => false });
    page.to(1600);
    assert.equal(fold.progress, 0.5);
    fold.destroy();
  } finally {
    page.close();
  }
});

test("scroll starts where the page is, and can be changed or overruled", () => {
  const page = fakePage({ top: 2000, height: 5000 });
  try {
    page.to(1550);
    const fold = createOrigami(page.canvas, { targets: SQUARE, preset: "plain", scroll: true, reducedMotion: () => false });
    assert.equal(fold.progress, 0.5, "a page opened halfway shows the fold halfway");
    fold.update({ progress: 0.2 });
    page.to(1700);
    assert.equal(fold.progress, 0.2, "progress wins");
    fold.update({ progress: undefined });
    assert.equal(fold.progress, 1, "and scrolling takes over again");
    fold.update({ scroll: false });
    assert.equal(page.listening(), 0);
    page.to(0);
    assert.equal(fold.progress, 1);
    fold.destroy();
  } finally {
    page.close();
  }
});

test("without motion only whole shapes are shown, and a page that cannot scroll shows the last", () => {
  for (const [top, height, y, still, expected] of [[2000, 5000, 1500, true, 0], [2000, 5000, 1600, true, 1], [300, 800, 0, false, 1]]) {
    const page = fakePage({ top, height });
    try {
      const fold = createOrigami(page.canvas, { targets: SQUARE, preset: "plain", scroll: true, reducedMotion: () => still });
      page.to(y);
      assert.equal(fold.progress, expected);
      fold.destroy();
    } finally {
      page.close();
    }
  }
});

test("the checker names what scroll cannot be combined with", () => {
  assert.deepEqual(checkOrigami({ targets: SQUARE, scroll: ".track" }), []);
  assert.match(checkOrigami({ targets: SQUARE, scroll: true, progress: 0.5 }).join(), /scroll does nothing while progress/);
  assert.match(checkOrigami({ targets: SQUARE, scroll: true, autoplay: true }).join(), /autoplay does nothing with scroll/);
  assert.equal(checkOrigami({ targets: SQUARE, scroll: 3 }).length, 1);
});
