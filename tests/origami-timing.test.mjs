/** The folds of a shape one by one: listing them, moving them in time, and keeping the paper clear. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOrigami } from "../registry/fold-ui/lib/fold-ui/origami/check.ts";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { standardTarget, svgTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";
import { crossings } from "./helpers/crossings.mjs";

const path = (d) => svgTarget(`<svg viewBox="0 0 100 100"><path d="${d}"/></svg>`);
const E = path("M15 10H85V25H30V42H75V57H30V75H85V90H15Z");
const TRIANGLE = path("M50 5L95 90H5Z");
const STAR = svgTarget(FIX.star);
const from = (target, options) => compileChain([standardTarget("square"), target], options);
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, `${message ?? ""} ${a} is not ${b}`);
const poses = (compiled, at) => compiled.evaluate(at).panels.map(({ poly, pose }) => [poly, pose]);

test("a strip lists its pleats, then its turns, in order", () => {
  const folds = from(E).folds(1);
  assert.deepEqual([folds[0].kind, folds[1].kind], ["pleat", "turn"]);
  assert.equal(new Set(folds.map((f) => f.id)).size, folds.length);
  folds.forEach((fold, i) => {
    assert.ok(fold.creases.length > 0, `fold ${fold.id} has no crease`);
    assert.ok(i === 0 || fold.from >= folds[i - 1].from - 1e-9, "out of order");
    assert.deepEqual(fold.usual, { start: fold.start, length: fold.length });
    assert.ok(fold.to > fold.from && fold.to <= 1);
  });
});

test("a sheet that folds directly lists each step", () => {
  const folds = from(TRIANGLE).folds(1);
  assert.ok(folds.length > 1);
  assert.ok(folds.every((f) => f.kind === "fold" && f.creases.length));
  near(folds.at(-1).to, 1);
});

test("the first shape of a chain unfolds, so its folds run backwards", () => {
  const folds = compileChain([E, TRIANGLE]).folds(0);
  assert.ok(folds.length > 1);
  assert.ok(folds.every((f) => f.from > f.to));
});

test("shapes without separate folds list none", () => {
  assert.deepEqual(from(E, { morphMode: "cut" }).folds(1), []);
  assert.deepEqual(from(E).folds(0), []);
  assert.deepEqual(from(E).folds(7), []);
});

test("without changes every fold looks exactly as before", () => {
  for (const target of [E, TRIANGLE]) {
    const plain = from(target);
    const usual = Object.fromEntries(plain.folds(1).map((f) => [f.id, f.usual]));
    for (const folds of [{}, { nothing: { start: 0.5, length: 0.1 } }, usual]) {
      const same = from({ ...target, folds });
      for (const at of [0.2, 0.55, 0.65, 0.8, 0.93, 1])
        assert.deepEqual(poses(same, at), poses(plain, at), `differs at ${at}`);
    }
  }
});

test("a changed fold moves, and starts and ends on the same paper", () => {
  const plain = from(E);
  const { id } = plain.folds(1).at(-1);
  const moved = from({ ...E, folds: { [id]: { start: 0.8, length: 0.2 } } });
  const fold = moved.folds(1).find((f) => f.id === id);
  near(fold.start, 0.8);
  near(fold.length, 0.2);
  near(fold.usual.start, plain.folds(1).at(-1).start);
  assert.notDeepEqual(poses(moved, 0.85), poses(plain, 0.85));
  for (const at of [0, 1]) assert.deepEqual(poses(moved, at), poses(plain, at));
});

test("a fold stays after the folds it needs and inside the whole fold", () => {
  const compiled = from(E);
  const folds = compiled.folds(1);
  const pleats = folds[0].start + folds[0].length;
  const early = compiled.limit(1, folds.at(-1).id, { start: 0, length: 0.1 });
  assert.ok(early.start >= pleats - 1e-9);
  const late = compiled.limit(1, folds.at(-1).id, { start: 0.95, length: 0.5 });
  assert.ok(late.start + late.length <= 1 + 1e-9);
  assert.deepEqual(compiled.limit(1, "nothing", { start: 0.2, length: 0.3 }), { start: 0.2, length: 0.3 });
});

test("changed timings never send paper through paper", () => {
  const changes = [
    [E, { 3: { start: 0.4, length: 0.1 }, 7: { start: 0.45, length: 0.2 } }],
    [TRIANGLE, { 1: { start: 0, length: 0.2 }, 4: { start: 0.1, length: 0.4 } }],
    // Collided for two hundredths of the fold only, between the moments once looked at.
    [
      STAR,
      {
        17: { start: 0.82, length: 0.18 },
        24: { start: 0.4904, length: 0.2725 },
        26: { start: 0.8926, length: 0.1074 },
        27: { start: 0.2386, length: 0.3134 },
      },
    ],
  ];
  for (const [target, folds] of changes) {
    const compiled = from({ ...target, folds });
    const frames = target === STAR ? [0.949, 0.952, 0.955, 0.958, 0.961] : Array.from({ length: 24 }, (_, i) => 0.52 + i * 0.02);
    for (const at of frames) assert.equal(crossings(compiled.evaluate(at).panels), 0, `crosses at ${at}`);
  }
});

test("what limit gives is what the fold then gets", () => {
  for (const target of [E, STAR, TRIANGLE]) {
    const compiled = from(target);
    const { id } = compiled.folds(1).at(-1);
    const limited = compiled.limit(1, id, { start: 0.1, length: 0.25 });
    const fold = from({ ...target, folds: { [id]: limited } }).folds(1).find((f) => f.id === id);
    near(fold.start, limited.start);
    near(fold.length, limited.length);
  }
});

test("a fold with only just enough room leaves the placed folds alone", () => {
  const saved = ({ start, length }) => ({ start: +start.toFixed(6), length: +length.toFixed(6) });
  const plain = from(TRIANGLE);
  const ids = plain.folds(1).map((f) => f.id);
  const [early, late] = [ids[0], ids[3]];
  const lateNow = plain.folds(1)[3];
  const placed = saved(plain.limit(1, late, { start: 0, length: lateNow.length }));
  // Rounding on the board can move the placed fold a hair either way.
  for (const nudge of [0, -5e-7, 5e-7]) {
    const folds = { [late]: { ...placed, start: placed.start + nudge } };
    const next = from({ ...TRIANGLE, folds });
    const given = next.limit(1, early, { start: 0, length: 0.2 });
    assert.ok(given.start + given.length < placed.start, `it ends at ${given.start + given.length}`);
    const both = from({ ...TRIANGLE, folds: { ...folds, [early]: saved(given) } }).folds(1);
    assert.ok(Math.abs(both[3].start - placed.start) < 2e-6, `the placed fold moved to ${both[3].start}`);
  }
});

test("each letter has its own folds, and changing one leaves the others alone", () => {
  const word = (folds) => from({ ...textTarget("Hi"), perLetter: true, folds });
  const compiled = word();
  const folds = compiled.folds(1);
  assert.deepEqual([...new Set(folds.map((f) => f.letter))].sort(), ["H", "i"]);
  assert.equal(new Set(folds.map((f) => f.id)).size, folds.length);
  const last = folds.filter((f) => f.letter === "H").at(-1);
  const wanted = compiled.limit(1, last.id, { start: 0.85, length: 0.1 });
  const moved = word({ [last.id]: wanted }).folds(1);
  near(moved.find((f) => f.id === last.id).start, wanted.start);
  for (const fold of folds.filter((f) => f.letter === "i"))
    assert.deepEqual(moved.find((f) => f.id === fold.id), fold);
});

test("a table keeps every panel above it with changed timings", () => {
  const folds = { 3: { start: 0.45, length: 0.2 }, 6: { start: 0.7, length: 0.3 } };
  const compiled = from({ ...E, folds }, { surface: "table" });
  for (let i = 1; i <= 20; i++) {
    const panels = compiled.evaluate(i / 20).panels;
    assert.equal(crossings(panels), 0, `crosses at ${i / 20}`);
  }
});

const BARS = svgTarget(
  '<svg viewBox="0 0 60 60"><rect x="3" y="3" width="14" height="50"/><rect x="23" y="3" width="14" height="50"/><rect x="43" y="3" width="14" height="50"/></svg>',
);

test("separate parts fold one by one, and their joining paper is pressed after the last fold", () => {
  const list = from(BARS).folds(1);
  const lastTurn = Math.max(...list.map((f) => f.to));
  assert.ok(lastTurn < 0.98, `the last fold ends at ${lastTurn}`);
  const each = 0.9 / list.length;
  const folds = Object.fromEntries(list.map((f, i) => [f.id, { start: i * each, length: each }]));
  for (const surface of ["none", "table"]) {
    const compiled = from({ ...BARS, folds }, { surface });
    assert.ok(Math.max(...compiled.folds(1).map((f) => f.to)) <= lastTurn + 1e-6);
    for (const at of [0.55, 0.65, 0.75, 0.85, 0.92, 0.95, 0.975, 0.99, 1])
      assert.equal(crossings(compiled.evaluate(at).panels), 0, `crosses at ${at}, surface ${surface}`);
  }
});

test("a marked fold only adds its creases to the panels that carry them", () => {
  const compiled = from(E);
  const { id } = compiled.folds(1).at(-1);
  const at = 0.8;
  const marked = compiled.evaluate(at, { mark: { target: 1, fold: id } }).panels;
  assert.ok(marked.some((p) => p.marked?.length));
  assert.ok(marked.some((p) => !p.marked?.length));
  assert.deepEqual(marked.map(({ poly, pose }) => [poly, pose]), poses(compiled, at));
  assert.ok(!compiled.evaluate(at).panels.some((p) => p.marked?.length), "the mark stays behind");
});

test("options for timing are checked", () => {
  const problems = (options) => {
    const result = checkOrigami(options);
    return (Array.isArray(result) ? result : result.problems).join("\n");
  };
  const target = { ...E, folds: { 3: { start: 0.5, length: 0.2 } } };
  assert.equal(problems({ targets: [E, target], mark: { target: 1, fold: "3" } }), "");
  assert.match(problems({ targets: { ...E, folds: { 3: { start: 2, length: 0.2 } } } }), /folds\["3"\]\.start/);
  assert.match(problems({ targets: { ...E, folds: { 3: { start: 0.2 } } } }), /length/);
  assert.match(problems({ targets: [E, E], mark: { target: 4, fold: "1" } }), /mark\.target is 4/);
  assert.match(problems({ targets: target, morphMode: "cut" }), /folds does nothing/);
});
