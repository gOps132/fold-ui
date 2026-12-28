import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, pointer, render, React, window } from "./helpers/dom.mjs";
import { addItem, emptyBoard } from "@/lib/playground-canvas";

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
globalThis.FileReader = window.FileReader;
globalThis.innerWidth = 1440;
globalThis.innerHeight = 900;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { Canvas } = await import("@/app/playground/canvas");

afterEach(async () => {
  await cleanup();
  window.localStorage.clear();
});

const { key } = await import("./helpers/dom.mjs");
const h = React.createElement;

const button = (box, name) =>
  [...box.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent.trim()) === name);
const names = (el) => [...el.querySelectorAll("button:not([role=menuitem])")].map((b) => b.textContent.trim());

async function canvasWith(...kinds) {
  let board = emptyBoard();
  for (const kind of kinds) board = addItem(board, kind, { x: 0, y: 0 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  return render(h(Canvas));
}

test("the main toolbar holds four controls: Add, one fold switch, Undo and Settings", async () => {
  const box = await canvasWith("text");
  const bar = box.querySelector('[role="toolbar"][aria-label="Add and fold"]');
  assert.deepEqual(names(bar), ["Add", "Unfold all", "Undo", "Settings"]);
  await click(button(bar, "Unfold all"));
  assert.deepEqual(names(bar), ["Add", "Fold all", "Undo", "Settings"]);
});

test("Add opens a menu that puts text, a shape or a sequence on the sheet", async () => {
  for (const [label, kind] of [["Text", "Text piece"], ["Shape", "Shape piece"], ["Sequence", "Sequence of"]]) {
    const box = await canvasWith();
    await click(button(box, "Add"));
    const item = [...box.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.trim() === label);
    await click(item);
    assert.ok(box.querySelector(".c-fold .c-grab").getAttribute("aria-label").startsWith(kind), label);
    await cleanup();
    window.localStorage.clear();
  }
});

test("zoom is one control: a button that opens zoom out, 100%, zoom in and Show all, and Escape closes it", async () => {
  const box = await canvasWith("text");
  const more = button(box, "Zoom controls");
  assert.equal(more.getAttribute("aria-expanded"), "false");
  await click(more);
  assert.equal(more.getAttribute("aria-expanded"), "true");
  const zoom = more.closest('[role="toolbar"]');
  for (const name of ["Zoom out", "Zoom to 100%", "Zoom in", "Show all"]) assert.ok(button(zoom, name), name);
  await key(button(zoom, "Zoom in"), "Escape");
  assert.equal(more.getAttribute("aria-expanded"), "false");
});

test("settings can be dismissed with Done or Escape, and focus goes back to Settings", async () => {
  const box = await canvasWith("text");
  const settings = button(box, "Settings");
  if (!box.querySelector(".c-panel")) await click(settings);
  await click(button(box.querySelector(".c-panel"), "Done"));
  assert.equal(box.querySelector(".c-panel"), null);
  assert.equal(document.activeElement, settings);
  await click(settings);
  await key(button(box.querySelector(".c-panel"), "Done"), "Escape");
  assert.equal(box.querySelector(".c-panel"), null);
});

test("a short hint stands in for the instructions and goes away after first use", async () => {
  const box = await canvasWith("text");
  assert.ok(box.querySelector(".c-hint"), "hint shows on first visit");
  assert.equal(box.querySelector(".c-panel ul"), null, "no instruction list in settings");
  await pointer(box.querySelector(".c-stage"), "pointerdown", { pointerId: 1, button: 0, clientX: 5, clientY: 5 });
  assert.equal(box.querySelector(".c-hint"), null);
  await cleanup();
  const again = await render(h(Canvas));
  assert.equal(again.querySelector(".c-hint"), null, "stays gone on the next visit");
});

test("adding a piece counts as first use, so the hint leaves before the piece can sit under it", async () => {
  const box = await canvasWith();
  await click(button(box, "Add"));
  await click([...box.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.trim() === "Shape"));
  assert.ok(!box.querySelector(".c-hint"));
});

test("settings show the common controls first and keep the rest in closed, named sections", async () => {
  const box = await canvasWith("shape");
  if (!box.querySelector(".c-panel")) await click(button(box, "Settings"));
  const sections = () => [...box.querySelectorAll(".c-panel .c-fold-trigger")].map((b) => [b.textContent.trim(), b.getAttribute("aria-expanded")]);
  assert.deepEqual(sections(), [["Scene", "false"]]);
  await click(box.querySelector(".c-grab"));
  const piece = sections();
  assert.ok(["Start", "Presets", "Paper", "Take it with you"].every((title) => piece.some(([t]) => t === title)), JSON.stringify(piece));
  assert.ok(piece.every(([, open]) => open === "false"), JSON.stringify(piece));
});
