import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { cleanup, React, render, window } from "./helpers/dom.mjs";

globalThis.scrollY ??= 0;
globalThis.addEventListener ??= window.addEventListener.bind(window);
globalThis.removeEventListener ??= window.removeEventListener.bind(window);
globalThis.devicePixelRatio ??= 1;
globalThis.DOMMatrix ??= class DOMMatrix {};

const { Pleats } = await import("@/app/_landing/pleats");

afterEach(cleanup);
const h = React.createElement;

function installRafHarness() {
  let nextId = 1;
  let now = 16;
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
    step: async (frames = 1) => {
      for (let i = 0; i < frames; i++) {
        const first = queued.entries().next().value;
        if (!first) return i;
        const [id, cb] = first;
        queued.delete(id);
        now += 16;
        await React.act(async () => {
          cb(now);
        });
      }
      return frames;
    },
    restore: () => {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCaf;
      window.requestAnimationFrame = origWinRaf;
      window.cancelAnimationFrame = origWinCaf;
    },
  };
}

function createMockWebGL2() {
  const fb = { kind: "shadow-fb" };
  const stats = {
    bufferData: 0,
    bufferSubData: 0,
    shadowPassDraws: 0,
    mainPassDraws: 0,
    texUploads: 0,
  };
  let boundFb = null;
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    ARRAY_BUFFER: 4,
    FLOAT: 5,
    TEXTURE0: 10,
    TEXTURE2: 12,
    TEXTURE_2D: 20,
    DEPTH_COMPONENT24: 21,
    TEXTURE_COMPARE_MODE: 22,
    COMPARE_REF_TO_TEXTURE: 23,
    TEXTURE_MIN_FILTER: 24,
    TEXTURE_MAG_FILTER: 25,
    LINEAR: 26,
    LINEAR_MIPMAP_LINEAR: 27,
    TEXTURE_WRAP_S: 28,
    TEXTURE_WRAP_T: 29,
    CLAMP_TO_EDGE: 30,
    FRAMEBUFFER: 31,
    DEPTH_ATTACHMENT: 32,
    NONE: 33,
    DEPTH_TEST: 34,
    ONE: 35,
    ONE_MINUS_SRC_ALPHA: 36,
    RGBA: 37,
    UNSIGNED_BYTE: 38,
    DYNAMIC_DRAW: 39,
    BLEND: 40,
    DEPTH_BUFFER_BIT: 41,
    COLOR_BUFFER_BIT: 42,
    TRIANGLES: 43,
    createProgram: () => ({}),
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    attachShader: () => {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    linkProgram: () => {},
    useProgram: () => {},
    getUniformLocation: (_p, name) => name,
    uniform1i: () => {},
    uniform1f: () => {},
    uniform2f: () => {},
    uniform3fv: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    createTexture: () => ({}),
    activeTexture: () => {},
    bindTexture: () => {},
    texStorage2D: () => {},
    texParameteri: () => {},
    texParameterf: () => {},
    createFramebuffer: () => fb,
    bindFramebuffer: (_target, targetFb) => {
      boundFb = targetFb;
    },
    framebufferTexture2D: () => {},
    drawBuffers: () => {},
    enable: () => {},
    disable: () => {},
    blendFunc: () => {},
    getExtension: () => null,
    texImage2D: () => {
      stats.texUploads++;
    },
    generateMipmap: () => {},
    bufferData: () => {
      stats.bufferData++;
    },
    bufferSubData: () => {
      stats.bufferSubData++;
    },
    viewport: () => {},
    clearColor: () => {},
    clear: () => {},
    depthMask: () => {},
    drawArrays: () => {
      if (boundFb === fb) stats.shadowPassDraws++;
      else stats.mainPassDraws++;
    },
  };
  return { gl, stats };
}

function createMock2dContext(canvas) {
  const base = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({ setTransform() {} }),
    measureText: () => ({ width: 20 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getImageData: (_x, _y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      // Paint a centered alpha rectangle so picture() finds deterministic bounds.
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      for (let v = Math.max(0, cy - 2); v <= Math.min(h - 1, cy + 2); v++) {
        for (let u = Math.max(0, cx - 4); u <= Math.min(w - 1, cx + 4); u++) {
          data[(v * w + u) * 4 + 3] = 255;
        }
      }
      return { data, width: w, height: h };
    },
    canvas,
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });
}

function installCanvasAndEnv() {
  let width = 360;
  const { gl, stats } = createMockWebGL2();
  const origGetContext = window.HTMLCanvasElement.prototype.getContext;
  const origClientWidth = Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, "clientWidth");
  const origClientHeight = Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, "clientHeight");
  const origRO = globalThis.ResizeObserver;
  const origWinRO = window.ResizeObserver;
  const origSetTimeout = window.setTimeout;
  const origClearTimeout = window.clearTimeout;
  const origHidden = Object.getOwnPropertyDescriptor(window.document, "hidden");
  let hidden = false;

  Object.defineProperty(window.document, "hidden", {
    configurable: true,
    get: () => hidden,
  });

  window.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type === "webgl2") return gl;
    if (type === "2d") {
      this._ctx2d ??= createMock2dContext(this);
      return this._ctx2d;
    }
    return null;
  };
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return width;
    },
  });
  Object.defineProperty(window.HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return this.tagName === "CANVAS" ? 800 : 800;
    },
  });
  class FakeRO {
    observe() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = FakeRO;
  window.ResizeObserver = FakeRO;

  // Capture timers without letting real wall-clock timers fire asynchronously.
  const timers = new Map();
  let nextTimer = 1;
  window.setTimeout = (fn) => {
    const id = nextTimer++;
    timers.set(id, fn);
    return id;
  };
  window.clearTimeout = (id) => {
    timers.delete(id);
  };

  return {
    stats,
    setWidth: (value) => {
      width = value;
    },
    setHidden: async (value) => {
      hidden = value;
      await React.act(async () => {
        window.document.dispatchEvent(new window.Event("visibilitychange"));
      });
    },
    restore: () => {
      window.HTMLCanvasElement.prototype.getContext = origGetContext;
      if (origClientWidth) Object.defineProperty(window.HTMLElement.prototype, "clientWidth", origClientWidth);
      else delete window.HTMLElement.prototype.clientWidth;
      if (origClientHeight) Object.defineProperty(window.HTMLElement.prototype, "clientHeight", origClientHeight);
      else delete window.HTMLElement.prototype.clientHeight;
      globalThis.ResizeObserver = origRO;
      window.ResizeObserver = origWinRO;
      window.setTimeout = origSetTimeout;
      window.clearTimeout = origClearTimeout;
      if (origHidden) Object.defineProperty(window.document, "hidden", origHidden);
      else delete window.document.hidden;
      globalThis.scrollY = 0;
    },
  };
}

const LEFT = { text: "FOLD", ground: "#eae4da", paper: "#faf8f4", back: "#d8cfc0" };
const RIGHTS = [
  { text: "PAPER", ground: "#d6cdc0", paper: "#faf8f4", back: "#c4b9a8" },
  { text: "CREASE", ground: "#cfc6b8", paper: "#faf8f4", back: "#bdb1a0" },
];

function Fixture() {
  return h(
    "div",
    null,
    h(
      "header",
      null,
      h("span", { "data-dock": "", id: "dock-slot" }),
      h("span", { id: "dock-name" }, "fold-ui"),
    ),
    h(
      "section",
      { className: "d-hero" },
      h(Pleats, { left: LEFT, rights: RIGHTS }),
      h("div", { className: "d-label" }, "Hero"),
    ),
  );
}

test("Pleats pauses rAF when tab is hidden, reuses VBO via bufferSubData, skips shadow pass & layout reads when docked", async () => {
  const raf = installRafHarness();
  const env = installCanvasAndEnv();
  try {
    globalThis.scrollY = 0;
    const box = await render(h(Fixture));
    const dockSlot = box.querySelector("#dock-slot");
    let dockRectCalls = 0;
    dockSlot.getBoundingClientRect = () => {
      dockRectCalls++;
      return { left: 20, top: 18, width: 26, height: 26, right: 46, bottom: 44 };
    };

    assert.equal(raf.pending(), 1, "mounted hero schedules an initial animation frame");

    // Step two hero frames: first allocates VBO (bufferData), second updates in-place (bufferSubData).
    await raf.step(2);
    assert.equal(env.stats.bufferData, 1, "VBO should be allocated once with bufferData");
    assert.equal(env.stats.bufferSubData, 1, "subsequent frames should reuse VBO via bufferSubData");
    assert.ok(env.stats.shadowPassDraws > 0, "undocked hero renders shadow depth pass");

    // Hiding the tab cancels rAF; becoming visible resumes it.
    await env.setHidden(true);
    assert.equal(raf.pending(), 0, "hidden tab cancels pending rAF");
    await env.setHidden(false);
    assert.equal(raf.pending(), 1, "visible tab resumes paused rAF");

    // Scroll past CATCH so Pleats docks into the header mark.
    globalThis.scrollY = 1200;
    await React.act(async () => {
      window.dispatchEvent(new window.Event("scroll"));
    });
    const rectCallsAfterDock = dockRectCalls;

    // Step frames until the dock spring settles cleanly (well under 300 frames).
    const stepped = await raf.step(300);
    assert.ok(stepped < 300, `docked Pleats should settle and stop rAF (stepped ${stepped})`);
    assert.equal(raf.pending(), 0, "fully docked Pleats must not keep spinning rAF");

    // Reset shadow pass counter, then trigger one docked pointer attraction near the mark.
    const shadowBefore = env.stats.shadowPassDraws;
    const mainBefore = env.stats.mainPassDraws;
    const rectCallsBeforeMove = dockRectCalls;
    await React.act(async () => {
      window.dispatchEvent(
        Object.assign(new window.Event("pointermove"), { clientX: 40, clientY: 30, pointerType: "mouse" }),
      );
    });
    assert.equal(raf.pending(), 1, "mouse near docked mark wakes mark attraction");
    await raf.step(1);
    assert.equal(env.stats.shadowPassDraws, shadowBefore, "docked mark must skip the 2048x2048 shadow FBO pass");
    assert.ok(env.stats.mainPassDraws > mainBefore, "docked mark still renders the main pass");
    assert.equal(dockRectCalls, rectCallsAfterDock, "draw() and attract() must use cached dock rect, not getBoundingClientRect()");
    assert.equal(dockRectCalls, rectCallsBeforeMove, "pointermove near docked mark must not trigger layout reads");
  } finally {
    env.restore();
    raf.restore();
  }
});

async function withPleats(run, { before } = {}) {
  const raf = installRafHarness();
  const env = installCanvasAndEnv();
  try {
    globalThis.scrollY = 0;
    before?.();
    const box = await render(h(Fixture));
    await run({ box, raf, env, hero: box.querySelector(".d-pleats"), label: box.querySelector(".d-label") });
  } finally {
    await cleanup();
    env.restore();
    raf.restore();
  }
}

const scrollTo = async (y) => {
  globalThis.scrollY = y;
  await React.act(async () => {
    window.dispatchEvent(new window.Event("scroll"));
  });
};

test("the headline stays in the hero after the paper folds away, so the hero is never blank", () =>
  withPleats(async ({ raf, label }) => {
    await scrollTo(420);
    await raf.step(300);
    assert.notEqual(label.style.visibility, "hidden");
    assert.notEqual(label.style.opacity, "0");
  }));

test("the hero keeps its still until the paper is really drawn, and gets it back if the context is lost", () =>
  withPleats(async ({ box, raf, hero }) => {
    assert.equal(hero.hasAttribute("data-painted"), false);
    await raf.step(1);
    assert.equal(hero.hasAttribute("data-painted"), true);
    box.querySelector("canvas").dispatchEvent(new window.Event("webglcontextlost"));
    assert.equal(hero.hasAttribute("data-painted"), false);
  }));

test("after the context is lost nothing draws or hides the still until the paper is rebuilt", () =>
  withPleats(async ({ box, raf, hero }) => {
    const canvas = box.querySelector("canvas");
    await raf.step(1);
    const loss = new window.Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(loss);
    assert.equal(loss.defaultPrevented, true, "without this the browser never restores the context");

    await raf.step(1);
    await scrollTo(100);
    await React.act(async () => {
      window.dispatchEvent(Object.assign(new window.Event("pointermove"), { clientX: 40, clientY: 30, pointerType: "mouse" }));
      hero.dispatchEvent(Object.assign(new window.Event("pointerdown", { bubbles: true }), { pointerType: "mouse" }));
      hero.click();
    });
    await raf.step(3);
    assert.equal(raf.pending(), 0);
    assert.equal(hero.hasAttribute("data-painted"), false);

    await React.act(async () => { canvas.dispatchEvent(new window.Event("webglcontextrestored")); });
    await raf.step(1);
    assert.equal(hero.hasAttribute("data-painted"), true);
  }));

test("paper restored while the canvas has no width draws nothing over the still", () =>
  withPleats(async ({ box, raf, env, hero }) => {
    const canvas = box.querySelector("canvas");
    await raf.step(1);
    canvas.dispatchEvent(new window.Event("webglcontextlost", { cancelable: true }));
    env.setWidth(0);
    await React.act(async () => { canvas.dispatchEvent(new window.Event("webglcontextrestored")); });
    await scrollTo(100);
    await raf.step(3);
    assert.equal(hero.hasAttribute("data-painted"), false);
  }));

test("a shader that fails to build leaves the still in place instead of breaking the page", () => {
  let getContext;
  return withPleats(
    async ({ raf, hero }) => {
      await raf.step(2);
      assert.equal(hero.hasAttribute("data-painted"), false);
    },
    {
      before: () => {
        getContext = window.HTMLCanvasElement.prototype.getContext;
        window.HTMLCanvasElement.prototype.getContext = function (type) {
          // A canvas that handed out WebGL2 refuses a 2D context afterwards.
          if (type !== "webgl2") return null;
          return { ...getContext.call(this, type), getShaderParameter: () => false, getShaderInfoLog: () => "bad" };
        };
      },
    },
  );
});

test("without WebGL the flat still scrolls away with the page instead of covering it", () => {
  let getContext;
  return withPleats(
    async ({ box }) => {
      await scrollTo(420);
      assert.equal(box.querySelector("canvas").style.transform, "translateY(-420px)");
    },
    {
      before: () => {
        getContext = window.HTMLCanvasElement.prototype.getContext;
        window.HTMLCanvasElement.prototype.getContext = function (type) {
          return type === "webgl2" ? null : getContext.call(this, type);
        };
      },
    },
  );
});
