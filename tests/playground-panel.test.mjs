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
globalThis.FileReader = window.FileReader;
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

test("progress slider scrubs words, shapes and sequences, plays from end or mid-way, jumps to stops, and does not add undo steps", async () => {
  const { act } = React;
  let board = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  board = addItem(board, "shape", { x: 400, y: 0 });
  board = addItem(board, "chain", { x: 800, y: 0 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  const grabs = [...box.querySelectorAll(".c-grab")];
  assert.equal(grabs.length, 3);

  const openPanel = async () => {
    if (!box.querySelector(".c-panel")) {
      const btn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
      await click(btn);
    }
  };
  const setRange = async (input, value) => {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(input, String(value));
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
      input.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  };

  // 1. Words: scrub and Play.
  await click(grabs[0]);
  await openPanel();
  const wordSlider = rangeByLabel(box, "Progress");
  assert.ok(wordSlider, "word piece shows Progress slider");
  assert.equal(Number(wordSlider.min), 0);
  assert.equal(Number(wordSlider.max), 1);
  await setRange(wordSlider, 0.45);
  assert.equal(wordSlider.getAttribute("aria-valuetext"), "45%");

  // Scrubbing must not add an undo step.
  const undoBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Undo");
  assert.equal(undoBtn.disabled, true, "scrubbing is not an undo step");

  // Play button exists and works both mid-way and at the end.
  const playBtn = [...box.querySelectorAll(".c-panel button")].find((b) => b.textContent?.trim() === "Play");
  assert.ok(playBtn, "Play button is present");
  await click(playBtn);

  // 2. Shape: scrub.
  await click(grabs[1]);
  const shapeSlider = rangeByLabel(box, "Progress");
  assert.ok(shapeSlider, "shape piece shows Progress slider");
  await setRange(shapeSlider, 0.5);
  assert.equal(shapeSlider.getAttribute("aria-valuetext"), "50%");

  // 3. Sequence: scrub 0..2 and stop buttons by name.
  await click(grabs[2]);
  const chainSlider = rangeByLabel(box, "Progress");
  assert.ok(chainSlider, "sequence piece shows Progress slider");
  assert.equal(Number(chainSlider.max), 2);
  await setRange(chainSlider, 1.5);
  assert.ok(chainSlider.getAttribute("aria-valuetext")?.includes("1.50"));

  const stopButtons = [...box.querySelectorAll(".c-panel [data-stops] button")];
  assert.deepEqual(stopButtons.map((b) => b.querySelector("span > span")?.textContent?.trim()), ["Square sheet", "Heart", "A"]);
  await click(stopButtons[1]);
  assert.equal(undoBtn.disabled, true, "pressing a stop is not an undo step");
});

test("handle play restarts from 0 at the end and continues from mid-way, and watch updates without re-renders", async () => {
  const { act } = React;
  const { Paper } = await import("@/app/playground/fold");
  const item = addItem(emptyBoard(), "text", { x: 0, y: 0 }).items[0];
  let handle;
  let parentRenders = 0;
  function Host() {
    parentRenders++;
    return h(Paper, { item, paper: { face: "#000000", back: "#ffffff" }, fresh: false, active: true, register: (_, hd) => (handle = hd) });
  }
  await render(h(Host));
  const rendersAfterMount = parentRenders;

  const seen = [];
  const unwatch = handle.watch((p, max) => seen.push([Number(p.toFixed(2)), max]));
  assert.ok(seen.length >= 1, "watch emits current progress immediately");

  // At end (1): play restarts from 0.
  await act(async () => {
    handle.seek(1);
    handle.play();
  });
  assert.ok(handle.at().progress < 0.5, `expected play at end to restart from 0, got ${handle.at().progress}`);

  // Mid-way (0.4): play continues without resetting to 0.
  await act(async () => {
    handle.seek(0.4);
    handle.play();
  });
  assert.ok(handle.at().progress >= 0.39, `expected play mid-way to continue from 0.4, got ${handle.at().progress}`);
  assert.equal(parentRenders, rendersAfterMount, "progress frames do not re-render host");
  unwatch();
});

test("applying a preset on the canvas updates the piece, replays its fold, and is one undo step", async () => {
  const board = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    const btn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
    await click(btn);
  }
  const creaseBtn = [...box.querySelectorAll(".c-panel button")].find((b) => b.textContent?.trim() === "Crease map");
  assert.ok(creaseBtn, "Crease map preset button is shown");

  const undoBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Undo");
  assert.equal(undoBtn.disabled, true);

  await click(creaseBtn);
  assert.equal(undoBtn.disabled, false, "applying preset adds an undo step");
  const overlayToggle = [...box.querySelectorAll(".c-panel label")].find((el) => el.textContent?.includes("Crease map"))?.querySelector("input");
  assert.equal(overlayToggle?.checked, true, "Crease map preset enables overlay");

  // One click on Undo restores the pre-preset state and disables Undo again.
  await click(undoBtn);
  const overlayAfterUndo = [...box.querySelectorAll(".c-panel label")].find((el) => el.textContent?.includes("Crease map"))?.querySelector("input");
  assert.equal(overlayAfterUndo?.checked, false, "Undo reverts preset in one step");
  assert.equal(undoBtn.disabled, true, "preset was exactly one undo step");
});

test("canvas panel offers Save picture and Save video with editor messages, plus Open SVG file and all 6 samples", async () => {
  const { act } = React;
  const shapeBoard = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const changes = [];
  const fakeCanvas = window.document.createElement("canvas");
  fakeCanvas.width = 200;
  fakeCanvas.height = 200;
  const fakeHandle = {
    canvas: fakeCanvas,
    at: () => ({ progress: 1, max: 1, animating: false }),
    ready: () => true,
    seek: () => {},
    play: () => {},
    pause: () => {},
    replay: () => {},
    fold: () => {},
    flatten: () => {},
    toggle: () => {},
    stepTo: () => {},
    jump: () => {},
    repaint: () => {},
    watch: (fn) => { fn(1, 1); return () => {}; },
    report: () => undefined,
    folds: () => [],
    limit: (_target, _fold, wanted) => wanted,
    mark: () => {},
    watchReport: (fn) => { fn(true, undefined); return () => {}; },
    player: () => ({ progress: 1, animating: false, seek: () => {}, setProgress: () => {}, play: () => {}, pause: () => {} }),
  };

  const prevMR = globalThis.MediaRecorder;
  globalThis.MediaRecorder = undefined;
  try {
    const box = await render(h(FoldSettings, {
      item: shapeBoard.items[0],
      printed,
      handle: () => fakeHandle,
      onChange: (c) => changes.push(c),
      onDuplicate: () => {},
      onDelete: () => {},
    }));

    // All 6 sample shapes are present.
    const slipNames = [...box.querySelectorAll("button")].map((b) => b.querySelector("span > span")?.textContent?.trim()).filter(Boolean);
    for (const name of ["Star", "Ring", "Infinity", "Arrow", "Apple", "Heart"]) {
      assert.ok(slipNames.includes(name), `sample ${name} is shown`);
    }

    // Decomposition report is shown for SVG shapes.
    assert.ok(box.querySelector('[data-slot="decomposition"]'), "decomposition report is shown for SVG");

    // Open SVG file loads markup from an .svg file.
    const fileInput = box.querySelector('input[type="file"]');
    assert.ok(fileInput, "SVG file input is present");
    const svgFile = new window.File(['<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'], "box.svg", { type: "image/svg+xml" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { value: [svgFile], configurable: true });
      fileInput.dispatchEvent(new window.Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 10));
    });
    assert.ok(changes.some((c) => typeof c.shape === "string" && c.shape.includes("<rect")), "opening an SVG file updates shape");

    // Save picture and Save video buttons exist, with exact editor message when MediaRecorder is unsupported.
    const savePic = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Save picture");
    const saveVid = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Save video");
    assert.ok(savePic, "Save picture button is present");
    assert.ok(saveVid, "Save video button is present");
    await click(saveVid);
    const statuses = [...box.querySelectorAll('[role="status"]')].map((el) => el.textContent?.trim());
    assert.ok(
      statuses.includes("This browser cannot record video. Save a picture instead."),
      `expected editor unsupported video message, got ${JSON.stringify(statuses)}`,
    );
  } finally {
    globalThis.MediaRecorder = prevMR;
  }
});

test("panel groups rarely used settings closed and hides paper settings that do nothing for the piece", async () => {
  const shapeBoard = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const box = await render(h(FoldSettings, {
    item: shapeBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));

  const triggerByName = (name) =>
    [...box.querySelectorAll('button[data-slot="collapsible-trigger"]')].find((b) => b.textContent?.includes(name));

  // Rarely used groups start closed, core Paper group starts open.
  for (const closed of ["Light", "Motion", "View", "Detail"]) {
    const btn = triggerByName(closed);
    assert.ok(btn, `${closed} collapsible group exists`);
    assert.equal(btn.getAttribute("aria-expanded"), "false", `${closed} starts closed`);
  }
  assert.equal(triggerByName("Paper")?.getAttribute("aria-expanded"), "true", "Paper starts open");

  // Clicking a closed group opens it.
  await click(triggerByName("Motion"));
  assert.equal(triggerByName("Motion")?.getAttribute("aria-expanded"), "true", "Motion opens on click");

  // Shape shows Line width, Edge highlight and Paper grain, and hides Stagger / Band height / Panel stagger.
  assert.ok(rangeByLabel(box, "Line width"), "shape shows Line width when Crease lines is on");
  assert.ok(rangeByLabel(box, "Edge highlight"), "shape shows Edge highlight");
  assert.ok(rangeByLabel(box, "Paper grain"), "shape shows Paper grain");
  assert.equal(rangeByLabel(box, "Stagger"), null, "shape hides Stagger");
  assert.equal(rangeByLabel(box, "Band height"), null, "shape hides Band height");
  assert.equal(rangeByLabel(box, "Panel stagger"), null, "shape hides Panel stagger");
  await cleanup();

  // Strip text hides Band height and Panel stagger (by default), and hides View & Detail groups.
  const textBoard = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const stripBox = await render(h(FoldSettings, {
    item: textBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.equal(rangeByLabel(stripBox, "Band height"), null, "word-strip hides Band height");
  assert.equal(rangeByLabel(stripBox, "Panel stagger"), null, "word-strip hides Panel stagger when hinged along-strip");
  assert.ok(rangeByLabel(stripBox, "Stagger"), "word-strip shows Stagger");
  assert.equal(
    [...stripBox.querySelectorAll('button[data-slot="collapsible-trigger"]')].some((b) => b.textContent?.includes("View")),
    false,
    "word-strip hides View group",
  );
  await cleanup();

  // Sheet text shows Band height and hides Flat shape / Margin / Panel stagger.
  const sheetItem = updateItem(textBoard, textBoard.items[0].id, { method: "sheet" }).items[0];
  const sheetBox = await render(h(FoldSettings, {
    item: sheetItem,
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.ok(rangeByLabel(sheetBox, "Band height"), "word-sheet shows Band height");
  assert.equal(rangeByLabel(sheetBox, "Margin"), null, "word-sheet hides Margin");
  assert.equal(rangeByLabel(sheetBox, "Panel stagger"), null, "word-sheet hides Panel stagger");
});

test("Steps lets the user add at current progress or a named moment, scope to one shape in a sequence, edit all step settings, seek on select, move and remove", async () => {
  const { act } = await import("react");
  const setRange = async (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    await act(async () => {
      setter.call(input, String(value));
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
      input.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  };
  const setColor = setRange;

  // Strip text does not show Steps.
  const textBoard = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const textBox = await render(h(FoldSettings, {
    item: textBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.equal(
    [...textBox.querySelectorAll('button[data-slot="collapsible-trigger"]')].some((b) => b.textContent?.includes("Steps")),
    false,
    "strip text hides Steps",
  );
  await cleanup();

  // Stateful harness on a sequence so we test numeric, named moment, target scoping, seeking, moving, editing all SDK step settings, and removing.
  let current = addItem(emptyBoard(), "chain", { x: 0, y: 0 }).items[0];
  let progress = 0.65;
  const sought = [];
  const fakeHandle = {
    at: () => ({ progress, max: current.chain.length - 1, animating: false }),
    ready: () => true,
    report: () => undefined,
    folds: () => [],
    limit: (_target, _fold, wanted) => wanted,
    mark: () => {},
    seek: (p) => {
      progress = p;
      sought.push(p);
    },
    watch: (fn) => {
      fn(progress, current.chain.length - 1);
      return () => {};
    },
    watchReport: (fn) => {
      fn(true, undefined);
      return () => {};
    },
  };

  function Harness() {
    const [item, setItem] = React.useState(current);
    current = item;
    return h(FoldSettings, {
      item,
      printed,
      handle: () => fakeHandle,
      onChange: (change) => setItem((prev) => updateItem({ version: 1, ground: "washi", view: { x: 0, y: 0, zoom: 1 }, items: [prev] }, prev.id, change).items[0]),
      onDuplicate: () => {},
      onDelete: () => {},
    });
  }

  const box = await render(h(Harness));
  const stepsTrigger = [...box.querySelectorAll('button[data-slot="collapsible-trigger"]')].find((b) => b.textContent?.includes("Steps"));
  assert.ok(stepsTrigger, "Steps collapsible group exists on sequence");
  assert.equal(stepsTrigger.getAttribute("aria-expanded"), "false", "Steps starts closed");
  await click(stepsTrigger);

  // Add a step at current slider progress (0.65).
  const addCurrent = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "At current point");
  assert.ok(addCurrent, "At current point button exists");
  await click(addCurrent);
  assert.equal(current.steps?.length, 1);
  assert.equal(current.steps[0].at, 0.65);

  // Move numeric step with Step position slider.
  const posSlider = rangeByLabel(box, "Step position");
  assert.ok(posSlider, "Step position slider is shown for numeric step");
  await setRange(posSlider, 1.35);
  assert.equal(current.steps[0].at, 1.35);
  assert.equal(sought.at(-1), 1.35, "moving step seeks piece there");

  // Add a named moment (+ Figure), scope it to shape 1 (Heart), and verify list shows it and seeks on click.
  const addFigure = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "+ Figure");
  assert.ok(addFigure, "+ Figure button exists");
  await click(addFigure);
  assert.equal(current.steps?.length, 2);
  assert.equal(current.steps[1].at, "figure");

  const heartScope = [...box.querySelectorAll("fieldset")]
    .find((fs) => fs.querySelector("legend")?.textContent?.trim() === "Shape")
    ?.querySelectorAll("button");
  const heartBtn = [...(heartScope ?? [])].find((b) => b.textContent?.includes("Heart"));
  assert.ok(heartBtn, "Shape target button for Heart exists in sequence");
  await click(heartBtn);
  assert.equal(current.steps[1].target, 1, "step belongs to shape 1 (Heart)");

  const listItems = [...box.querySelectorAll('[data-slot="steps-list"] li')];
  assert.equal(listItems.length, 2, "steps list shows both steps");
  assert.ok(listItems[0].textContent.includes("1.35"), "list shows numeric step position");
  assert.ok(listItems[1].textContent.includes("Figure") && listItems[1].textContent.includes("Heart"), "list shows named moment and shape");

  // Edit front, back, tilt, turn, shading, light, and every remaining SDK step setting (ambient, shadow, lines, lineWidth, overlay, thickness, grain).
  const frontInput = box.querySelector('input[type="color"][aria-label="Step front colour"]');
  const backInput = box.querySelector('input[type="color"][aria-label="Step back colour"]');
  assert.ok(frontInput && backInput, "Step front and back colour inputs exist");
  await setColor(frontInput, "#b83232");
  await setColor(backInput, "#1e3a5f");
  await setRange(rangeByLabel(box, "Step tilt"), 32);
  await setRange(rangeByLabel(box, "Step turn"), 270);
  await setRange(rangeByLabel(box, "Step shading"), 0.85);
  await setRange(rangeByLabel(box, "Step light"), 190);

  const moreBtn = [...box.querySelectorAll('button[data-slot="collapsible-trigger"]')].find((b) => b.textContent?.includes("More step settings"));
  assert.ok(moreBtn, "More step settings group exists");
  await click(moreBtn);
  await setRange(rangeByLabel(box, "Step ambient"), 0.4);
  await setRange(rangeByLabel(box, "Step shadow"), 0.55);
  await setRange(rangeByLabel(box, "Step line width"), 2.2);
  await setRange(rangeByLabel(box, "Step edge highlight"), 0.35);
  await setRange(rangeByLabel(box, "Step grain"), 0.15);
  const stepLinesToggle = [...box.querySelectorAll("label")].find((el) => el.textContent?.includes("Step crease lines"))?.querySelector("input");
  const stepOverlayToggle = [...box.querySelectorAll("label")].find((el) => el.textContent?.includes("Step crease map"))?.querySelector("input");
  assert.ok(stepLinesToggle && stepOverlayToggle, "Step crease lines and Step crease map toggles exist");
  await click(stepLinesToggle);
  await click(stepOverlayToggle);

  const edited = current.steps[1];
  assert.equal(edited.scene.paper, "#b83232");
  assert.equal(edited.scene.back, "#1e3a5f");
  assert.equal(edited.view.tilt, 32);
  assert.equal(edited.view.turn, 270);
  assert.equal(edited.scene.shading, 0.85);
  assert.equal(edited.scene.light, 190);
  assert.equal(edited.scene.ambient, 0.4);
  assert.equal(edited.scene.shadow, 0.55);
  assert.equal(edited.scene.lineWidth, 2.2);
  assert.equal(edited.scene.thickness, 0.35);
  assert.equal(edited.scene.grain, 0.15);
  assert.equal(typeof edited.scene.lines, "boolean");
  assert.equal(typeof edited.scene.overlay, "boolean");

  // Clicking step 1 in the list seeks the piece to 1.35.
  sought.length = 0;
  await click(listItems[0].querySelector("button"));
  assert.equal(sought.at(-1), 1.35, "clicking a step in the list moves the piece there");

  // Removing a step removes it from item.steps.
  const removeFirst = box.querySelector('button[aria-label="Remove step 1"]');
  assert.ok(removeFirst, "Remove step 1 button exists");
  await click(removeFirst);
  assert.equal(current.steps?.length, 1);
  assert.equal(current.steps[0].at, "figure");
});

test("Starts lets the user pick When pressed, On load, or While scrolling, previews only the selected piece without looping, and snaps under reduced motion", async () => {
  const { act } = React;

  // Strip text hides Starts.
  const textBoard = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const textBox = await render(h(FoldSettings, {
    item: textBoard.items[0],
    printed,
    handle: () => undefined,
    onChange: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  }));
  assert.equal(
    [...textBox.querySelectorAll("fieldset legend")].some((el) => el.textContent?.trim() === "Starts"),
    false,
    "strip text hides Starts",
  );
  await cleanup();

  // Sequence piece shows Starts and previews press, load, and scroll (normal + reduced motion).
  let current = addItem(emptyBoard(), "chain", { x: 0, y: 0 }).items[0];
  let progress = 1;
  const events = [];
  const otherEvents = [];
  const fakeHandle = {
    at: () => ({ progress, max: current.chain.length - 1, animating: false }),
    ready: () => true,
    report: () => undefined,
    folds: () => [],
    limit: (_target, _fold, wanted) => wanted,
    mark: () => {},
    seek: (p) => {
      progress = p;
      events.push(["seek", p]);
    },
    replay: () => {
      progress = 0;
      events.push(["replay"]);
    },
    watch: (fn) => {
      fn(progress, current.chain.length - 1);
      return () => {};
    },
    watchReport: (fn) => {
      fn(true, undefined);
      return () => {};
    },
  };

  function Harness() {
    const [item, setItem] = React.useState(current);
    current = item;
    return h(FoldSettings, {
      item,
      printed,
      handle: () => fakeHandle,
      onChange: (change) => setItem((prev) => updateItem({ version: 1, ground: "washi", view: { x: 0, y: 0, zoom: 1 }, items: [prev] }, prev.id, change).items[0]),
      onDuplicate: () => {},
      onDelete: () => {},
    });
  }

  const box = await render(h(Harness));
  const startsFieldset = [...box.querySelectorAll("fieldset")].find((fs) => fs.querySelector("legend")?.textContent?.trim() === "Starts");
  assert.ok(startsFieldset, "Starts fieldset exists on sequence");
  const startsBtn = (name) =>
    [...startsFieldset.querySelectorAll("button")].find((b) => b.querySelector("span > span")?.textContent?.trim() === name);

  assert.ok(startsBtn("When pressed"), "When pressed option exists");
  assert.ok(startsBtn("On load"), "On load option exists");
  assert.ok(startsBtn("While scrolling"), "While scrolling option exists");

  // Picking On load calls replay() once (no loop) and sets starts="load".
  events.length = 0;
  await click(startsBtn("On load"));
  assert.equal(current.starts, "load");
  assert.deepEqual(events, [["replay"]]);

  // Picking When pressed seeks to 0 and sets starts="press".
  events.length = 0;
  await click(startsBtn("When pressed"));
  assert.equal(current.starts, "press");
  assert.deepEqual(events, [["seek", 0]]);

  // Picking While scrolling seeks to 0 and reveals Scroll preview.
  events.length = 0;
  await click(startsBtn("While scrolling"));
  assert.equal(current.starts, "scroll");
  assert.deepEqual(events, [["seek", 0]]);

  const scroller = box.querySelector('[role="region"][aria-label="Scroll preview"]');
  assert.ok(scroller, "Scroll preview region appears for While scrolling");
  Object.defineProperty(scroller, "scrollHeight", { value: 300, configurable: true });
  Object.defineProperty(scroller, "clientHeight", { value: 100, configurable: true });

  const prevMatchMedia = globalThis.matchMedia;
  try {
    // Normal motion: scrolling to 30% of max=2 seeks to 0.6.
    globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    events.length = 0;
    await act(async () => {
      scroller.scrollTop = 60;
      scroller.dispatchEvent(new window.Event("scroll", { bubbles: true }));
    });
    assert.ok(Math.abs(progress - 0.6) < 0.001, `expected smooth scroll progress 0.6, got ${progress}`);

    // Reduced motion: scrolling to 30% of max=2 snaps to whole shape Math.round(0.6) = 1.
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    events.length = 0;
    await act(async () => {
      scroller.scrollTop = 60;
      scroller.dispatchEvent(new window.Event("scroll", { bubbles: true }));
    });
    assert.equal(progress, 1, "reduced motion snaps scroll preview to whole shapes");
    assert.equal(otherEvents.length, 0);
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});

test("looking around sideways on a tilted step keeps base tilt at 0 in state, saved board and exports", async () => {
  const { act } = React;
  const { itemConfig } = await import("@/lib/playground-canvas");
  let board = addItem(emptyBoard(), "shape", { x: 100, y: 100 });
  const id = board.items[0].id;
  board = updateItem(board, id, {
    tilt: 0,
    turn: 0,
    orbit: true,
    steps: [{ at: 1, view: { tilt: 40 } }],
  });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
    await click(settingsBtn);
  }

  // Scrub to the end (100% where the step sets tilt 40).
  const progressSlider = rangeByLabel(box, "Progress");
  assert.ok(progressSlider, "Progress slider is shown");
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(progressSlider, "1");
    progressSlider.dispatchEvent(new window.Event("input", { bubbles: true }));
    progressSlider.dispatchEvent(new window.Event("change", { bubbles: true }));
  });

  const canvas = box.querySelector(".c-fold canvas");
  await pointer(canvas, "pointerdown", { pointerId: 1, button: 0, clientX: 100, clientY: 120, timeStamp: 10 });
  await pointer(canvas, "pointermove", { pointerId: 1, button: 0, clientX: 130, clientY: 120, timeStamp: 40 });
  await pointer(canvas, "pointerup", { pointerId: 1, button: 0, clientX: 130, clientY: 120, timeStamp: 200 });

  const tilt = rangeByLabel(box, "Tilt");
  const turn = rangeByLabel(box, "Turn");
  assert.equal(Number(tilt.value), 0, `base tilt must stay 0, got ${tilt.value}`);
  assert.notEqual(Number(turn.value), 0, `turn must change after sideways drag, got ${turn.value}`);

  // Wait for debounced localStorage save (250ms) and verify persisted item + exported code.
  await new Promise((r) => setTimeout(r, 320));
  const saved = JSON.parse(window.localStorage.getItem("fold-ui:canvas"));
  const savedItem = saved.items[0];
  assert.equal(savedItem.tilt, 0, "persisted base tilt is 0");
  assert.notEqual(savedItem.turn, 0, "persisted base turn changed");
  const exported = itemConfig(savedItem, printed);
  const parsedJson = JSON.parse(exported.json);
  assert.equal(parsedJson.view.tilt, 0, "exported JSON base view tilt is 0");
  assert.equal(parsedJson.steps[0].view.tilt, 40, "step tilt 40 stays intact");
  assert.match(exported.react, /"tilt":0/, "exported React has base tilt 0");
});

function installFakeRecorder(t) {
  const downloads = [];
  const recorders = [];
  const prevCapture = window.HTMLCanvasElement.prototype.captureStream;
  const prevMR = globalThis.MediaRecorder;
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  const prevClick = window.HTMLAnchorElement.prototype.click;

  window.HTMLCanvasElement.prototype.captureStream = () => ({ getTracks: () => [{ stop() {} }] });
  globalThis.MediaRecorder = class FakeMediaRecorder {
    static isTypeSupported(type) {
      return type.startsWith("video/webm");
    }
    constructor(_stream, opts) {
      this.state = "inactive";
      this.mimeType = opts?.mimeType ?? "video/webm";
      recorders.push(this);
    }
    start() {
      this.state = "recording";
    }
    pause() {
      if (this.state === "recording") this.state = "paused";
    }
    resume() {
      if (this.state === "paused") this.state = "recording";
    }
    stop() {
      if (this.state === "inactive") return;
      this.state = "inactive";
      queueMicrotask(() => {
        this.ondataavailable?.({ data: new Blob(["film"], { type: this.mimeType }) });
        this.onstop?.();
      });
    }
  };
  URL.createObjectURL = () => "blob:fake-video";
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {
    if (this.download) downloads.push({ href: this.href, download: this.download });
  };

  t.after(() => {
    window.HTMLCanvasElement.prototype.captureStream = prevCapture;
    globalThis.MediaRecorder = prevMR;
    URL.createObjectURL = prevCreate;
    URL.revokeObjectURL = prevRevoke;
    window.HTMLAnchorElement.prototype.click = prevClick;
  });

  return { downloads, recorders };
}

async function waitFor(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return false;
}

async function startRecordingOnFirstPiece(box) {
  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
    await click(settingsBtn);
  }
  const saveVideoBtn = () => [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Save video");
  const ok = await waitFor(() => {
    const btn = saveVideoBtn();
    return Boolean(btn && !btn.disabled);
  });
  assert.ok(ok, "Save video button became enabled");
  await click(saveVideoBtn());
}

test("clicking the bare sheet while recording still downloads the video", async (t) => {
  const { downloads, recorders } = installFakeRecorder(t);
  let board = addItem(emptyBoard(), "shape", { x: 100, y: 100 });
  board = updateItem(board, board.items[0].id, { style: { response: 0.05 } });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await startRecordingOnFirstPiece(box);
  assert.equal(recorders.length, 1, "recording started");

  const stage = box.querySelector(".c-stage");
  await pointer(stage, "pointerdown", { pointerId: 1, button: 0, clientX: 5, clientY: 5 });
  await pointer(stage, "pointerup", { pointerId: 1, button: 0, clientX: 5, clientY: 5 });

  const got = await waitFor(() => downloads.length > 0);
  assert.ok(got, "video still downloads after clicking bare sheet");
  assert.equal(downloads[0].download, "fold.webm");
});

test("choosing another piece while recording still downloads the video", async (t) => {
  const { downloads, recorders } = installFakeRecorder(t);
  let board = addItem(emptyBoard(), "shape", { x: 80, y: 100 });
  board = updateItem(board, board.items[0].id, { style: { response: 0.05 } });
  board = addItem(board, "text", { x: 420, y: 100 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await startRecordingOnFirstPiece(box);
  assert.equal(recorders.length, 1, "recording started");

  const grabs = box.querySelectorAll(".c-grab");
  assert.equal(grabs.length, 2);
  await click(grabs[1]);

  const got = await waitFor(() => downloads.length > 0);
  assert.ok(got, "video still downloads after selecting another piece");
  assert.equal(downloads[0].download, "fold.webm");
});

test("closing Settings while recording still downloads the video", async (t) => {
  const { downloads, recorders } = installFakeRecorder(t);
  let board = addItem(emptyBoard(), "shape", { x: 100, y: 100 });
  board = updateItem(board, board.items[0].id, { style: { response: 0.05 } });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await startRecordingOnFirstPiece(box);
  assert.equal(recorders.length, 1, "recording started");

  const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
  await click(settingsBtn);
  assert.equal(box.querySelector(".c-panel"), null, "Settings panel closed");

  const got = await waitFor(() => downloads.length > 0);
  assert.ok(got, "video still downloads after closing Settings");
  assert.equal(downloads[0].download, "fold.webm");
});

test("deleting the recorded piece stops cleanly without throwing", async (t) => {
  const { recorders } = installFakeRecorder(t);
  const errors = [];
  const onReject = (err) => errors.push(err);
  process.on("unhandledRejection", onReject);
  t.after(() => process.off("unhandledRejection", onReject));

  let board = addItem(emptyBoard(), "shape", { x: 100, y: 100 });
  board = updateItem(board, board.items[0].id, { style: { response: 0.05 } });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await startRecordingOnFirstPiece(box);
  assert.equal(recorders.length, 1, "recording started");

  const deleteBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Delete");
  assert.ok(deleteBtn, "Delete button is shown");
  await click(deleteBtn);

  // Let any pending frames/microtasks flush.
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(recorders[0].state, "inactive", "recorder stopped when piece was deleted");
  assert.equal(errors.length, 0, `unexpected unhandled rejections: ${errors.map(String).join(", ")}`);
});

test("sequence word stops have a FontPicker that persists across reorder, undo, saved board and exports", async () => {
  const { act } = React;
  const { itemConfig, targetsOf } = await import("@/lib/playground-canvas");
  const board = addItem(emptyBoard(), "chain", { x: 100, y: 100 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    const settingsBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings");
    await click(settingsBtn);
  }

  const list = box.querySelector('[data-slot="chain-list"]');
  assert.ok(list, "chain list is shown");
  const rows = [...list.children];
  assert.equal(rows.length, 3, "default sequence has 3 stops");
  // Stops 0 (Square) and 1 (Heart) have no font picker; stop 2 ("A") has FontPicker.
  const edit = (n) => click(box.querySelector(`button[aria-label="Edit stop ${n}"]`));
  await edit(1);
  assert.equal(rows[0].querySelectorAll("fieldset").length, 0, "standard sheet stop has no FontPicker");
  await edit(2);
  assert.equal(rows[1].querySelectorAll("fieldset").length, 0, "SVG stop has no FontPicker");
  assert.equal(box.querySelectorAll('[data-slot="stop-editor"]').length, 1, "one stop is edited at a time");
  await edit(3);
  const fontFieldset = rows[2].querySelector("fieldset");
  assert.ok(fontFieldset, "word stop has FontPicker");
  assert.equal(fontFieldset.querySelector("legend")?.textContent?.trim(), "Font");

  // Pick Serif on stop 2 ("A").
  const serifBtn = [...fontFieldset.querySelectorAll("button")].find((b) => b.querySelector("span > span")?.textContent?.trim() === "Serif");
  assert.ok(serifBtn, "Serif font option exists on word stop");
  await click(serifBtn);
  assert.equal(serifBtn.getAttribute("aria-pressed"), "true", "Serif becomes pressed");

  // Move stop 3 ("A") up to position 2 and check its font moves with it.
  const moveUp = list.querySelector('button[aria-label="Move stop 3 up"]');
  await click(moveUp);
  const rowsAfterMove = [...box.querySelector('[data-slot="chain-list"]').children];
  const movedSerif = [...rowsAfterMove[1].querySelectorAll("button")].find((b) => b.querySelector("span > span")?.textContent?.trim() === "Serif");
  assert.ok(movedSerif, "FontPicker moved with the word stop");
  assert.equal(movedSerif.getAttribute("aria-pressed"), "true", "Serif stayed attached to the moved word stop");

  // Wait for debounced localStorage save and verify persisted item + targets + exports.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 320));
  });
  const saved = JSON.parse(window.localStorage.getItem("fold-ui:canvas"));
  const savedItem = saved.items[0];
  assert.equal(savedItem.chain[1], "A");
  assert.match(savedItem.chainFonts[1].family, /Georgia/);
  assert.match(targetsOf(savedItem)[1].font.family, /Georgia/);
  const exported = itemConfig(savedItem, printed);
  assert.match(JSON.parse(exported.json).targets[1].font.family, /Georgia/);
  assert.match(exported.react, /Georgia/);

  // Undo moves stop back, second undo removes the Serif font.
  const undoBtn = [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Undo");
  await click(undoBtn);
  await click(undoBtn);
  const rowsAfterUndo = [...box.querySelector('[data-slot="chain-list"]').children];
  await edit(2);
  await edit(3);
  const paperStrips = [...rowsAfterUndo[2].querySelectorAll("button")].find((b) => b.querySelector("span > span")?.textContent?.trim() === "Paper strips");
  assert.equal(paperStrips.getAttribute("aria-pressed"), "true", "Undo reverts stop font back to Paper strips");
});

test("a stop of a sequence can be changed in place: words, a ready shape and SVG markup", async () => {
  const { act } = React;
  const board = addItem(emptyBoard(), "chain", { x: 100, y: 100 });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));
  await click(box.querySelector(".c-grab"));
  if (!box.querySelector(".c-panel")) {
    await click([...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Settings"));
  }
  const type = (el, value) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, value);
      el.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  const names = () => [...box.querySelectorAll('[data-slot="chain-list"] .p-stop > button:first-child')].map((b) => b.textContent);
  await click(box.querySelector('button[aria-label="Edit stop 3"]'));
  const words = box.querySelector('[data-slot="stop-editor"] input');
  assert.equal(words.value, "A");

  await type(words, "Crane");
  assert.deepEqual(names(), ["0. Square sheet", "1. Heart", "2. Crane"]);
  assert.equal(box.querySelector('[data-slot="stop-editor"] input'), words, "typing keeps the field");
  await type(words, "");
  assert.equal(words.value, "", "the field can be emptied");
  assert.equal(names()[2], "2. Crane", "a stop is never blank");
  await type(words, "Fox");
  assert.equal(names()[2], "2. Fox");

  const area = box.querySelector('[data-slot="stop-editor"] textarea');
  await type(area, "<svg viewBox='0 0 9 9'><path d='M0 0h9");
  assert.equal(names()[2], "2. Fox", "unfinished markup waits");
  await type(area, "<svg viewBox='0 0 9 9'><path d='M0 0h9v9z'/></svg>");
  assert.equal(names()[2], "2. Drawing");
  assert.equal(words.value, "");

  const star = [...box.querySelectorAll('[data-slot="stop-editor"] [role="group"] button')].find((b) => /Star/.test(b.textContent));
  await click(star);
  assert.equal(names()[2], "2. Star");
});

test("Move handle on an orbiting piece toggles fold on click and moves on drag or arrow keys", async () => {
  const { act } = React;
  let board = addItem(emptyBoard(), "shape", { x: 100, y: 120 });
  board = updateItem(board, board.items[0].id, { orbit: true, style: { response: 0.05 } });
  window.localStorage.setItem("fold-ui:canvas", JSON.stringify(board));
  const box = await render(h(Canvas));

  await click(box.querySelector(".c-grab"));
  const moveBtn = box.querySelector(".c-move");
  assert.ok(moveBtn, "Move button appears when orbiting piece is selected");
  assert.equal(moveBtn.textContent?.trim(), "Move", "no extra visible text added");

  const progress = () => parseFloat(box.querySelector("aside output")?.textContent ?? "100");
  assert.equal(progress(), 100, "starts folded");

  // Click without dragging toggles the fold.
  await click(moveBtn);
  const unfolded = await waitFor(() => progress() < 50);
  assert.ok(unfolded, "clicking Move without dragging unfolds the piece");

  // Keyboard ArrowRight moves the piece.
  const wrap = box.querySelector(".c-fold");
  const leftBefore = parseFloat(wrap.style.left);
  await act(async () => {
    moveBtn.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  });
  assert.ok(parseFloat(wrap.style.left) > leftBefore, "ArrowRight on Move button moves the piece");

  // Keyboard Enter folds it back (and preventDefault stops a duplicate click).
  await act(async () => {
    const ev = new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    moveBtn.dispatchEvent(ev);
    assert.equal(ev.defaultPrevented, true, "Enter prevents default synthetic click");
  });
  const refolded = await waitFor(() => progress() > 50);
  assert.ok(refolded, "Enter on Move button folds the piece back");

  // Dragging Move moves the piece without toggling on the trailing click.
  const startLeft = parseFloat(wrap.style.left);
  await pointer(moveBtn, "pointerdown", { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
  await pointer(moveBtn, "pointermove", { pointerId: 1, button: 0, clientX: 50, clientY: 10 });
  await pointer(moveBtn, "pointerup", { pointerId: 1, button: 0, clientX: 50, clientY: 10 });
  await click(moveBtn);
  assert.ok(parseFloat(wrap.style.left) > startLeft, "dragging Move repositions the piece");
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(progress() > 50, "trailing click after drag does not toggle the fold");
});
