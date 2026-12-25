import assert from "node:assert/strict";
import { test } from "node:test";
import { OrigamiChainEngine, chainRenderer, compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { standardTarget, svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { bindOrbit } from "../registry/fold-ui/lib/fold-ui/origami/orbit.ts";
import { MAX_TILT, OVERHEAD, lookFrom, viewOf } from "../registry/fold-ui/lib/fold-ui/origami/view.ts";
import { configJSON, reactSnippet } from "../lib/playground-export.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";

const SIZE = [760, 520];

/** A canvas that keeps every call, and every path point where it lands on the canvas. */
function recorder() {
  const calls = [];
  const points = [];
  const stack = [];
  let at = [1, 0, 0, 1, 0, 0];
  const moves = {
    save: () => stack.push(at),
    restore: () => (at = stack.pop() ?? at),
    resetTransform: () => (at = [1, 0, 0, 1, 0, 0]),
    translate: (x, y) => (at = [...at.slice(0, 4), at[4] + at[0] * x, at[5] + at[3] * y]),
    scale: (x, y) => (at = [at[0] * x, 0, 0, at[3] * y, at[4], at[5]]),
    moveTo: (x, y) => points.push([at[0] * x + at[4], at[3] * y + at[5]]),
    lineTo: (x, y) => points.push([at[0] * x + at[4], at[3] * y + at[5]]),
  };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {},
    {
      get: (_, name) => (...args) => {
        calls.push([name, ...args.filter((a) => typeof a !== "object")]);
        moves[name]?.(...args);
        if (name === "createImageData") return { data: new Uint8ClampedArray(args[0] * args[1] * 4) };
        return String(name).startsWith("create") ? gradient : undefined;
      },
      set: (_, name, value) => {
        if (typeof value !== "object") calls.push([name, value]);
        return true;
      },
    },
  );
  const canvas = { width: SIZE[0], height: SIZE[1], getContext: () => ctx };
  return { calls, points, canvas };
}

const compiled = (name, startShape = "square") =>
  compileChain([standardTarget(startShape), svgTarget(FIX[name], {}, name)], { startShape, morphMode: "fold" });

function drawn(chain, progress, view) {
  const { calls, points, canvas } = recorder();
  chainRenderer(canvas, chain, presets.crisp)(progress, undefined, view);
  return { calls, points };
}

test("creases stay drawn on thick paper, and the crease map all the way through", () => {
  const chain = compiled("heart");
  const white = (scene, progress) => {
    const { calls, canvas } = recorder();
    chainRenderer(canvas, chain, scene)(progress);
    return calls.filter(([name, value]) => name === "strokeStyle" && String(value).startsWith("rgba(255,255,255")).length;
  };
  for (const at of [0.25, 0.5, 0.75]) {
    const lined = white({ ...presets.crisp, lines: true }, at);
    assert.ok(lined > white({ ...presets.crisp, lines: false }, at), `crease lines at ${at}`);
    assert.ok(white(presets["crease-map"], at) > lined, `crease map at ${at}`);
  }
});

test("a view is always usable: broken angles are 0, tilt is limited, turns wrap", () => {
  assert.deepEqual(viewOf(), OVERHEAD);
  assert.deepEqual(viewOf({ tilt: NaN, turn: Infinity }), OVERHEAD);
  assert.deepEqual(viewOf({ tilt: 200, turn: 270 }), { tilt: MAX_TILT, turn: -90 });
  assert.deepEqual(viewOf({ tilt: -5, turn: -180 }), { tilt: 0, turn: 180 });
  assert.deepEqual(viewOf({ turn: 180 }), { tilt: 0, turn: 180 });
});

test("tilting brings the near edge of the table towards the eye", () => {
  const { eye, lamp } = lookFrom({ tilt: 60, turn: 0 }, [50, 50]);
  const pose = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
  assert.ok(map(eye(pose), [50, 100])[2] > 0);
  assert.ok(map(eye(pose), [50, 0])[2] < 0);
  assert.equal(lamp(pose), pose);
});

test("straight above draws exactly what no view draws", () => {
  const chain = compiled("heart");
  for (const progress of [0, 0.4, 1])
    assert.deepEqual(drawn(chain, progress, { tilt: 0, turn: 0 }).calls, drawn(chain, progress).calls);
});

for (const start of ["square", "strip", "diamond"])
  test(`${start}: the paper stays on the canvas from every side`, () => {
    const chain = compiled("star", start);
    for (const tilt of [0, 40, MAX_TILT])
      for (const turn of [0, 30, 90, 200])
        for (let k = 0; k <= 10; k++)
          for (const [x, y] of drawn(chain, k / 10, { tilt, turn }).points)
            assert.ok(
              x > -1 && y > -1 && x < SIZE[0] + 1 && y < SIZE[1] + 1,
              `${tilt}/${turn} at ${k / 10}: ${x}, ${y}`,
            );
  });

test("the sheet keeps its size while the table turns", () => {
  const chain = compiled("heart");
  const reach = (turn) => {
    const { points } = drawn(chain, 0, { tilt: 0, turn });
    return Math.max(...points.map(([x, y]) => Math.hypot(x - SIZE[0] / 2, y - SIZE[1] / 2)));
  };
  const sizes = [60, 90, 120, 150, 180].map(reach);
  assert.ok(Math.max(...sizes) / Math.min(...sizes) < 1.02, sizes.join(" "));
});

test("two sheets pressed together swap order when seen from below", () => {
  // Both hang from the table at 80 degrees; tilting past them shows the other side.
  const [c, s] = [Math.cos((80 * Math.PI) / 180), Math.sin((80 * Math.PI) / 180)];
  const pose = [[1, 0, 0], [0, c, s], [0, -s, c], [0, 0, -100]];
  const panel = (layer, width) => ({
    poly: [[0, 0], [width, 0], [width, 100], [0, 100]],
    crease: [[0, 0], [width, 0]],
    pose, layer, parent: -1, opacity: 1, foldAmount: 0,
  });
  const frame = { panels: [panel(0, 100), panel(1, 60)], bounds: [0, 0, 100, 100] };
  const chain = { maxProgress: 1, startShape: "square", evaluate: () => frame };
  /** Whether the narrow sheet, the upper one, is painted last and so lies on top. */
  const narrowOnTop = (view) => {
    const { points } = drawn(chain, 1, view);
    const width = (part) => Math.max(...part.map((p) => p[0])) - Math.min(...part.map((p) => p[0]));
    return width(points.slice(0, 4)) > width(points.slice(-4));
  };
  assert.equal(narrowOnTop({ tilt: 0, turn: 0 }), true);
  assert.equal(narrowOnTop({ tilt: 60, turn: 0 }), false);
});

// ---- Looking around ----------------------------------------------------------

function pressable() {
  const el = Object.assign(new EventTarget(), { clientHeight: 400, style: { touchAction: "" }, setPointerCapture() {} });
  const send = (type, fields) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields));
  const point = (type, x, y, t) => {
    const e = new Event(type);
    Object.defineProperty(e, "timeStamp", { value: t });
    el.dispatchEvent(Object.assign(e, { pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y }));
  };
  return { el, send, point };
}

function orbiting(start = { tilt: 30, turn: 0 }) {
  const seen = { view: start, taps: 0 };
  const parts = pressable();
  const stop = bindOrbit(parts.el, {
    view: () => seen.view,
    onView: (v) => (seen.view = v),
    onTap: () => seen.taps++,
  });
  return { ...parts, seen, stop };
}

test("a drag moves the near edge with the pointer and does not tap", () => {
  const { point, seen, stop } = orbiting();
  point("pointerdown", 100, 100, 0);
  point("pointermove", 150, 80, 50);
  point("pointerup", 150, 80, 500);
  assert.ok(seen.view.turn < -10 && seen.view.tilt > 30);
  assert.equal(seen.taps, 0);
  stop();
});

test("a tap folds and leaves the view alone; tilt stops at its limits", () => {
  const { point, seen, stop } = orbiting();
  point("pointerdown", 100, 100, 0);
  point("pointerup", 100, 100, 90);
  assert.deepEqual(seen, { view: { tilt: 30, turn: 0 }, taps: 1 });
  point("pointerdown", 100, 100, 1000);
  point("pointermove", 100, -2000, 1100);
  assert.equal(seen.view.tilt, MAX_TILT);
  point("pointermove", 100, -1990, 1200);
  assert.ok(seen.view.tilt < MAX_TILT, "coming back answers at once");
  point("pointercancel", 100, -1990, 1300);
  assert.equal(seen.taps, 1);
  stop();
});

test("arrow keys look around, Home goes back, Enter folds", () => {
  const { send, seen, stop } = orbiting();
  send("keydown", { key: "ArrowUp" });
  send("keydown", { key: "ArrowLeft" });
  assert.deepEqual(seen.view, { tilt: 35, turn: 5 });
  send("keydown", { key: "Home" });
  assert.deepEqual(seen.view, OVERHEAD);
  send("keydown", { key: "Enter" });
  assert.equal(seen.taps, 1);
  stop();
  send("keydown", { key: "ArrowUp" });
  assert.deepEqual(seen.view, OVERHEAD);
});

test("a tap folds one shape there and back and takes a chain round its stops", () => {
  const stops = (max, taps) => {
    const e = new OrigamiChainEngine(max, { damping: 1, response: 0.4 });
    return Array.from({ length: taps }, () => (e.advance(), e.progress));
  };
  assert.deepEqual(stops(1, 3), [1, 0, 1]);
  assert.deepEqual(stops(3, 4), [1, 2, 3, 0]);
});

test("exports name the view only when it is not straight above", () => {
  const base = { scene: presets.crisp, theme: { id: "1", name: "x" }, svg: "<svg/>" };
  assert.equal(JSON.parse(configJSON({ ...base, view: OVERHEAD })).view, undefined);
  const view = { tilt: 40.2, turn: -30 };
  assert.deepEqual(JSON.parse(configJSON({ ...base, view, orbit: true })).view, { tilt: 40, turn: -30 });
  assert.match(reactSnippet({ ...base, view, orbit: true }), /view=\{\{"tilt":40,"turn":-30\}\} orbit \/>/);
});
