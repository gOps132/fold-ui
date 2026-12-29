import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { React, cleanup, flush, pointer, render, wait, window } from "./helpers/dom.mjs";
import {
  clampSpeed,
  computeDragProgress,
  computeDragVelocity,
  createOverlayStack,
  createScrollLock,
  decideDragCommit,
  resolveDragLock,
  scaleSpring,
  useFoldMotion,
} from "../registry/fold-ui/lib/fold-ui/fold-motion.ts";
import { Crease } from "../registry/fold-ui/lib/fold-ui/fold-primitives.tsx";

afterEach(cleanup);

test("clampSpeed bounds speed multiplier and defaults safely", () => {
  assert.equal(clampSpeed(undefined), 1);
  assert.equal(clampSpeed(Number.NaN), 1);
  assert.equal(clampSpeed(0), 0.25);
  assert.equal(clampSpeed(-2), 0.25);
  assert.equal(clampSpeed(10), 4);
  assert.equal(clampSpeed(1.5), 1.5);
});

test("scaleSpring divides response by clamped speed and keeps damping", () => {
  const fast = scaleSpring({ damping: 1, response: 0.4 }, 2);
  assert.equal(fast.damping, 1);
  assert.ok(Math.abs(fast.response - 0.2) < 1e-9);

  const slow = scaleSpring({ damping: 0.8, response: 0.4 }, 0.5);
  assert.equal(slow.damping, 0.8);
  assert.ok(Math.abs(slow.response - 0.8) < 1e-9);
});

test("computeDragProgress maps pointer delta, applies rubberband, and clamps under reduced motion", () => {
  assert.ok(Math.abs(computeDragProgress(0, 100, 200, false, false) - 0.5) < 1e-9);
  assert.ok(Math.abs(computeDragProgress(1, 100, 200, true, false) - 0.5) < 1e-9);

  // Overshooting beyond 1 rubber-bands instead of jumping linearly.
  const over = computeDragProgress(1, 200, 200, false, false);
  assert.ok(over > 1 && over < 1.5, `expected rubberbanded >1 and <1.5, got ${over}`);

  // Reduced motion strictly clamps to [0, 1].
  assert.equal(computeDragProgress(1, 200, 200, false, true), 1);
  assert.equal(computeDragProgress(0, -200, 200, false, true), 0);
});

test("computeDragVelocity calculates progress/sec and drops stale samples", () => {
  const v = computeDragVelocity(
    [
      [100, 0.2],
      [150, 0.45],
    ],
    160,
  );
  assert.ok(Math.abs(v - 5) < 1e-6, `expected 5/s, got ${v}`);

  // Pointer paused for > 65ms before release: velocity must drop to 0.
  assert.equal(
    computeDragVelocity(
      [
        [100, 0.2],
        [150, 0.45],
      ],
      260,
    ),
    0,
  );

  // Too-short interval (< 1ms) returns 0 instead of Infinity.
  assert.equal(
    computeDragVelocity(
      [
        [100, 0.2],
        [100.5, 0.4],
      ],
      100.5,
    ),
    0,
  );
});

test("decideDragCommit commits past midpoint or on fast flick", () => {
  assert.deepEqual(decideDragCommit(0.6, 0), { target: 1, isFlick: false });
  assert.deepEqual(decideDragCommit(0.4, 0), { target: 0, isFlick: false });
  assert.deepEqual(decideDragCommit(0.2, 2.0), { target: 1, isFlick: true });
  assert.deepEqual(decideDragCommit(0.8, -2.0), { target: 0, isFlick: true });
});

test("resolveDragLock waits for hysteresis then locks to drag or scroll", () => {
  assert.equal(resolveDragLock(2, 2, "x", 6), null);
  assert.equal(resolveDragLock(14, 3, "x", 6), "drag");
  assert.equal(resolveDragLock(3, 14, "x", 6), "scroll");
  assert.equal(resolveDragLock(3, 14, "y", 6), "drag");
  assert.equal(resolveDragLock(14, 3, "y", 6), "scroll");
});

test("createScrollLock locks documentElement without touching body overflow so sticky elements stay pinned", () => {
  const bodyStyle = { overflow: "", paddingRight: "" };
  const htmlStyle = { overflow: "auto", paddingRight: "8px" };
  const fakeDoc = {
    body: { style: bodyStyle },
    documentElement: { clientWidth: 1000, style: htmlStyle },
  };
  const lock = createScrollLock(() => 1016);

  const releaseA = lock.acquire(fakeDoc);
  assert.equal(lock.count(), 1);
  assert.equal(htmlStyle.overflow, "hidden");
  assert.equal(htmlStyle.paddingRight, "16px");
  assert.equal(bodyStyle.overflow, "", "body.style.overflow must stay untouched so html{overflow-x:clip} does not break position:sticky");
  assert.equal(bodyStyle.paddingRight, "");

  // Second dialog opens while first is still open.
  const releaseB = lock.acquire(fakeDoc);
  assert.equal(lock.count(), 2);
  assert.equal(htmlStyle.overflow, "hidden");
  assert.equal(bodyStyle.overflow, "");

  // First dialog closes: documentElement MUST stay locked for the second dialog.
  releaseA();
  assert.equal(lock.count(), 1);
  assert.equal(htmlStyle.overflow, "hidden");

  // Calling releaseA again is a safe no-op.
  releaseA();
  assert.equal(lock.count(), 1);
  assert.equal(htmlStyle.overflow, "hidden");

  // Second dialog closes: exact original documentElement styles are restored.
  releaseB();
  assert.equal(lock.count(), 0);
  assert.equal(htmlStyle.overflow, "auto");
  assert.equal(htmlStyle.paddingRight, "8px");
  assert.equal(bodyStyle.overflow, "");
});

test("createOverlayStack tracks LIFO topmost dialog for Escape handling", () => {
  const stack = createOverlayStack();
  assert.equal(stack.size(), 0);

  stack.push("dialog-a");
  assert.equal(stack.isTop("dialog-a"), true);

  stack.push("dialog-b");
  assert.equal(stack.isTop("dialog-a"), false);
  assert.equal(stack.isTop("dialog-b"), true);
  assert.equal(stack.size(), 2);

  stack.remove("dialog-b");
  assert.equal(stack.isTop("dialog-a"), true);
  assert.equal(stack.isTop("dialog-b"), false);
  assert.equal(stack.size(), 1);

  stack.remove("dialog-a");
  assert.equal(stack.size(), 0);
});

test("controlled Crease with progress={0.5} never fires onSettle", async () => {
  const settled = [];
  await render(
    React.createElement(
      Crease,
      {
        mode: "corner",
        corner: "top-right",
        progress: 0.5,
        onSettle: (p) => settled.push(p),
      },
      React.createElement("div", null, "Body"),
    ),
  );
  await wait(80);
  assert.deepEqual(settled, [], "seek(0.5) on controlled Crease must not fire onSettle");
});

test("useFoldMotion with range fires onSettle once on spring arrival and never from seek()", async () => {
  const settled = [];
  let handle = null;
  function Probe() {
    handle = useFoldMotion({
      initial: -1,
      range: [-1, 1],
      speed: 4,
      onFrame: () => {},
      onSettle: (p) => settled.push(p),
    });
    return React.createElement("div");
  }

  await render(React.createElement(Probe));
  assert.ok(handle);

  // seek() to endpoints or midpoint must never fire onSettle for range callers.
  handle.seek(-1);
  handle.seek(0);
  handle.seek(1);
  handle.seek(-1);
  assert.deepEqual(settled, [], "seek() must never fire onSettle when range is set");

  // Animating -1 -> 1 passes through 0 without firing onSettle, and fires once at 1.
  handle.to(1);
  await wait(350);
  assert.deepEqual(settled, [1], "to(1) should fire onSettle once on arrival at 1");

  // Animating 1 -> 0 fires once at 0.
  handle.to(0);
  await wait(350);
  assert.deepEqual(settled, [1, 0], "to(0) should fire onSettle once on arrival at 0");
});

test("useFoldMotion without range keeps b44c2c2 settle behavior (0 and 1 only)", async () => {
  const settled = [];
  let handle = null;
  function Probe() {
    handle = useFoldMotion({
      initial: 0.5,
      speed: 4,
      onFrame: () => {},
      onSettle: (p) => settled.push(p),
    });
    return React.createElement("div");
  }

  await render(React.createElement(Probe));
  handle.seek(0.5);
  assert.deepEqual(settled, [], "seek(0.5) must not fire onSettle");

  handle.seek(0);
  assert.deepEqual(settled, [0], "non-range caller keeps b44c2c2 seek(0) settle behavior");

  handle.to(1);
  await wait(350);
  assert.deepEqual(settled, [0, 1], "non-range caller fires onSettle at 1");
});

/** Press on `el` and drag it along x by `dx` pixels, without letting go. */
async function hold(el, dx) {
  await pointer(el, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  await pointer(window, "pointermove", { pointerId: 1, clientX: dx, clientY: 0 });
}
/** Let go after a pause, so the release is judged by position and not as a flick. */
async function letGo(type = "pointerup") {
  await wait(90);
  await pointer(window, type, { pointerId: 1 });
}

/** A bare element bound to the driver with a 100px span. */
async function driver(initial = 0) {
  const seen = { commits: [], taps: 0 };
  let handle;
  let el;
  let setInitial;
  function Probe() {
    const [start, setStart] = React.useState(initial);
    setInitial = (value) => flush(() => setStart(value));
    handle = useFoldMotion({ initial: start, speed: 4, onFrame: () => {} });
    const ref = React.useRef(null);
    const { bindDrag } = handle;
    React.useEffect(() => {
      el = ref.current;
      return bindDrag(ref.current, {
        span: 100,
        onCommit: (target) => seen.commits.push(target),
        onTap: () => seen.taps++,
      });
    }, [bindDrag]);
    return React.createElement("div", { ref });
  }
  await render(React.createElement(Probe));
  return { seen, el, handle, setInitial: (value) => setInitial(value), latest: () => handle };
}

for (const [side, dx] of [[0, 90], [1, -90]]) {
  test(`a cancelled drag springs back to ${side} without committing`, async () => {
    const { seen, el, handle } = await driver(side);
    await hold(el, dx);
    assert.ok(Math.abs(handle.get() - side) > 0.8, "the drag moved past the midpoint");
    await letGo("pointercancel");
    await wait(350);
    assert.equal(handle.get(), side);
    assert.deepEqual(seen, { commits: [], taps: 0 });
  });
}

test("a cancelled drag returns to the side the fold was already heading to", async () => {
  const { seen, el, handle } = await driver(0);
  handle.to(1);
  await hold(el, -90);
  await letGo("pointercancel");
  await wait(350);
  assert.equal(handle.get(), 1);
  assert.deepEqual(seen.commits, []);
});

test("a cancelled press is not a tap, and a normal release still commits", async () => {
  const { seen, el, handle } = await driver(0);
  await pointer(el, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  await pointer(window, "pointercancel", { pointerId: 1 });
  assert.deepEqual(seen, { commits: [], taps: 0 });

  await hold(el, 90);
  await letGo();
  await wait(350);
  assert.equal(handle.get(), 1);
  assert.deepEqual(seen.commits, [1]);
});

// The two draggable creases: how to drag each one past its midpoint, and where it is.
const creases = {
  hinge: {
    props: { mode: "hinge", edge: "left", open: false },
    callback: "onOpenChange",
    // Rests closed; a left hinge opens by dragging right.
    at: (box) => box.querySelector("[data-fold-mode]").style.width,
    rest: "0px",
  },
  turn: {
    props: { mode: "turn", flipped: false },
    callback: "onFlippedChange",
    at: (box) => box.querySelector(".fold-turn-leaf").style.transform,
    rest: "",
  },
};

/** A crease whose callback is a new inline function on every render. */
async function crease(kind) {
  const { props, callback, at, rest: resting } = creases[kind];
  const calls = [];
  let update;
  function Harness() {
    const [extra, setExtra] = React.useState({ generation: 0, draggable: true, mounted: true });
    update = (patch) => flush(() => setExtra((e) => ({ ...e, ...patch })));
    const { generation, mounted, ...rest } = extra;
    if (!mounted) return null;
    return React.createElement(
      Crease,
      { speed: 4, ...props, ...rest, [callback]: (value) => calls.push([generation, value]) },
      React.createElement("div", { "data-test-width": "100" }, "Body"),
    );
  }
  const box = await render(React.createElement(Harness));
  const el = box.querySelector("[data-fold-mode]");
  return { el, calls, rest: resting, where: () => at(box), update: (patch) => update(patch) };
}

for (const kind of ["hinge", "turn"]) {
  test(`${kind}: a re-render during a drag keeps it going and the release calls the latest callback`, async () => {
    const c = await crease(kind);
    await hold(c.el, 40);
    await c.update({ generation: 1 });
    await pointer(window, "pointermove", { pointerId: 1, clientX: 90, clientY: 0 });
    await letGo();
    assert.deepEqual(c.calls, [[1, true]]);
  });

  test(`${kind}: turning draggable off while held settles the fold without committing`, async () => {
    const c = await crease(kind);
    await hold(c.el, 90);
    assert.notEqual(c.where(), c.rest);
    await c.update({ draggable: false });
    await wait(350);
    assert.equal(c.where(), c.rest);
    await letGo();
    assert.deepEqual(c.calls, []);
  });

  test(`${kind}: unmounting while held leaves no animation or listener running`, async () => {
    const listening = new Set();
    const { addEventListener, removeEventListener } = window;
    const raf = globalThis.requestAnimationFrame;
    let frames = 0;
    window.addEventListener = (type, fn, o) => { listening.add(fn); addEventListener.call(window, type, fn, o); };
    window.removeEventListener = (type, fn, o) => { listening.delete(fn); removeEventListener.call(window, type, fn, o); };
    try {
      const c = await crease(kind);
      await hold(c.el, 90);
      globalThis.requestAnimationFrame = (fn) => { frames++; return raf(fn); };
      await c.update({ mounted: false });
      await letGo();
      assert.equal(frames, 0, "no frame was requested after unmount");
      assert.equal(listening.size, 0);
      assert.deepEqual(c.calls, []);
    } finally {
      Object.assign(window, { addEventListener, removeEventListener });
      globalThis.requestAnimationFrame = raf;
    }
  });
}

test("hinge: changing edge while held settles the fold without committing", async () => {
  const c = await crease("hinge");
  await hold(c.el, 90);
  await c.update({ edge: "right" });
  await wait(350);
  assert.equal(c.where(), "0px");
  await letGo();
  assert.deepEqual(c.calls, []);
});

for (const [where, dx] of [["mid-way", 40], ["past the end", 150]]) {
  test(`stop() during a drag held ${where} keeps the resting side for a cancel`, async () => {
    const { seen, el, handle } = await driver(0);
    await hold(el, dx);
    handle.stop();
    await letGo("pointercancel");
    await wait(350);
    assert.equal(handle.get(), 0);
    assert.deepEqual(seen, { commits: [], taps: 0 });
  });
}

test("stop() during a to() animation makes that place the one a cancelled drag returns to", async () => {
  const { seen, el, handle } = await driver(0);
  handle.to(1);
  await wait(30);
  handle.stop();
  const stopped = handle.get();
  assert.ok(stopped > 0 && stopped < 1, `stopped part way, got ${stopped}`);
  await hold(el, 40);
  await letGo("pointercancel");
  await wait(350);
  assert.equal(handle.get(), stopped);
  assert.deepEqual(seen.commits, []);
});

/** Run `fn` with a counter of the animation frames requested while it runs. */
async function countFrames(fn) {
  const raf = globalThis.requestAnimationFrame;
  const count = { frames: 0 };
  globalThis.requestAnimationFrame = (cb) => {
    count.frames++;
    return raf(cb);
  };
  try {
    await fn();
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
  return count.frames;
}

// Two callers whose unbind runs in React's layout phase, before any useEffect cleanup.
const layoutBinders = {
  useLayoutEffect(bindDrag, options) {
    const ref = React.useRef(null);
    React.useLayoutEffect(() => bindDrag(ref.current, options), [bindDrag, options]);
    return ref;
  },
  useRefCallback(bindDrag, options) {
    return React.useCallback((node) => bindDrag(node, options), [bindDrag, options]);
  },
};

for (const [where, useBinder] of Object.entries(layoutBinders)) {
  test(`unmounting while held, bound with ${where}, starts no animation`, async () => {
    const commits = [];
    let hide;
    let el;
    const options = { span: 100, onCommit: (target) => commits.push(target) };
    function Probe() {
      const { bindDrag } = useFoldMotion({ onFrame: () => {} });
      const ref = useBinder(bindDrag, options);
      return React.createElement("div", { ref, "data-probe": "" });
    }
    function Harness() {
      const [shown, setShown] = React.useState(true);
      hide = () => flush(() => setShown(false));
      return shown ? React.createElement(Probe) : null;
    }
    el = (await render(React.createElement(Harness))).querySelector("[data-probe]");
    await hold(el, 90);
    const frames = await countFrames(async () => {
      await hide();
      await letGo();
    });
    assert.equal(frames, 0, "no frame was requested after unmount");
    assert.deepEqual(commits, []);
  });
}

test("a fold hidden by Suspense during a to() animation still ends at its target", async () => {
  let handle;
  let suspend;
  let resume;
  let hidden = false;
  function Probe() {
    handle = useFoldMotion({ onFrame: () => {} });
    React.useLayoutEffect(() => {
      hidden = false;
      return () => {
        hidden = true;
      };
    }, []);
    return React.createElement("div");
  }
  function Sibling({ pending }) {
    if (pending) React.use(pending);
    return null;
  }
  function Harness() {
    const [pending, setPending] = React.useState(null);
    suspend = () =>
      flush(() => setPending(new Promise((done) => (resume = () => flush(() => done())))));
    return React.createElement(
      React.Suspense,
      { fallback: null },
      React.createElement(Probe),
      React.createElement(Sibling, { pending }),
    );
  }

  await render(React.createElement(Harness));
  handle.to(1);
  await suspend();
  assert.equal(hidden, true, "Suspense ran the layout cleanups");
  assert.ok(handle.get() < 1, "hidden part way through the animation");
  await resume();
  await wait(1500);
  assert.equal(hidden, false, "shown again");
  assert.equal(handle.get(), 1);
});

test("a cancelled drag returns to an initial that changed before anything moved the fold", async () => {
  const { el, setInitial, latest } = await driver(0);
  await setInitial(1);
  await hold(el, -90);
  await letGo("pointercancel");
  await wait(350);
  assert.equal(latest().get(), 1);
});

test("a flick commits the way it was thrown, even short of the midpoint", async () => {
  const { seen, el, handle } = await driver(0);
  await pointer(el, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  await wait(10);
  await pointer(window, "pointermove", { pointerId: 1, clientX: 30, clientY: 0 });
  assert.ok(handle.get() < 0.5, "released short of the midpoint");
  await pointer(window, "pointerup", { pointerId: 1 });
  await wait(350);
  assert.equal(handle.get(), 1);
  assert.deepEqual(seen, { commits: [1], taps: 0 });
});

test("a short press without a drag is a tap", async () => {
  const { seen, el, handle } = await driver(0);
  await pointer(el, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  await pointer(window, "pointerup", { pointerId: 1 });
  assert.deepEqual(seen, { commits: [], taps: 1 });
  assert.equal(handle.get(), 0);
});

test("turn: changing axis while held settles the fold without committing", async () => {
  const c = await crease("turn");
  await hold(c.el, 90);
  assert.notEqual(c.where(), "");
  await c.update({ axis: "x" });
  await wait(350);
  assert.equal(c.where(), "");
  await letGo();
  assert.deepEqual(c.calls, []);
});
