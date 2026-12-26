import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, pointer, render, React, window } from "./helpers/dom.mjs";
import { addItem, emptyBoard, updateItem } from "@/lib/playground-canvas";
import { MAX_TILT } from "@/registry/fold-ui/lib/fold-ui/origami/view";

// Minimal 2D canvas stub so Canvas / Paper can mount in jsdom.
const gradient = { addColorStop() {}, setTransform() {} };
window.HTMLCanvasElement.prototype.getContext = () =>
  new Proxy({}, {
    get: (made, name) => (name in made ? made[name] : () => (name === "getImageData" || name === "createImageData" ? { data: new Uint8ClampedArray(4) } : gradient)),
    set: (made, name, value) => ((made[name] = value), true),
  });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientWidth", { get: () => 240, configurable: true });
Object.defineProperty(window.HTMLCanvasElement.prototype, "clientHeight", { get: () => 240, configurable: true });
window.HTMLElement.prototype.setPointerCapture ??= () => {};
globalThis.devicePixelRatio = 1;
globalThis.localStorage = window.localStorage;
globalThis.innerWidth = 1440;
globalThis.innerHeight = 900;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { FoldSettings } = await import("@/app/playground/panel");
const { Canvas } = await import("@/app/playground/canvas");

afterEach(async () => {
  await cleanup();
  window.localStorage.clear();
});

const h = React.createElement;
const printed = { id: "221", name: "Test", face: "#000000", back: "#ffffff" };

function rangeByLabel(box, text) {
  const label = [...box.querySelectorAll("label")].find((el) => el.textContent?.trim() === text);
  if (!label) return null;
  return box.ownerDocument.getElementById(label.getAttribute("for"));
}

test("Tilt covers 0..MAX_TILT and Tilt, Turn and Drag to look around show only on pieces they affect", async () => {
  const shapeBoard = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const box = await render(h(FoldSettings, {
    item: shapeBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));

  const tilt = rangeByLabel(box, "Tilt");
  assert.ok(tilt, "shape shows Tilt");
  assert.equal(Number(tilt.min), 0);
  assert.equal(Number(tilt.max), MAX_TILT);
  assert.ok(rangeByLabel(box, "Turn"), "shape shows Turn");
  assert.ok([...box.querySelectorAll("label")].some((el) => el.textContent?.includes("Drag to look around")));
  await cleanup();

  const textBoard = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const textBox = await render(h(FoldSettings, {
    item: textBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.equal(rangeByLabel(textBox, "Tilt"), null, "strip text hides Tilt");
  assert.equal(rangeByLabel(textBox, "Turn"), null, "strip text hides Turn");
  assert.equal([...textBox.querySelectorAll("label")].some((el) => el.textContent?.includes("Drag to look around")), false);
  await cleanup();

  const morphText = updateItem(textBoard, textBoard.items[0].id, { method: "morph" }).items[0];
  const morphBox = await render(h(FoldSettings, {
    item: morphText,
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.ok(rangeByLabel(morphBox, "Tilt"), "morph text shows Tilt");
  assert.ok(rangeByLabel(morphBox, "Turn"), "morph text shows Turn");
});

test("with Drag to look around on, dragging inside turns the selected piece and Move still moves it", async () => {
  const board = addItem(emptyBoard(), "shape", { x: 100, y: 100 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  // Select the shape and open Settings.
  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
    await click(settingsBtn);
  }
  const orbitLabel = [...box.querySelectorAll("label")].find((el) => el.textContent?.includes("Drag to look around"));
  assert.ok(orbitLabel, "Drag to look around toggle is shown");
  await click(orbitLabel.querySelector("input"));

  const fold = box.querySelector(".c-fold");
  assert.equal(fold.getAttribute("data-orbiting"), "true");
  assert.equal(fold.querySelector(".c-grab"), null);
  const moveHandle = fold.querySelector(".c-move");
  assert.ok(moveHandle, "Move handle is shown while orbiting");

  const leftBefore = fold.style.left;
  const topBefore = fold.style.top;
  const canvas = fold.querySelector("canvas");
  await pointer(canvas, "pointerdown", { pointerId: 1, button: 0, clientX: 120, clientY: 120, timeStamp: 10 });
  await pointer(canvas, "pointermove", { pointerId: 1, button: 0, clientX: 80, clientY: 90, timeStamp: 40 });
  await pointer(canvas, "pointerup", { pointerId: 1, button: 0, clientX: 80, clientY: 90, timeStamp: 200 });

  assert.equal(fold.style.left, leftBefore, "dragging canvas does not move piece horizontally");
  assert.equal(fold.style.top, topBefore, "dragging canvas does not move piece vertically");
  const tilt = rangeByLabel(box, "Tilt");
  const turn = rangeByLabel(box, "Turn");
  assert.ok(Number(tilt.value) > 0, `expected tilt > 0, got ${tilt.value}`);
  assert.notEqual(Number(turn.value), 0, `expected turn !== 0, got ${turn.value}`);

  // Dragging Move handle moves the piece.
  await pointer(moveHandle, "pointerdown", { pointerId: 2, button: 0, clientX: 10, clientY: 10 });
  await pointer(moveHandle, "pointermove", { pointerId: 2, button: 0, clientX: 60, clientY: 40 });
  await pointer(moveHandle, "pointerup", { pointerId: 2, button: 0, clientX: 60, clientY: 40 });
  assert.notEqual(fold.style.left, leftBefore, "Move handle moves piece horizontally");
  assert.notEqual(fold.style.top, topBefore, "Move handle moves piece vertically");
});
