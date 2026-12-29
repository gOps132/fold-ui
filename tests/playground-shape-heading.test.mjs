import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { cleanup, key, pointer, render, setReducedMotion, wait, window, React } from "./helpers/dom.mjs";

// jsdom draws nothing: the paper only needs a context that accepts every call.
const gradient = { addColorStop() {}, setTransform() {} };
window.HTMLCanvasElement.prototype.getContext = () =>
  new Proxy({}, {
    get: (made, name) => name in made ? made[name] : () => (name === "getImageData" || name === "createImageData" ? { data: new Uint8ClampedArray(4) } : gradient),
    set: (made, name, value) => ((made[name] = value), true),
  });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientWidth", { get: () => 240 });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientHeight", { get: () => 240 });
window.HTMLElement.prototype.setPointerCapture = () => {};
globalThis.devicePixelRatio = 1;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { Paper } = await import("@/app/playground/fold");
const { addItem, emptyBoard } = await import("@/lib/playground-canvas");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;
const colours = { face: "#a62c37", back: "#a5c8d1" };

/** One fold on a canvas, with what the Fold all switch would be told about it. */
async function sheet(kind, { fresh = false, selected = false, ...patch } = {}) {
  let item = { ...addItem(emptyBoard(), kind, { x: 0, y: 0 }).items[0], ...patch };
  let set, handle, unwatch;
  const said = { folded: undefined, progress: [] };
  const register = (_, made) => {
    unwatch?.();
    handle = made;
    unwatch = made?.watch((progress) => {
      said.progress.push(progress);
      said.folded = made.folded();
    });
  };
  function Tabs() {
    const [state, setState] = React.useState({ item, active: true });
    set = setState;
    return h(Paper, { item: state.item, paper: colours, fresh, selected, active: state.active, register });
  }
  const box = await render(h(Tabs));
  const canvas = box.querySelector("canvas");
  return {
    said,
    canvas,
    handle: () => handle,
    does: (name, ...args) => act(async () => handle[name](...args)),
    at: () => handle.at(),
    async change(next) {
      item = { ...item, ...next };
      await act(async () => set({ item, active: true }));
    },
    async remount() {
      await act(async () => set({ item, active: false }));
      await wait(100);
      await act(async () => set({ item, active: true }));
    },
    async tap() {
      const where = { pointerId: 1, button: 0, clientX: 20, clientY: 20 };
      await pointer(canvas, "pointerdown", where);
      await pointer(canvas, "pointerup", where);
    },
    async settle() {
      await wait(100);
      for (let i = 0; i < 60 && handle.at().animating; i++) await wait(100);
    },
  };
}

const threeStops = () => addItem(emptyBoard(), "chain", { x: 0, y: 0 }).items[0].chain.slice(0, 3);

test("a shape that was folded and then tapped flat in orbit no longer counts as folded", async () => {
  const paper = await sheet("shape", { orbit: true, selected: true });
  await paper.does("fold");
  await paper.settle();
  await paper.tap();
  await paper.settle();
  assert.equal(paper.at().progress, 0);
  assert.equal(paper.said.folded, false);
});

test("a finished sequence given another stop no longer counts as folded", async () => {
  const stops = threeStops();
  const paper = await sheet("chain", { chain: stops });
  await paper.does("fold");
  await paper.settle();
  assert.equal(paper.said.folded, true);
  await paper.change({ chain: [...stops, "square"] });
  await paper.settle();
  assert.equal(paper.at().progress, 2);
  assert.equal(paper.at().max, 3);
  assert.equal(paper.said.folded, false);
});

test("saving a picture mid-fold leaves the switch telling where the paper stopped", async () => {
  const paper = await sheet("shape");
  await paper.does("jump", false);
  await paper.does("fold");
  await wait(60);
  assert.equal(paper.at().animating, true);
  await act(async () => paper.handle().player().setProgress(0.5));
  await paper.settle();
  assert.equal(paper.said.folded, false);
});

test("sent back to a middle stop, the switch changes at once and reverses", async () => {
  const paper = await sheet("chain", { chain: threeStops() });
  await paper.does("jump", true);
  await paper.does("stepTo", 1);
  assert.equal(paper.said.folded, false);
  await paper.does("toggle");
  assert.equal(paper.said.folded, true);
  await paper.settle();
  assert.equal(paper.at().progress, 2);
});

test("paper left on the way to a middle stop goes on to that stop", async () => {
  const paper = await sheet("chain", { chain: threeStops() });
  await paper.does("jump", true);
  await paper.does("stepTo", 1);
  await wait(60);
  await paper.remount();
  await paper.settle();
  assert.equal(paper.at().progress, 1);
});

test("paper heading for the end still goes to the end when a stop is added", async () => {
  const stops = threeStops();
  const paper = await sheet("chain", { chain: stops });
  await paper.does("jump", false);
  await paper.does("fold");
  await wait(60);
  assert.equal(paper.at().animating, true);
  await paper.change({ chain: [...stops, "square"] });
  await paper.settle();
  assert.equal(paper.at().progress, 3);
});

for (const [name, tap] of [
  ["a tap", (paper) => paper.tap()],
  ["Enter", (paper) => key(paper.canvas, "Enter")],
]) {
  test(`${name} in orbit while the paper moves turns the switch at once`, async () => {
    const paper = await sheet("shape", { orbit: true, selected: true });
    await paper.does("jump", true);
    await paper.does("flatten");
    await wait(30);
    assert.equal(paper.at().animating, true);
    await tap(paper);
    assert.equal(paper.said.folded, true);
    await paper.settle();
    assert.equal(paper.at().progress, 1);
    assert.equal(paper.said.folded, true);
  });
}

test("folded words told to flatten under reduced motion report where the paper is", async () => {
  setReducedMotion(true);
  const paper = await sheet("text");
  paper.said.progress.length = 0;
  await paper.does("flatten");
  assert.deepEqual([...new Set(paper.said.progress)], [0]);
});
