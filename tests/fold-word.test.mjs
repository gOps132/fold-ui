import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cleanup, React, render, window } from "./helpers/dom.mjs";

const { offersUnfold } = await import("@/lib/fold-word");
const { FoldWord } = await import("@/components/fold-word");

afterEach(cleanup);
const h = React.createElement;

// The button offers to unfold paper that is folded or on its way there.
const at = (progress, extra) => ({ progress, max: 1, animating: true, ...extra });

test("paper at either end offers the other one", () => {
  assert.equal(offersUnfold(at(1, { animating: false }), undefined, false), true);
  assert.equal(offersUnfold(at(0, { animating: false }), undefined, true), false);
  // A spring runs a little past the end and comes back.
  assert.equal(offersUnfold(at(1.001), 1.004, true), true);
});

test("paper on the move offers to go back", () => {
  assert.equal(offersUnfold(at(0.4), 0.3, false), true);
  assert.equal(offersUnfold(at(0.6), 0.7, true), false);
  assert.equal(offersUnfold(at(0.6), 0.6, true), true);
});

test("a chain resting at a middle stop offers to fold on", () => {
  assert.equal(offersUnfold(at(1, { max: 2, animating: false }), 1, true), false);
  assert.equal(offersUnfold(at(2, { max: 2, animating: false }), 1.9, false), true);
});

function installRafHarness() {
  let nextId = 1;
  const queued = new Map();
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;
  const origWinRaf = window.requestAnimationFrame;
  const origWinCaf = window.cancelAnimationFrame;
  const raf = (cb) => {
    const id = nextId++;
    queued.set(id, cb);
    return id;
  };
  const caf = (id) => {
    queued.delete(id);
  };
  globalThis.requestAnimationFrame = raf;
  globalThis.cancelAnimationFrame = caf;
  window.requestAnimationFrame = raf;
  window.cancelAnimationFrame = caf;
  return {
    pending: () => queued.size,
    flushOne: async () => {
      const first = queued.entries().next().value;
      if (!first) return false;
      const [id, cb] = first;
      queued.delete(id);
      await React.act(async () => {
        cb(16);
      });
      return true;
    },
    restore: () => {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCaf;
      window.requestAnimationFrame = origWinRaf;
      window.cancelAnimationFrame = origWinCaf;
    },
  };
}

function installIoHarness() {
  const origIo = globalThis.IntersectionObserver;
  const origWinIo = window.IntersectionObserver;
  let callback = null;
  let observed = null;
  class FakeIO {
    constructor(cb) {
      callback = cb;
    }
    observe(el) {
      observed = el;
    }
    disconnect() {
      observed = null;
    }
  }
  globalThis.IntersectionObserver = FakeIO;
  window.IntersectionObserver = FakeIO;
  return {
    emit: async (isIntersecting) => {
      await React.act(async () => {
        callback?.([{ isIntersecting, target: observed }]);
      });
    },
    restore: () => {
      globalThis.IntersectionObserver = origIo;
      window.IntersectionObserver = origWinIo;
    },
  };
}

test("FoldWord does not keep polling rAF when paper is at rest or unmounted", async () => {
  const raf = installRafHarness();
  const io = installIoHarness();
  try {
    let state = undefined;
    let reads = 0;
    await render(
      h(FoldWord, {
        read: () => {
          reads++;
          return state;
        },
      }),
    );
    assert.equal(raf.pending(), 0, "no rAF should be queued when read() returns undefined");
    const initialReads = reads;

    state = { progress: 1, max: 1, animating: false };
    await io.emit(true);
    assert.equal(raf.pending(), 0, "no rAF should be queued when paper is resting");
    assert.ok(reads > initialReads, "should read when entering viewport");
  } finally {
    io.restore();
    raf.restore();
  }
});

test("FoldWord polls while animating, stops off-screen or hidden, and wakes on click", async () => {
  const raf = installRafHarness();
  const io = installIoHarness();
  const origHidden = Object.getOwnPropertyDescriptor(window.document, "hidden");
  let hidden = false;
  Object.defineProperty(window.document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
  try {
    let state = { progress: 0, max: 1, animating: false };
    const box = await render(h(FoldWord, { read: () => state }));
    const visibleWord = () =>
      [...box.querySelectorAll("span > span")].find((el) => !el.classList.contains("invisible"))?.textContent;

    assert.equal(visibleWord(), "Fold");
    assert.equal(raf.pending(), 0, "resting on mount schedules zero frames");

    // User clicks to start folding -> wakes and polls while animating.
    state = { progress: 0.25, max: 1, animating: true };
    await React.act(async () => {
      window.document.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    assert.equal(raf.pending(), 1, "click schedules a check");
    await raf.flushOne();
    assert.equal(visibleWord(), "Unfold");
    assert.equal(raf.pending(), 1, "continues polling while animating");

    // Scroll off-screen -> stops polling; scroll back on-screen -> resumes.
    await io.emit(false);
    assert.equal(raf.pending(), 0, "off-screen cancels rAF");
    await io.emit(true);
    assert.equal(raf.pending(), 1, "returning on-screen resumes while still animating");

    // Hidden tab -> stops polling; visible again -> resumes.
    hidden = true;
    await React.act(async () => {
      window.document.dispatchEvent(new window.Event("visibilitychange"));
    });
    assert.equal(raf.pending(), 0, "hidden tab cancels rAF");
    hidden = false;
    await React.act(async () => {
      window.document.dispatchEvent(new window.Event("visibilitychange"));
    });
    assert.equal(raf.pending(), 1, "visible tab resumes while animating");

    // Animation settles -> stops polling.
    state = { progress: 1, max: 1, animating: false };
    await raf.flushOne();
    assert.equal(visibleWord(), "Unfold");
    assert.equal(raf.pending(), 0, "settled paper stops polling");
  } finally {
    if (origHidden) Object.defineProperty(window.document, "hidden", origHidden);
    else delete window.document.hidden;
    io.restore();
    raf.restore();
  }
});

test("FoldWord wakes on foldstep, foldreport, and subscribe notifications without idle polling", async () => {
  const raf = installRafHarness();
  const io = installIoHarness();
  try {
    let state = { progress: 0, max: 1, animating: false };
    const listeners = new Set();
    let unsubscribed = false;
    const subscribe = (wake) => {
      listeners.add(wake);
      return () => {
        listeners.delete(wake);
        unsubscribed = true;
      };
    };

    const box = await render(h(FoldWord, { read: () => state, subscribe }));
    const visibleWord = () =>
      [...box.querySelectorAll("span > span")].find((el) => !el.classList.contains("invisible"))?.textContent;

    assert.equal(visibleWord(), "Fold");
    assert.equal(raf.pending(), 0, "idle on mount schedules zero rAFs");

    // Autoplay completes and dispatches bubbling foldstep -> button updates to Unfold and goes back to sleep.
    state = { progress: 1, max: 1, animating: false };
    await React.act(async () => {
      window.document.dispatchEvent(new window.CustomEvent("foldstep", { bubbles: true }));
    });
    assert.equal(raf.pending(), 1, "foldstep wakes FoldWord");
    await raf.flushOne();
    assert.equal(visibleWord(), "Unfold");
    assert.equal(raf.pending(), 0, "resting after foldstep schedules zero rAFs");

    // Programmatic unfold (e.g. Unfold all while sidebar is scrolled so FoldWord is off-screen) notifies via subscribe -> updates to Fold without polling.
    await io.emit(false);
    state = { progress: 0.9, max: 1, animating: true };
    await React.act(async () => {
      listeners.forEach((fn) => fn());
    });
    assert.equal(raf.pending(), 1, "subscribe notification wakes FoldWord even when scrolled out of view");
    await raf.flushOne();
    assert.equal(visibleWord(), "Fold");
    assert.equal(raf.pending(), 0, "off-screen FoldWord does not start continuous rAF polling");
    await io.emit(true);
    state = { progress: 0, max: 1, animating: false };
    await raf.flushOne();
    assert.equal(visibleWord(), "Fold");
    assert.equal(raf.pending(), 0, "resting after subscribe notification schedules zero rAFs");

    // Async compile completion dispatches foldreport -> wakes once and sleeps when idle.
    state = { progress: 1, max: 1, animating: false };
    await React.act(async () => {
      window.document.dispatchEvent(new window.CustomEvent("foldreport", { bubbles: true }));
    });
    assert.equal(raf.pending(), 1, "foldreport wakes FoldWord");
    await raf.flushOne();
    assert.equal(visibleWord(), "Unfold");
    assert.equal(raf.pending(), 0, "resting after foldreport schedules zero rAFs");

    cleanup();
    assert.equal(unsubscribed, true, "unmounting FoldWord unsubscribes cleanly");
  } finally {
    io.restore();
    raf.restore();
  }
});
