import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { cleanup, click, pointer, render, React, window } from "./helpers/dom.mjs";

const gradient = { addColorStop() {}, setTransform() {} };
window.HTMLCanvasElement.prototype.getContext = () =>
  new Proxy(
    {},
    {
      get: (made, name) =>
        name in made
          ? made[name]
          : name === "measureText"
            ? () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
            : name === "getImageData" || name === "createImageData"
              ? (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4) })
              : () => gradient,
      set: (made, name, value) => ((made[name] = value), true),
    },
  );
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientWidth", { get: () => 240, configurable: true });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientHeight", { get: () => 240, configurable: true });
window.HTMLElement.prototype.setPointerCapture ??= () => {};
globalThis.devicePixelRatio = 1;
globalThis.localStorage = window.localStorage;
globalThis.innerWidth = 390;
globalThis.innerHeight = 844;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class {
  moveTo() {}
  lineTo() {}
  closePath() {}
  addPath() {}
  rect() {}
};

const { Paper } = await import("@/app/playground/fold");
const { Canvas } = await import("@/app/playground/canvas");
const { addItem, emptyBoard } = await import("@/lib/playground-canvas");

const h = React.createElement;
const colours = { face: "#a62c37", back: "#a5c8d1" };

function setHidden(value) {
  Object.defineProperty(window.document, "hidden", { value, configurable: true });
  window.document.dispatchEvent(new window.Event("visibilitychange"));
}

afterEach(async () => {
  setHidden(false);
  await cleanup();
  window.localStorage.clear();
});

test("playground Words and Shapes pause while tab is hidden and resume when visible", async () => {
  const board = addItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "shape", { x: 300, y: 0 });
  const [textItem, shapeItem] = board.items;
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
      h(Paper, { item: shapeItem, paper: colours, fresh: false, active: true, register }),
    ),
  );

  const textHandle = handles.get(textItem.id);
  const shapeHandle = handles.get(shapeItem.id);
  await act(async () => {
    textHandle.seek(0);
    textHandle.fold();
    shapeHandle.seek(0);
    shapeHandle.fold();
  });
  assert.equal(textHandle.at().animating, true, "text piece starts animating");
  assert.equal(shapeHandle.at().animating, true, "shape piece starts animating");

  await act(async () => setHidden(true));
  assert.equal(textHandle.at().animating, false, "text piece pauses when tab is hidden");
  assert.equal(shapeHandle.at().animating, false, "shape piece pauses when tab is hidden");

  await act(async () => setHidden(false));
  assert.equal(textHandle.at().animating, true, "text piece resumes when tab becomes visible");
  assert.equal(shapeHandle.at().animating, true, "shape piece resumes when tab becomes visible");
});

test("playground Canvas keeps sibling canvases intact during drag and opens Settings immediately", async () => {
  const board = addItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "shape", { x: 300, y: 0 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  // Narrow viewport: Settings panel starts closed.
  assert.equal(box.querySelector(".c-panel"), null, "panel starts closed on narrow viewport");

  const canvasesBefore = [...box.querySelectorAll(".c-fold canvas")];
  assert.equal(canvasesBefore.length, 2);

  // Drag the first fold; neither canvas element should be torn down.
  const firstGrab = box.querySelectorAll(".c-grab")[0];
  await pointer(firstGrab, "pointerdown", { pointerId: 1, button: 0, clientX: 20, clientY: 20 });
  await pointer(firstGrab, "pointermove", { pointerId: 1, button: 0, clientX: 60, clientY: 40 });
  await pointer(firstGrab, "pointerup", { pointerId: 1, button: 0, clientX: 60, clientY: 40 });

  const canvasesAfter = [...box.querySelectorAll(".c-fold canvas")];
  assert.equal(canvasesAfter[0], canvasesBefore[0]);
  assert.equal(canvasesAfter[1], canvasesBefore[1]);

  // Clicking Settings opens the panel immediately.
  const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
  await click(settingsBtn);
  assert.ok(box.querySelector(".c-panel"), "panel opens when Settings is clicked");
  assert.ok(box.querySelector(".c-panel .p-group"), "panel content renders");
});
