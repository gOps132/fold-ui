import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { cleanup, React, render, window } from "./helpers/dom.mjs";

globalThis.addEventListener ??= window.addEventListener.bind(window);
globalThis.removeEventListener ??= window.removeEventListener.bind(window);
globalThis.innerHeight ??= 800;

// Spy on customElements.define so we verify lazy registration without running
// FoldOrigami's full Canvas2D renderer inside jsdom.
const definedElements = new Map();
const fakeCustomElements = {
  get: (name) => definedElements.get(name),
  define: (name, ctor) => {
    definedElements.set(name, ctor);
  },
};
Object.defineProperty(globalThis, "customElements", { value: fakeCustomElements, configurable: true });
Object.defineProperty(window, "customElements", { value: fakeCustomElements, configurable: true });

const { StyleScreen, ScrollFold } = await import("@/app/_landing/sections");

afterEach(cleanup);
const h = React.createElement;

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
    flushAll: async () => {
      let n = 0;
      while (queued.size > 0 && n < 20) {
        await (async () => {
          const first = queued.entries().next().value;
          const [id, cb] = first;
          queued.delete(id);
          await React.act(async () => {
            cb(16);
          });
        })();
        n++;
      }
      return n;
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
  const instances = [];
  class FakeIO {
    constructor(cb, options = {}) {
      this.cb = cb;
      this.options = options;
      this.target = null;
      this.disconnected = false;
      instances.push(this);
    }
    observe(el) {
      this.target = el;
    }
    disconnect() {
      this.disconnected = true;
    }
    async emit(isIntersecting) {
      if (this.disconnected) return;
      await React.act(async () => {
        this.cb([{ isIntersecting, target: this.target }]);
      });
    }
  }
  globalThis.IntersectionObserver = FakeIO;
  window.IntersectionObserver = FakeIO;
  return {
    instances,
    restore: () => {
      globalThis.IntersectionObserver = origIo;
      window.IntersectionObserver = origWinIo;
    },
  };
}

test("ScrollFold does not register <fold-origami> until entering the near-screen band", async () => {
  const io = installIoHarness();
  try {
    const box = await render(h(ScrollFold));
    assert.equal(box.querySelector("fold-origami"), null, "ScrollFold does not mount fold-origami before near");
    assert.equal(
      window.customElements.get("fold-origami"),
      undefined,
      "fold-origami custom element stays unregistered before scrolling near an origami section",
    );
    const nearIo = io.instances.find((i) => i.options.rootMargin === "600px");
    assert.ok(nearIo, "ScrollFold registers a 600px IntersectionObserver");
    await nearIo.emit(true);
    assert.ok(box.querySelector("fold-origami"), "ScrollFold mounts fold-origami when entering near band");
    // Flush the dynamic import microtask chain so defineFoldOrigami runs.
    for (let i = 0; i < 20 && !window.customElements.get("fold-origami"); i++) {
      await new Promise((r) => setImmediate(r));
    }
    assert.ok(
      window.customElements.get("fold-origami"),
      "fold-origami custom element registers on demand once near the viewport",
    );
  } finally {
    io.restore();
  }
});

test("StyleScreen ignores scroll when off-screen and staggers hearts when flat", async () => {
  const raf = installRafHarness();
  const io = installIoHarness();
  const origGetRect = window.HTMLElement.prototype.getBoundingClientRect;
  let rectTop = 2500;
  let rectReads = 0;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList?.contains("s-screen")) {
      rectReads++;
      return { top: rectTop, bottom: rectTop + 600, left: 0, right: 360, width: 360, height: 600 };
    }
    return origGetRect.call(this);
  };
  try {
    const box = await render(h(StyleScreen));

    const bandIo = io.instances.find((i) => i.options.rootMargin === "300px 0px");
    assert.ok(bandIo, "StyleScreen should register a scroll-band observer");
    assert.equal(box.querySelectorAll("fold-origami").length, 0, "no hearts mounted while off-screen");

    // While off-screen, scrolling must not schedule rAF or read layout.
    const readsBefore = rectReads;
    await React.act(async () => {
      window.dispatchEvent(new window.Event("scroll"));
    });
    assert.equal(raf.pending(), 0, "scroll events while off-screen must not queue rAF");
    assert.equal(rectReads, readsBefore, "scroll events while off-screen must not read layout");

    // Enter near band with screen fully open (top = 100 -> p = 1): hearts stagger across frames 1 -> 2 -> 3.
    rectTop = 100;
    await bandIo.emit(true);
    await raf.flushOne();
    assert.equal(box.querySelectorAll("fold-origami").length, 1, "first frame mounts 1 heart");
    await raf.flushOne();
    assert.equal(box.querySelectorAll("fold-origami").length, 2, "second frame mounts 2 hearts");
    await raf.flushOne();
    assert.equal(box.querySelectorAll("fold-origami").length, 3, "third frame mounts all 3 hearts");
  } finally {
    window.HTMLElement.prototype.getBoundingClientRect = origGetRect;
    io.restore();
    raf.restore();
  }
});

test("StyleScreen resize handler safely ignores detached panel refs", async () => {
  const raf = installRafHarness();
  const io = installIoHarness();
  const origRo = globalThis.ResizeObserver;
  const origWinRo = window.ResizeObserver;
  let roCb = null;
  class FakeRO {
    constructor(cb) {
      roCb = cb;
    }
    observe() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = FakeRO;
  window.ResizeObserver = FakeRO;
  try {
    await render(h(StyleScreen));
    // Simulate React detaching panel refs during unmount/Activity hide before a queued ResizeObserver callback fires.
    cleanup();
    assert.doesNotThrow(() => {
      roCb?.();
      window.dispatchEvent(new window.Event("resize"));
    });
  } finally {
    globalThis.ResizeObserver = origRo;
    window.ResizeObserver = origWinRo;
    io.restore();
    raf.restore();
  }
});
