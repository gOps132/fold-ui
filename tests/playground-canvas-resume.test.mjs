import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { cleanup, render, wait, window, React } from "./helpers/dom.mjs";

// jsdom draws nothing: each canvas keeps the outline of its last frame, which is what a visitor sees.
const frames = new WeakMap();
const gradient = { addColorStop() {}, setTransform() {} };
window.HTMLCanvasElement.prototype.getContext = function () {
  return sketch(this);
};
function sketch(canvas) {
  if (!frames.has(canvas)) frames.set(canvas, []);
  return new Proxy({}, {
    get: (made, name) => name in made ? made[name] : (...args) => {
      if (name === "clearRect") frames.set(canvas, []);
      if (name === "moveTo" || name === "lineTo") frames.get(canvas).push(args.map((n) => Math.round(n)).join());
      if (name === "getImageData" || name === "createImageData") return { data: new Uint8ClampedArray(4) };
      return gradient;
    },
    set: (made, name, value) => ((made[name] = value), true),
  });
}
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientWidth", { get: () => 240 });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientHeight", { get: () => 240 });
globalThis.devicePixelRatio = 1;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { Paper } = await import("@/app/playground/fold");
const { addItem, emptyBoard } = await import("@/lib/playground-canvas");

afterEach(cleanup);
const h = React.createElement;
const colours = { face: "#a62c37", back: "#a5c8d1" };

/** One fold on a canvas whose tab can be left and come back to. */
async function sheet(kind, fresh) {
  const item = addItem(emptyBoard(), kind, { x: 0, y: 0 }).items[0];
  let show, handle;
  const register = (_, made) => (handle = made);
  function Tabs() {
    const [active, setActive] = React.useState(true);
    show = setActive;
    return h(Paper, { item, paper: colours, fresh, active, register });
  }
  const box = await render(h(Tabs));
  const canvas = box.querySelector("canvas");
  const picture = () => frames.get(canvas).join(" ");
  const does = (name, ...args) => act(async () => handle[name](...args));
  return {
    picture,
    does,
    /** Leaves for the other tab after `ms`, comes back and lets the paper come to rest. */
    async leaveAfter(ms) {
      await wait(ms);
      await act(async () => show(false));
      await wait(100);
      await act(async () => show(true));
      await wait(2500);
    },
    async end(folded) {
      await does("jump", folded);
      return picture();
    },
  };
}

for (const kind of ["shape", "chain"]) {
  for (const ms of [150, 500]) {
    test(`a new ${kind} left ${ms} ms into its fold finishes folding`, async () => {
      const paper = await sheet(kind, true);
      await paper.leaveAfter(ms);
      const rest = paper.picture();
      assert.equal(rest, await paper.end(true));
    });

    test(`a ${kind} left ${ms} ms into flattening ends flat`, async () => {
      const paper = await sheet(kind, false);
      await paper.does("toggle");
      await paper.leaveAfter(ms);
      const rest = paper.picture();
      assert.equal(rest, await paper.end(false));
    });
  }
}

test("folded text and a flat sequence on the canvas keep independent progress", async () => {
  const board = addItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "chain", { x: 200, y: 0 });
  const [textItem, chainItem] = board.items;
  const handles = new Map();
  const register = (id, made) => {
    if (made) handles.set(id, made);
    else handles.delete(id);
  };
  await render(
    h(
      "div",
      null,
      h(Paper, { item: textItem, paper: colours, fresh: false, active: true, register }),
      h(Paper, { item: chainItem, paper: colours, fresh: false, active: true, register }),
    ),
  );
  await act(async () => {
    handles.get(textItem.id).seek(1);
    handles.get(chainItem.id).seek(0);
  });
  await wait(50);
  assert.equal(handles.get(textItem.id).at().progress, 1);
  assert.equal(handles.get(chainItem.id).at().progress, 0);

  await act(async () => {
    handles.get(chainItem.id).seek(2);
  });
  await wait(50);
  assert.equal(handles.get(textItem.id).at().progress, 1);
  assert.equal(handles.get(chainItem.id).at().progress, 2);
});
