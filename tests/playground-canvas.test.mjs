import { test } from "node:test";
import assert from "node:assert/strict";
import { runOracle } from "./helpers/final-pose-oracle.mjs";
import ts from "typescript";
import {
  SAMPLES, addItem, applyPreset, availableMoments, canvasFoldOptions, duplicateItem, effectiveStarts, effectiveStyleParams, emptyBoard, fitView, fontChange, isSimplified, itemConfig, commit, parseBoard, removeItem, reveal, stepProgress, undo, sceneOf, sceneSnippet, simplifiedChange, targetsOf, updateItem, zoomAt,
} from "../lib/playground-canvas.ts";
import { PRESETS } from "../app/playground/presets.ts";

const theme = { id: "221", name: "Test" };
const two = () => addItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "shape", { x: 400, y: 100 });

test("adding places a new fold at the given point, with its own id", () => {
  const board = two();
  assert.deepEqual(board.items.map((i) => i.kind), ["text", "shape"]);
  assert.notEqual(board.items[0].id, board.items[1].id);
  const [text] = board.items;
  assert.equal(text.x + text.w / 2, 0);
  assert.equal(text.y + text.h / 2, 0);
});

test("duplicate offsets a copy that changes on its own; remove drops only that one", () => {
  let board = two();
  const [first] = board.items;
  board = duplicateItem(board, first.id);
  const copy = board.items.at(-1);
  assert.equal(copy.x, first.x + 24);
  assert.notEqual(copy.id, first.id);
  board = updateItem(board, copy.id, { text: "Other" });
  assert.equal(board.items[0].text, first.text);
  assert.deepEqual(removeItem(board, first.id).items.map((i) => i.id), [board.items[1].id, copy.id]);
});

test("sizes and positions stay usable", () => {
  const board = updateItem(two(), two().items[0].id, { w: 3, h: 99999, x: Number.NaN });
  const [item] = board.items;
  assert.equal(item.w, 80);
  assert.equal(item.h, 1600);
  assert.ok(Number.isFinite(item.x));
});

test("zooming keeps the point under the pointer where it is, within limits", () => {
  const view = zoomAt({ x: 10, y: 20, zoom: 1 }, { x: 110, y: 220 }, 2);
  assert.deepEqual(view, { x: -90, y: -180, zoom: 2 });
  assert.equal(zoomAt(view, { x: 0, y: 0 }, 100).zoom, 4);
  assert.equal(zoomAt(view, { x: 0, y: 0 }, 0.001).zoom, 0.25);
});

test("show all centres every fold in the window", () => {
  const board = two();
  const view = fitView(board, { width: 1000, height: 600 });
  const left = Math.min(...board.items.map((i) => i.x)) * view.zoom + view.x;
  const right = Math.max(...board.items.map((i) => i.x + i.w)) * view.zoom + view.x;
  assert.ok(Math.abs(left + right - 1000) < 1);
  assert.ok(view.zoom <= 1);
});

test("a saved board comes back, and damaged parts of it are dropped", () => {
  const board = updateItem(two(), two().items[0].id, { style: { shading: 0.5 }, colours: { face: "#112233", back: "#445566" } });
  assert.deepEqual(parseBoard(JSON.stringify(board)), board);
  for (const bad of [null, "", "{", "[]", '{"version":9,"items":[]}']) assert.equal(parseBoard(bad), null);
  const damaged = JSON.parse(JSON.stringify(board));
  damaged.items[0].style = { shading: 12, angle: "wide", lines: true, nonsense: 1 };
  damaged.items[0].colours = { face: "red", back: "#445566" };
  damaged.items.push({ kind: "bomb" }, null);
  const read = parseBoard(JSON.stringify(damaged));
  assert.equal(read.items.length, 2);
  assert.deepEqual(read.items[0].style, { lines: true });
  assert.equal(read.items[0].colours, undefined);
});

test("copying one fold names its component and carries its settings", () => {
  const board = two();
  const [text, shape] = board.items;
  assert.match(itemConfig(text, theme).react, /<OrigamiText text=\{"Fold"\}/);
  assert.match(itemConfig(shape, theme).react, /<OrigamiSvg/);
  assert.equal(JSON.parse(itemConfig(shape, theme).json).theme, "221");
});

test("copying the whole scene gives a component that places every fold", () => {
  const code = sceneSnippet(two(), { ...theme, face: "#000000", back: "#ffffff" });
  assert.match(code, /import \{ OrigamiText \}/);
  assert.match(code, /import \{ OrigamiSvg \}/);
  assert.doesNotMatch(code, /OrigamiChain/);
  assert.equal(code.match(/position: "absolute"/g).length, 2);
});

test("a fold added where others lie goes to clear paper nearby", () => {
  let board = emptyBoard();
  for (let n = 0; n < 6; n++) board = addItem(board, "shape", { x: 0, y: 0 });
  for (const a of board.items)
    for (const b of board.items)
      if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  assert.ok(board.items.every((i) => Math.hypot(i.x + i.w / 2, i.y + i.h / 2) < 800));
});

test("a new fold takes a free spot inside the room, and with none it still covers no other", () => {
  const room = { left: -400, top: -300, right: 400, bottom: 300 };
  const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  const first = addItem(emptyBoard(), "text", { x: 300, y: 250 }, room);
  const [only] = first.items;
  assert.ok(only.x >= room.left && only.x + only.w <= room.right);
  assert.ok(only.y >= room.top && only.y + only.h <= room.bottom);
  let board = first;
  for (let i = 0; i < 8; i++) board = addItem(board, "shape", { x: 0, y: 0 }, room);
  for (const [i, a] of board.items.entries())
    for (const b of board.items.slice(i + 1)) assert.ok(apart(a, b), `${a.id} covers ${b.id}`);
});

test("words fold from strips, a sheet, one uncut piece, or letter by letter", () => {
  const board = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const { id } = board.items[0];
  const as = (change) => updateItem(board, id, { text: "Hi", ...change }).items[0];
  assert.equal(sceneOf(as({})).mode, "strip");
  assert.equal(sceneOf(as({ method: "sheet" })).mode, "sheet");
  const [start, words] = targetsOf(as({ method: "morph", startShape: "circle" }));
  assert.equal(start.shape ?? start.id, "circle");
  assert.ok(!words.perLetter, "the whole word comes from one sheet");
  assert.equal(targetsOf(as({ method: "morph", perLetter: true }))[1].perLetter, true);
  const code = (change) =>
    sceneSnippet({ ...board, items: [as({ method: "morph", ...change })] }, { ...theme, face: "#000000", back: "#ffffff" });
  assert.match(code({ perLetter: true }), /<OrigamiChain targets=.*"perLetter":true.*label=\{"Hi"\}/);
  assert.match(code({}), /<OrigamiChain targets=.*label=\{"Hi"\}/);
  assert.doesNotMatch(code({}), /"mode"|perLetter/);
});

const WAYS = [
  { method: "strip" },
  { method: "sheet" },
  { method: "morph", morphMode: "fold" },
  { method: "morph", morphMode: "cut" },
];
const asWay = (item) => (item.method === "morph" ? { method: item.method, morphMode: item.morphMode } : { method: item.method });

test("words in any typeface, and shapes, can be made every way, and keep it when saved", () => {
  for (const kind of ["text", "shape"]) {
    const board = addItem(emptyBoard(), kind, { x: 0, y: 0 });
    const { id } = board.items[0];
    for (const font of kind === "text" ? [undefined, { family: "Georgia" }] : [undefined]) {
      for (const way of WAYS) {
        const next = updateItem(board, id, { ...(font && { font }), ...way });
        assert.deepEqual(asWay(next.items[0]), way);
        assert.deepEqual(parseBoard(JSON.stringify(next)).items, next.items);
        if (way.method !== "morph") assert.equal(sceneOf(next.items[0]).mode, way.method);
      }
    }
  }
});

test("a sequence is always uncut or cut paper", () => {
  const board = addItem(emptyBoard(), "chain", { x: 0, y: 0 });
  assert.equal(updateItem(board, board.items[0].id, { method: "strip" }).items[0].method, "morph");
});

test("a drawing hands its own artwork to the strip engine", () => {
  const board = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const item = updateItem(board, board.items[0].id, { method: "strip" }).items[0];
  const scene = sceneOf(item);
  assert.equal(scene.text, "Folded drawing");
  assert.match(scene.drawing.svg, /<svg/);
  assert.equal(scene.font, undefined);
});

test("a board saved before version 2 opens looking the way it did", () => {
  const v1 = (kind, change) => {
    const board = JSON.parse(JSON.stringify(addItem(emptyBoard(), kind, { x: 0, y: 0 })));
    Object.assign(board, { version: 1 });
    for (const [k, v] of Object.entries(change)) if (v === undefined) delete board.items[0][k]; else board.items[0][k] = v;
    const opened = parseBoard(JSON.stringify(board));
    assert.equal(opened.version, 2);
    return opened.items[0];
  };
  const font = { family: "Georgia" };
  const typed = v1("text", { font, method: undefined });
  assert.deepEqual([typed.method, typed.morphMode, typed.perLetter], ["morph", "fold", true]);
  assert.equal(v1("text", { method: "strip" }).method, "strip");
  assert.equal(v1("text", { method: "morph" }).perLetter, true);
  assert.equal(v1("shape", { method: undefined }).method, "morph");
  assert.equal(v1("shape", { method: "strip" }).method, "morph");
  assert.equal(v1("chain", {}).perLetter, true);
});

/** The props every fold gets when the copied component runs. */
function rendered(code) {
  const { outputText, diagnostics } = ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  assert.deepEqual(diagnostics.map((d) => d.messageText), []);
  const seen = [];
  const React = { createElement: (type, props) => void (type !== "div" && seen.push({ type, ...props })) };
  const parts = {
    OrigamiText: "OrigamiText",
    OrigamiSvg: "OrigamiSvg",
    OrigamiChain: "OrigamiChain",
    useFold: (options) => {
      seen.push({ type: "useFold", ...options });
      return { canvas: { current: null }, fold: { current: null }, step: 0 };
    },
  };
  const exports = {};
  new Function("React", "require", "exports", outputText)(React, () => parts, exports);
  (exports.Scene ?? exports.Folded)();
  for (const entry of [...seen]) {
    if (typeof entry.type === "function") entry.type(entry);
  }
  return seen;
}

const copied = (kind, change) => {
  const board = addItem(emptyBoard(), kind, { x: 0, y: 0 });
  const colours = { ...theme, face: "#000000", back: "#ffffff" };
  return rendered(sceneSnippet(updateItem(board, board.items[0].id, change), colours))[0];
};

test("a copied scene compiles and keeps quotes, backslashes and braces in the words", () => {
  const text = 'say "hi" \\ {you}';
  assert.equal(copied("text", { text }).text, text);
  assert.equal(copied("text", { text, method: "morph" }).label, text);
  const [item] = addItem(emptyBoard(), "text", { x: 0, y: 0 }).items;
  assert.equal(rendered(itemConfig({ ...item, text }, theme).react)[0].text, text);
});

test("a copied scene keeps the tolerance and the most panels, and leaves out the defaults", () => {
  assert.deepEqual(copied("shape", { tolerance: 0.01, maxPanels: 40 }).fidelity, { tolerance: 0.01, maxPanels: 40 });
  assert.deepEqual(copied("chain", { maxPanels: 40 }).fidelity, { maxPanels: 40 });
  assert.equal(copied("shape", {}).fidelity, undefined);
});

test("a copied scene keeps the start sheet for words, emoji, drawings and chains", () => {
  const startShape = "circle";
  assert.equal(copied("text", { text: "Hi", method: "morph", startShape }).startShape, startShape);
  assert.equal(copied("shape", { shape: "🌸", startShape }).startShape, startShape);
  assert.equal(copied("shape", { startShape }).startShape, startShape);
  assert.equal(copied("chain", { startShape }).startShape, startShape);
});

test("a new shape fold is a five-pointed star that folds uncut into its outline", () => {
  const [item] = addItem(emptyBoard(), "shape", { x: 0, y: 0 }).items;
  const points = [.../ d="M([^"Z]+)Z"/.exec(item.shape)[1].matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [+x, +y]);
  assert.equal(points.length, 10);
  const middle = [0, 1].map((axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length);
  const reach = points.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1]));
  reach.forEach((r, i) => assert.ok(Math.abs(r - reach[i % 2]) < 0.2, `point ${i} is ${r} out`));
  assert.ok(reach[0] > 2 * reach[1], "tips stand well out from the inner corners");

  const folded = runOracle(item.shape, "Star");
  assert.equal(folded.cut, false);
  assert.ok(folded.iou >= 0.97, `IoU ${folded.iou}`);
});

test("a board saved with the old first sample loads with it unchanged", () => {
  const old = `<svg viewBox="0 0 20 20"><path d="M2 2h16v9l-7 7H2z"/></svg>`;
  const board = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const saved = JSON.stringify(updateItem(board, board.items[0].id, { shape: old }));
  assert.equal(parseBoard(saved).items[0].shape, old);
});

test("revealing a fold pans only as far as it takes, and shrinks only when it cannot fit", () => {
  const room = { left: 0, top: 100, right: 400, bottom: 400 };
  const item = { x: 0, y: 0, w: 200, h: 200 };
  const seen = { x: 50, y: 150, zoom: 1 };
  assert.deepEqual(reveal(seen, item, room), seen);
  assert.deepEqual(reveal({ x: 300, y: 500, zoom: 1 }, item, room), { x: 200, y: 200, zoom: 1 });
  assert.deepEqual(reveal({ x: -90, y: 0, zoom: 0.5 }, item, room), { x: 0, y: 100, zoom: 0.5 });
  const big = reveal({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, w: 800, h: 400 }, room);
  assert.equal(big.zoom, 0.5);
  assert.deepEqual([big.x, big.y], [0, 100]);
});

const history = () => ({ now: two(), past: [] });

test("undo brings back a deleted fold, or everything removed, as it was", () => {
  const start = history();
  const id = start.now.items[1].id;
  const gone = commit(start, removeItem(start.now, id));
  assert.deepEqual(undo(gone).now.items, start.now.items);
  const bare = commit(gone, { ...gone.now, items: [] });
  assert.deepEqual(undo(bare).now.items, gone.now.items);
  assert.deepEqual(undo(undo(bare)).now.items, start.now.items);
});

test("one drag or slider movement is one step, however many changes it makes", () => {
  const start = history();
  const id = start.now.items[0].id;
  let h = start;
  for (const x of [10, 20, 30]) h = commit(h, updateItem(h.now, id, { x }), "drag 1");
  assert.equal(h.past.length, 1);
  h = commit(h, updateItem(h.now, id, { x: 40 }), "drag 2");
  assert.equal(undo(h).now.items[0].x, 30);
  assert.equal(undo(undo(h)).now.items[0].x, start.now.items[0].x);
  assert.equal(commit(undo(h), updateItem(undo(h).now, id, { x: 5 }), "drag 1").past.length, 2, "a step taken back is over");
});

test("panning and zooming are not steps, and undo leaves the view where it is", () => {
  const start = history();
  const panned = commit(start, { ...start.now, view: { x: 9, y: 9, zoom: 2 } });
  assert.equal(panned.past.length, 0);
  assert.equal(commit(start, updateItem(start.now, start.now.items[0].id, {})).past.length, 0);
  const changed = commit(panned, { ...panned.now, ground: "stage" });
  assert.deepEqual(undo(changed).now, panned.now);
  assert.equal(undo(start), start);
});

test("tilt stays within the engine range 0..75 on updates and old saved boards", () => {
  const board = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const { id } = board.items[0];
  assert.equal(updateItem(board, id, { tilt: -35 }).items[0].tilt, 0);
  assert.equal(updateItem(board, id, { tilt: 120 }).items[0].tilt, 75);
  assert.equal(updateItem(board, id, { tilt: 45 }).items[0].tilt, 45);

  const raw = JSON.parse(JSON.stringify(board));
  raw.items[0].tilt = -45;
  assert.equal(parseBoard(JSON.stringify(raw)).items[0].tilt, 0);
  raw.items[0].tilt = 99;
  assert.equal(parseBoard(JSON.stringify(raw)).items[0].tilt, 75);
});

test("drag to look around starts off and travels through saved boards, undo and every export", () => {
  const board = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const { id } = board.items[0];
  assert.equal(Boolean(board.items[0].orbit), false);

  const turned = updateItem(board, id, { tilt: 30, turn: -45, orbit: true });
  const [shape] = turned.items;
  assert.equal(shape.orbit, true);
  assert.deepEqual(parseBoard(JSON.stringify(turned)), turned);

  const afterUndo = undo(commit({ now: board, past: [] }, turned));
  assert.equal(Boolean(afterUndo.now.items[0].orbit), false);

  const colours = { ...theme, face: "#000000", back: "#ffffff" };
  const one = itemConfig(shape, colours);
  assert.equal(JSON.parse(one.json).orbit, true);
  assert.deepEqual(JSON.parse(one.json).view, { tilt: 30, turn: -45 });
  assert.equal(rendered(one.react)[0].orbit, true);
  assert.deepEqual(rendered(one.react)[0].view, { tilt: 30, turn: -45 });

  const all = rendered(sceneSnippet(turned, colours))[0];
  assert.equal(all.orbit, true);
  assert.deepEqual(all.view, { tilt: 30, turn: -45 });

  const wordsBoard = updateItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "fold-1", { tilt: 30, turn: 20, orbit: true });
  const wordsOne = itemConfig(wordsBoard.items[0], colours);
  assert.equal(JSON.parse(wordsOne.json).view, undefined);
  assert.equal(JSON.parse(wordsOne.json).orbit, undefined);
});

test("presets apply to the selected piece, clear prior preset overrides, keep content, and undo in one step", () => {
  assert.equal(SAMPLES.length, 6);
  const start = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const textBoard = updateItem(start, "fold-1", { text: "Hello", method: "sheet", colours: { face: "#112233", back: "#445566" } });
  const creaseMap = PRESETS.find((p) => p.name === "Crease map").scene;
  const fan = PRESETS.find((p) => p.name === "Fan").scene;
  const strip = PRESETS.find((p) => p.name === "Strip").scene;

  const h1 = commit({ now: textBoard, past: [] }, applyPreset(textBoard, "fold-1", creaseMap), "preset 1");
  assert.equal(h1.past.length, 1);
  assert.equal(h1.now.items[0].text, "Hello");
  assert.deepEqual(h1.now.items[0].colours, { face: "#112233", back: "#445566" });
  assert.equal(h1.now.items[0].method, "sheet");
  assert.equal(sceneOf(h1.now.items[0]).overlay, true);

  const h2 = commit(h1, applyPreset(h1.now, "fold-1", fan), "preset 2");
  assert.equal(h2.now.items[0].method, "strip");
  assert.equal(sceneOf(h2.now.items[0]).overlay, false, "switching preset clears previous preset overrides");
  assert.equal(sceneOf(h2.now.items[0]).start, "fan");
  assert.equal(sceneOf(h2.now.items[0]).damping, 0.8);

  const h3 = commit(h2, applyPreset(h2.now, "fold-1", strip), "preset 3");
  assert.deepEqual(h3.now.items[0].style, {}, "Strip preset restores default paper style");
  assert.equal(sceneOf(undo(h3).now.items[0]).start, "fan");
  assert.equal(sceneOf(undo(undo(h3)).now.items[0]).overlay, true);
  assert.equal(undo(undo(undo(h3))).now.items[0].method, "sheet");

  // Applying a preset to a shape keeps the shape and applies paper overrides.
  const shapeBoard = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const styledShape = applyPreset(shapeBoard, "fold-1", creaseMap);
  assert.equal(styledShape.items[0].kind, "shape");
  assert.equal(styledShape.items[0].shape, shapeBoard.items[0].shape);
  assert.equal(sceneOf(styledShape.items[0]).overlay, true);
});

test("effectiveStyleParams lists only the settings that change each piece and mode", () => {
  const textBoard = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const wordStrip = textBoard.items[0];
  const stripSet = effectiveStyleParams(wordStrip, sceneOf(wordStrip));
  assert.equal(stripSet.has("lineWidth"), true, "lineWidth active when lines is true");
  assert.equal(stripSet.has("thickness"), true);
  assert.equal(stripSet.has("grain"), true);
  assert.equal(stripSet.has("stripWidth"), false, "stripWidth does nothing in strip mode");
  assert.equal(stripSet.has("panelStagger"), false, "panelStagger does nothing when hinged along-strip");
  assert.equal(stripSet.has("stagger"), true);
  assert.equal(stripSet.has("order"), true, "order active on multi-letter word with stagger > 0");

  // Turn off lines and overlay -> lineWidth does nothing.
  const noLines = updateItem(textBoard, wordStrip.id, { style: { lines: false, overlay: false } }).items[0];
  assert.equal(effectiveStyleParams(noLines, sceneOf(noLines)).has("lineWidth"), false);
  // Turn overlay on with lines off -> lineWidth works again.
  const overlayOnly = updateItem(textBoard, wordStrip.id, { style: { lines: false, overlay: true } }).items[0];
  assert.equal(effectiveStyleParams(overlayOnly, sceneOf(overlayOnly)).has("lineWidth"), true);

  // panelStagger activates when loose or panelOrder !== along-strip.
  const looseStrip = updateItem(textBoard, wordStrip.id, { style: { connection: "loose" } }).items[0];
  assert.equal(effectiveStyleParams(looseStrip, sceneOf(looseStrip)).has("panelStagger"), true);
  const centerOutStrip = updateItem(textBoard, wordStrip.id, { style: { panelOrder: "center-out" } }).items[0];
  assert.equal(effectiveStyleParams(centerOutStrip, sceneOf(centerOutStrip)).has("panelStagger"), true);

  // Word-sheet: stripWidth works, strip-only params hidden.
  const wordSheet = updateItem(textBoard, wordStrip.id, { method: "sheet" }).items[0];
  const sheetSet = effectiveStyleParams(wordSheet, sceneOf(wordSheet));
  assert.equal(sheetSet.has("stripWidth"), true);
  assert.equal(sheetSet.has("squash"), true);
  assert.equal(sheetSet.has("stretch"), true);
  for (const k of ["start", "connection", "envelope", "panelOrder", "panelStagger"]) {
    assert.equal(sheetSet.has(k), false, `${k} does nothing on word-sheet`);
  }

  // Word-morph (uncut / cut): stagger & order work on multi-letter words, strip/sheet params hidden.
  const wordMorph = updateItem(textBoard, wordStrip.id, { method: "morph", morphMode: "fold", perLetter: true }).items[0];
  const morphSet = effectiveStyleParams(wordMorph, sceneOf(wordMorph));
  assert.equal(morphSet.has("stagger"), true);
  assert.equal(morphSet.has("order"), true);
  assert.equal(morphSet.has("squash"), false);
  assert.equal(morphSet.has("stretch"), false);
  assert.equal(morphSet.has("stripWidth"), false);
  assert.equal(morphSet.has("panelStagger"), false);
  // One sheet for the whole word has nothing to stagger.
  const whole = updateItem(textBoard, wordStrip.id, { method: "morph", morphMode: "fold" }).items[0];
  assert.equal(effectiveStyleParams(whole, sceneOf(whole)).has("stagger"), false);
  // Single-letter word hides order, and stagger=0 hides order.
  const oneLetter = updateItem(textBoard, wordStrip.id, { text: "A", method: "morph" }).items[0];
  assert.equal(effectiveStyleParams(oneLetter, sceneOf(oneLetter)).has("order"), false);
  const zeroStagger = updateItem(textBoard, wordStrip.id, { style: { stagger: 0 } }).items[0];
  assert.equal(effectiveStyleParams(zeroStagger, sceneOf(zeroStagger)).has("order"), false);

  // SVG shape (fold and cut): lineWidth, thickness, grain work; stagger, order, panelStagger, stripWidth, squash, stretch do NOT.
  const shapeBoard = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  for (const morphMode of ["fold", "cut"]) {
    const sh = updateItem(shapeBoard, shapeBoard.items[0].id, { morphMode }).items[0];
    const set = effectiveStyleParams(sh, sceneOf(sh));
    for (const k of ["shading", "light", "ambient", "shadow", "lines", "lineWidth", "overlay", "angle", "thickness", "grain", "damping", "response"]) {
      assert.equal(set.has(k), true, `${k} works on shape-${morphMode}`);
    }
    for (const k of ["stagger", "order", "panelStagger", "stripWidth", "squash", "stretch", "start", "connection", "envelope", "panelOrder"]) {
      assert.equal(set.has(k), false, `${k} does nothing on shape-${morphMode}`);
    }
  }

  // Default sequence (fold and cut): same as SVG shape — no stagger/order/panelStagger.
  const chainBoard = addItem(emptyBoard(), "chain", { x: 0, y: 0 });
  for (const morphMode of ["fold", "cut"]) {
    const ch = updateItem(chainBoard, chainBoard.items[0].id, { morphMode }).items[0];
    const set = effectiveStyleParams(ch, sceneOf(ch));
    assert.equal(set.has("thickness"), true);
    assert.equal(set.has("grain"), true);
    assert.equal(set.has("lineWidth"), true);
    assert.equal(set.has("stagger"), false, `stagger does nothing on default chain-${morphMode}`);
    assert.equal(set.has("order"), false, `order does nothing on default chain-${morphMode}`);
    assert.equal(set.has("panelStagger"), false, `panelStagger does nothing on chain-${morphMode}`);
  }
});

test("steps validate, survive saved boards and undo, resolve progress, and match between canvas and every export", () => {
  const withColors = { ...theme, face: "#111111", back: "#eeeeee" };
  let board = addItem(addItem(emptyBoard(), "shape", { x: 0, y: 0 }), "chain", { x: 400, y: 0 });
  const [shape, chain] = board.items;

  // Named moments reflect fold vs cut mode.
  assert.deepEqual(availableMoments(shape), ["sheet", "strip", "figure"]);
  assert.deepEqual(availableMoments(updateItem(board, shape.id, { morphMode: "cut" }).items[0]), ["sheet", "figure"]);

  const shapeSteps = [
    { at: 0.35, scene: { paper: "#b83232", grain: 0.15 }, view: { tilt: 24, turn: 180 } },
    { at: "strip", scene: { shading: 0.9, lines: false, lineWidth: 2.5, overlay: true, thickness: 0.5 } },
    { at: "figure", scene: { back: "#1e3a5f", light: 210, ambient: 0.35, shadow: 0.5 }, view: { tilt: 60, turn: 360 } },
  ];
  const chainSteps = [
    { at: 1.25, scene: { paper: "#3b7a42" }, view: { tilt: 20, turn: -90 } },
    { at: "figure", target: 1, scene: { back: "#b83232", shading: 0.85 }, view: { tilt: 35, turn: 240 } },
  ];

  // Undo tracks step edits and out-of-range values are clamped/sanitized.
  const h0 = { now: board, past: [] };
  const dirty = updateItem(board, shape.id, {
    steps: [
      ...shapeSteps,
      { at: 99, scene: { paper: "not-a-color", shading: 5 }, view: { tilt: 120, turn: 900 } },
    ],
  });
  const clamped = dirty.items[0].steps;
  assert.equal(clamped.length, 4);
  assert.equal(clamped[3].at, 1, "numeric step progress clamps to maxProgress");
  assert.equal(clamped[3].scene?.paper, undefined, "invalid colour is dropped");
  assert.equal(clamped[3].scene?.shading, 1, "shading clamps to schema maximum");
  assert.equal(clamped[3].view?.tilt, 75, "step tilt clamps to MAX_TILT");
  assert.equal(clamped[3].view?.turn, 360, "step turn clamps to 360");

  const h1 = commit(h0, updateItem(updateItem(board, shape.id, { steps: shapeSteps }), chain.id, { steps: chainSteps }), "steps");
  assert.equal(undo(h1).now.items[0].steps, undefined, "undo removes added steps");

  // stepProgress locates numeric points, named moments, and per-shape chain moments.
  assert.equal(stepProgress(h1.now.items[0], shapeSteps[0]), 0.35);
  assert.ok(stepProgress(h1.now.items[0], shapeSteps[1]) > 0 && stepProgress(h1.now.items[0], shapeSteps[1]) < 1);
  assert.equal(stepProgress(h1.now.items[0], shapeSteps[2]), 1);
  assert.equal(stepProgress(h1.now.items[1], chainSteps[0]), 1.25);
  assert.equal(stepProgress(h1.now.items[1], chainSteps[1]), 1);

  // Saved board round-trips steps cleanly; old boards without steps load with undefined.
  const saved = parseBoard(JSON.stringify(h1.now));
  assert.deepEqual(saved.items[0].steps, shapeSteps);
  assert.deepEqual(saved.items[1].steps, chainSteps);
  const legacy = parseBoard(JSON.stringify(board));
  assert.equal(legacy.items[0].steps, undefined);

  // Duplicate deep-clones steps.
  const dup = duplicateItem(h1.now, shape.id);
  assert.deepEqual(dup.items.at(-1).steps, shapeSteps);

  // Compare canvas options directly with JSON, one-piece React, and whole-canvas React exports.
  const wholeReact = sceneSnippet(h1.now, withColors);
  for (const item of h1.now.items) {
    const canvasOpts = canvasFoldOptions(item, withColors);
    const { json, react } = itemConfig(item, withColors);
    const parsed = JSON.parse(json);
    assert.deepEqual(parsed.steps, canvasOpts.steps, `${item.kind} JSON steps match canvas options`);
    assert.equal(parsed.view?.tilt ?? 0, Math.round(canvasOpts.view.tilt));
    assert.equal(parsed.view?.turn ?? 0, Math.round(canvasOpts.view.turn));
    assert.equal(parsed.morphMode ?? "fold", canvasOpts.morphMode);
    assert.equal(parsed.startShape ?? "square", canvasOpts.startShape);
    assert.ok(react.includes(`steps={${JSON.stringify(canvasOpts.steps)}}`), `${item.kind} one-piece React carries exact canvas steps`);
    assert.ok(wholeReact.includes(`steps={${JSON.stringify(canvasOpts.steps)}}`), `${item.kind} whole-canvas React carries exact canvas steps`);
  }

  // Strip text ignores steps in exports.
  const textBoard = updateItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "fold-1", { steps: shapeSteps });
  assert.equal(JSON.parse(itemConfig(textBoard.items[0], withColors).json).steps, undefined);
  assert.ok(!itemConfig(textBoard.items[0], withColors).react.includes("steps="));
});

test("starts (press, load, scroll) defaults sensibly, travels through saved boards and undo, and exports cleanly for one piece and whole canvas", () => {
  const withColors = { ...theme, face: "#111111", back: "#eeeeee" };
  const board = addItem(addItem(emptyBoard(), "shape", { x: 0, y: 0 }), "chain", { x: 400, y: 0 });
  const [shape, chain] = board.items;

  // Defaults match component behavior: SVG shapes start on load, chains start on press.
  assert.equal(effectiveStarts(shape), "load");
  assert.equal(effectiveStarts(chain), "press");

  // Saved board round-trips starts, drops invalid starts, and loads old boards without starts.
  const withStarts = updateItem(updateItem(board, shape.id, { starts: "press" }), chain.id, { starts: "scroll" });
  assert.deepEqual(parseBoard(JSON.stringify(withStarts)), withStarts);
  const bad = JSON.parse(JSON.stringify(withStarts));
  bad.items[0].starts = "hover";
  assert.equal(parseBoard(JSON.stringify(bad)).items[0].starts, undefined);
  assert.equal(parseBoard(JSON.stringify(board)).items[0].starts, undefined);

  // Undo restores starts and duplicate keeps it.
  const h1 = commit({ now: board, past: [] }, withStarts, "starts");
  assert.equal(undo(h1).now.items[0].starts, undefined);
  assert.equal(duplicateItem(withStarts, shape.id).items.at(-1).starts, "press");

  // All 6 combinations of (shape, chain) x (press, load, scroll) export cleanly in JSON, one-piece React, and whole-canvas React.
  for (const [kind, itemId] of [["shape", shape.id], ["chain", chain.id]]) {
    for (const starts of ["press", "load", "scroll"]) {
      const next = updateItem(board, itemId, { starts });
      const item = next.items.find((i) => i.id === itemId);
      const opts = canvasFoldOptions(item, withColors);
      assert.equal(Boolean(opts.autoplay), starts === "load", `${kind} ${starts} canvasFoldOptions.autoplay`);
      assert.equal(Boolean(opts.scroll), starts === "scroll", `${kind} ${starts} canvasFoldOptions.scroll`);

      const { json, react } = itemConfig(item, withColors);
      const parsed = JSON.parse(json);
      assert.equal(Boolean(parsed.autoplay), starts === "load", `${kind} ${starts} JSON autoplay`);
      assert.equal(Boolean(parsed.scroll), starts === "scroll", `${kind} ${starts} JSON scroll`);

      const oneRendered = rendered(react);
      const oneMatch = oneRendered.find((e) => e.type === "OrigamiSvg" || e.type === "OrigamiChain" || e.type === "useFold");
      assert.ok(oneMatch, `${kind} ${starts} one-piece React renders a fold`);
      if (starts === "scroll") {
        assert.equal(oneMatch.scroll, true, `${kind} scroll one-piece React sets scroll`);
      } else if (kind === "shape" && starts === "press") {
        assert.equal(oneMatch.type, "useFold", "SVG press uses useFold");
        assert.equal(Boolean(oneMatch.autoplay), false);
        assert.equal(Boolean(oneMatch.scroll), false);
      } else if (kind === "chain" && starts === "load") {
        assert.equal(oneMatch.type, "useFold", "chain load uses useFold");
        assert.equal(oneMatch.autoplay, true);
        assert.equal(Boolean(oneMatch.scroll), false);
      } else if (kind === "shape" && starts === "load") {
        assert.equal(oneMatch.type, "OrigamiSvg", "SVG load uses OrigamiSvg");
        assert.equal(Boolean(oneMatch.scroll), false);
      } else if (kind === "chain" && starts === "press") {
        assert.equal(oneMatch.type, "OrigamiChain", "chain press uses OrigamiChain");
        assert.equal(Boolean(oneMatch.scroll), false);
      }

      const wholeCode = sceneSnippet({ ...next, items: [item] }, withColors);
      const wholeRendered = rendered(wholeCode);
      const wholeMatch = wholeRendered.find((e) => e.type === "OrigamiSvg" || e.type === "OrigamiChain" || e.type === "useFold");
      assert.ok(wholeMatch, `${kind} ${starts} whole-canvas React renders a fold`);
      if (starts === "scroll") {
        assert.equal(wholeMatch.scroll, true, `${kind} scroll whole-canvas React sets scroll`);
      } else if (kind === "shape" && starts === "press") {
        assert.equal(wholeMatch.type, "useFold");
        assert.equal(Boolean(wholeMatch.autoplay), false);
      } else if (kind === "chain" && starts === "load") {
        assert.equal(wholeMatch.type, "useFold");
        assert.equal(wholeMatch.autoplay, true);
      }
    }
  }

  // Strip text ignores starts in exports.
  const textBoard = updateItem(addItem(emptyBoard(), "text", { x: 0, y: 0 }), "fold-1", { starts: "scroll" });
  const textJson = JSON.parse(itemConfig(textBoard.items[0], withColors).json);
  assert.equal(textJson.autoplay, undefined);
  assert.equal(textJson.scroll, undefined);
});

test("shape pieces route invalid non-SVG text to svgTarget (square fallback) while keeping emoji as textTarget", () => {
  const board = addItem(emptyBoard(), "shape", { x: 0, y: 0 });
  const invalid = updateItem(board, "fold-1", { shape: "this is not svg" }).items[0];
  assert.equal(targetsOf(invalid)[1].type, "svg");
  assert.equal(effectiveStarts(invalid), "load");

  const emoji = updateItem(board, "fold-1", { shape: "🌸" }).items[0];
  assert.equal(targetsOf(emoji)[1].type, "text");
  assert.equal(effectiveStarts(emoji), "press");
});

test("sequence word stop fonts travel through targetsOf, saved boards, undo, and every export while old boards still load", () => {
  const withColors = { ...theme, face: "#111111", back: "#eeeeee" };
  const board = addItem(emptyBoard(), "chain", { x: 0, y: 0 });
  const { id } = board.items[0];
  const serif = { family: 'Georgia, "Times New Roman", serif', weight: 700 };

  // Old boards without chainFonts load as before.
  const loadedOld = parseBoard(JSON.stringify(board));
  assert.equal(loadedOld.items[0].chainFonts, undefined);
  assert.equal(targetsOf(loadedOld.items[0])[2].font, undefined);

  // Set font on stop 2 ("A") and verify non-word stops ignore fonts.
  const updated = updateItem(board, id, { chainFonts: [serif, serif, serif] });
  const item = updated.items[0];
  assert.deepEqual(item.chainFonts, [null, null, serif]);
  assert.deepEqual(targetsOf(item)[2].font, serif);
  assert.equal(targetsOf(item)[0].type, "standard");
  assert.equal(targetsOf(item)[1].type, "svg");

  // Saved board round-trip.
  const loaded = parseBoard(JSON.stringify(updated));
  assert.deepEqual(loaded, updated);
  assert.deepEqual(targetsOf(loaded.items[0])[2].font, serif);

  // Undo reverts font change.
  const afterUndo = undo(commit({ now: board, past: [] }, updated, "font"));
  assert.equal(afterUndo.now.items[0].chainFonts, undefined);
  assert.equal(targetsOf(afterUndo.now.items[0])[2].font, undefined);

  // Canvas options, JSON, one-piece React, and whole-canvas React all carry the stop font.
  assert.deepEqual(canvasFoldOptions(item, withColors).targets[2].font, serif);
  const { json, react } = itemConfig(item, withColors);
  assert.deepEqual(JSON.parse(json).targets[2].font, serif);
  assert.deepEqual(rendered(react)[0].targets[2].font, serif);
  assert.deepEqual(rendered(sceneSnippet(updated, withColors))[0].targets[2].font, serif);

  // Clearing all stop fonts removes chainFonts cleanly.
  const cleared = updateItem(updated, id, { chainFonts: [null, null, null] });
  assert.equal(cleared.items[0].chainFonts, undefined);
});

test("fold timings validate, survive saved boards and undo, go with every export, and leave when their shape does", () => {
  const paper = { ...theme, face: "#111111", back: "#eeeeee" };
  let board = addItem(addItem(emptyBoard(), "shape", { x: 0, y: 0 }), "chain", { x: 400, y: 0 });
  const [shape, chain] = board.items;
  const wanted = { 1: { 0: { start: 0, length: 0.3 }, 12: { start: 0.5, length: 0.25 } } };

  const messy = updateItem(board, shape.id, {
    folds: {
      1: { 0: { start: -2, length: 9 }, "0.4": { start: 0.1, length: 0.2 }, nope: { start: 0, length: 1 }, 3: { start: "0", length: 1 } },
      7: { 0: { start: 0, length: 1 } },
      __proto__x: { 0: { start: 0, length: 1 } },
    },
  }).items[0].folds;
  assert.deepEqual(messy, { 1: { 0: { start: 0, length: 1 }, "0.4": { start: 0.1, length: 0.2 } } });
  assert.equal(updateItem(board, shape.id, { folds: { 1: {} } }).items[0].folds, undefined);

  const chainFolds = { 0: { 0: { start: 0, length: 0.2 } }, 1: { 2: { start: 0.4, length: 0.3 } } };
  const edited = updateItem(updateItem(board, shape.id, { folds: wanted }), chain.id, { folds: chainFolds });
  const after = commit({ now: board, past: [] }, edited, "folds");
  assert.equal(undo(after).now.items[0].folds, undefined, "undo takes the timings away");
  const saved = parseBoard(JSON.stringify(edited));
  assert.deepEqual(saved.items.map((item) => item.folds), [wanted, chainFolds]);
  assert.deepEqual(duplicateItem(edited, shape.id).items.at(-1).folds, wanted);

  const whole = sceneSnippet(edited, paper);
  for (const item of edited.items) {
    const { targets } = canvasFoldOptions(item, paper);
    assert.deepEqual(targets.map((target) => target.folds), targets.map((_, i) => item.folds[i]));
    const { json, react } = itemConfig(item, paper);
    assert.deepEqual(JSON.parse(json).targets, JSON.parse(JSON.stringify(targets)), `${item.kind} JSON`);
    for (const code of [react, whole]) assert.ok(code.replace(/\s+/g, "").includes(JSON.stringify(item.folds[1])), `${item.kind} React`);
  }

  // Looks and place keep them. A new shape or way of folding drops them.
  const kept = (id, change) => updateItem(edited, id, change).items.find((item) => item.id === id).folds;
  assert.deepEqual(kept(shape.id, { x: 90, tilt: 20, table: true, style: { paper: "#b83232" } }), wanted);
  assert.equal(kept(shape.id, { shape: "B" }), undefined);
  assert.equal(kept(shape.id, { morphMode: "cut" }), undefined);
  assert.equal(kept(shape.id, { startShape: "strip" }), undefined);
  // In a sequence, only the shape that changed loses its timings.
  assert.deepEqual(kept(chain.id, { chain: chain.chain.map((value, i) => (i === 1 ? "Q" : value)) }), { 0: chainFolds[0] });
});

test("the first font on a word shows its real outlines, and strips stay a choice", () => {
  const font = { family: "Georgia, serif" };
  let board = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const id = board.items[0].id;
  const change = (next) => (board = updateItem(board, id, next)).items[0];
  let item = change(fontChange(board.items[0], font));
  assert.deepEqual([item.font, item.method, item.morphMode], [font, "morph", "fold"]);
  item = change({ method: "strip" });
  const other = { family: "Menlo, monospace" };
  item = change(fontChange(item, other));
  assert.deepEqual([item.font, item.method], [other, "strip"], "strips picked by hand stay");
  item = change(fontChange(change({ method: "sheet", font: undefined }), font));
  assert.equal(item.method, "sheet", "a sheet already has the outlines");
});

test("Simplified draws a font as strips, and turning it off brings the real outlines back", () => {
  const font = { family: "Georgia, serif" };
  let board = addItem(emptyBoard(), "text", { x: 0, y: 0 });
  const id = board.items[0].id;
  const change = (next) => (board = updateItem(board, id, next)).items[0];
  let item = change(fontChange(board.items[0], font));
  assert.equal(isSimplified(item), false);
  item = change(simplifiedChange(true));
  assert.deepEqual([item.font, item.method, isSimplified(item)], [font, "strip", true]);
  item = change(simplifiedChange(false));
  assert.deepEqual([item.font, item.method, item.morphMode, isSimplified(item)], [font, "morph", "fold", false]);
});
