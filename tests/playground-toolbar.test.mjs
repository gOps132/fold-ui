import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, pointer, render, React, wait, window } from "./helpers/dom.mjs";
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
globalThis.IntersectionObserver = window.IntersectionObserver = class { observe() {} disconnect() {} };

const { Canvas } = await import("@/app/playground/canvas");

afterEach(async () => {
  await cleanup();
  window.localStorage.clear();
});

const { assertFocus, focus, key } = await import("./helpers/dom.mjs");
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

const fold = (box) => box.querySelector(".c-switch");

/** Runs `check` while every frame reads a clock that has not moved, so the paper is still where it started. */
async function onTheFirstFrame(check) {
  const real = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => setTimeout(() => fn(0), 1);
  try {
    await check();
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = real;
  }
}

test("the switch names the way the paper is heading, and a second press during the movement turns it round", async () => {
  for (const kind of ["text", "shape"]) {
    const box = await canvasWith(kind);
    assert.equal(fold(box).textContent, "Unfold all", kind);
    await onTheFirstFrame(async () => {
      await click(fold(box));
      await wait(10);
      assert.equal(fold(box).textContent, "Fold all", `${kind}: still heading flat just after it started`);
    });
    await wait(60);
    assert.equal(fold(box).textContent, "Fold all", kind);
    await onTheFirstFrame(async () => {
      await click(fold(box));
      await wait(10);
      assert.equal(fold(box).textContent, "Unfold all", `${kind}: heading folded again`);
    });
    await wait(60);
    assert.equal(fold(box).textContent, "Unfold all", kind);
    await cleanup();
    window.localStorage.clear();
  }
});

test("with one piece flat and one folded the switch reads Fold all, and folds them both", async () => {
  const box = await canvasWith("text", "shape");
  await pointer(box.querySelector(".c-grab"), "dblclick");
  await wait(2);
  assert.equal(fold(box).textContent, "Fold all");
  await click(fold(box));
  assert.equal(fold(box).textContent, "Unfold all");
});

test("the fold switch is off while the sheet is bare", async () => {
  const box = await canvasWith("text");
  assert.equal(fold(box).disabled, false);
  await key(box.querySelector(".c-grab"), "Delete");
  assert.equal(fold(box).disabled, true);
  await click(button(box, "Undo"));
  assert.equal(fold(box).disabled, false);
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

const zoomBar = (box) => box.querySelector('[role="toolbar"][aria-label="Zoom"]');

test("the Zoom controls button comes before what it opens, and Escape closes them and returns to it", async () => {
  const box = await canvasWith("text");
  const bar = zoomBar(box);
  const more = button(bar, "Zoom controls");
  assert.equal(bar.querySelector("button") === more, true, "Tab goes on from the button into what it opened");
  await click(more);
  const zoomIn = button(bar, "Zoom in");
  await focus(zoomIn);
  await key(zoomIn, "Escape");
  assert.equal(more.getAttribute("aria-expanded"), "false");
  assertFocus(more);
});

test("Escape closes Settings from the button that opened it and from the closed Colours button", async () => {
  const box = await canvasWith("text");
  const settings = button(box, "Settings");
  const panel = () => box.querySelector(".c-panel") !== null;
  await focus(settings);
  await click(settings);
  await key(settings, "Escape");
  assert.equal(panel(), false, "from the Settings button");

  await click(settings);
  const colours = () => box.querySelector('.c-panel button[aria-label^="Colours:"]');
  await click(button(box, "Scene"));
  await focus(colours());
  await click(colours());
  await key(document.activeElement, "Escape");
  assert.equal(panel(), true, "the open list takes the first Escape");
  assert.equal(colours().getAttribute("aria-expanded"), "false");
  assertFocus(colours());
  await key(colours(), "Escape");
  assert.equal(panel(), false, "from the closed Colours button");
  assertFocus(settings);
});

test("on a phone, Show all leaves the bottom of the sheet to the zoom button", async () => {
  // A column of pieces, so that height is what limits the fit.
  let board = emptyBoard();
  for (const y of [0, 700, 1400]) board = addItem(board, "text", { x: 0, y });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));
  box.querySelector(".c-stage").getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 640 });
  await click(button(zoomBar(box), "Show all"));
  const lowest = Math.max(...[...box.querySelectorAll(".c-fold")].map((el) => parseFloat(el.style.top) + parseFloat(el.style.height)));
  // The button is 46px tall and sits 12px up; fitView's own margin is 48px.
  assert.ok(lowest <= 640 - 58 - 48 + 0.5, `the lowest piece ends at ${lowest}`);
});

const css = (await import("node:fs")).readFileSync("app/playground/canvas.css", "utf8");

test("the first settings group sits under Done with no rule or padding of its own", async () => {
  const box = await canvasWith("text");
  await click(button(box, "Settings"));
  const selector = css.match(/^([^{}\n]*\.p-group[^{}\n]*)\{ border-top: 0; padding-block: 0\.75rem 1\.25rem; \}/m)[1].trim();
  assert.equal(box.querySelector(selector) !== null, true, `${selector} matches the first group`);
});

test("beside the settings panel the hint keeps clear of it", () => {
  assert.match(css, /@media \(min-width: 52rem\)\s*\{\s*\.c-board:has\(\.c-panel\) \.c-hint \{ right: calc\(20rem \+ var\(--gutter\)\); \}/);
});
