import assert from "node:assert/strict";
import { test } from "node:test";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { saveFold } from "../registry/fold-ui/lib/fold-ui/origami/save.ts";
import { chainOfSaved } from "../registry/fold-ui/lib/fold-ui/origami/saved.ts";
import { createSavedOrigami } from "../registry/fold-ui/lib/fold-ui/origami/saved-origami.ts";
import { targetsOf } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";
import { svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { fakeCanvas, fakeClock } from "./fixtures/page.mjs";
import { HEART, LOGO, RING, STAR, WIDE } from "./fixtures/saved-drawings.mjs";

globalThis.devicePixelRatio ??= 1;

/** What a file holds. */
const stored = (value) => JSON.parse(JSON.stringify(value));

const CASES = [
  ["the site logo", LOGO],
  ["the site logo in its own colours", LOGO, { preserveColors: true }],
  ["a star", STAR],
  ["a heart", HEART],
  ["a ring", RING],
  ["a chain of two drawings", [STAR, HEART]],
  ["a drawing from a strip", WIDE, { startShape: "strip" }],
  ["a retimed drawing", [{ ...svgTarget(STAR), folds: { 0: { start: 0.05, length: 0.3 } } }]],
];

for (const [name, targets, options = {}] of CASES) {
  test(`${name} plays from a saved fold as the full engine folds it`, () => {
    const fold = stored(saveFold(targets, options));
    for (const surface of ["none", "table"]) {
      const full = compileChain(targetsOf({ targets, ...options }), { ...options, surface });
      const saved = chainOfSaved(fold, { surface });
      assert.equal(saved.maxProgress, full.maxProgress);
      assert.deepEqual(stored(saved.report), stored(full.report));
      assert.deepEqual(stored(saved.bounds), stored(full.bounds));
      assert.deepEqual(stored(saved.moments), stored(full.moments));
      assert.deepEqual(stored(saved.folds(saved.maxProgress)), stored(full.folds(full.maxProgress)));
      for (let i = 0; i < 7; i++) {
        const at = (i / 6) * full.maxProgress;
        for (const shownOnly of [false, true])
          assert.deepEqual(
            stored(saved.evaluate(at, undefined, shownOnly)),
            stored(full.evaluate(at, undefined, shownOnly)),
            `${surface}, progress ${at}, shownOnly ${shownOnly}`,
          );
      }
    }
  });
}

test("a saved fold says how many paper faces it has", () => {
  const fold = saveFold(STAR);
  const { panels } = compileChain(targetsOf({ targets: STAR })).evaluate(1);
  assert.equal(fold.format, 1);
  assert.ok(fold.faces > 1 && fold.faces <= panels.length, `${fold.faces} of ${panels.length}`);
});

test("a saved fold carries how the paper lies on the table, so the player does not search for it", () => {
  const fold = stored(saveFold(STAR));
  assert.equal(fold.leans.length, fold.programs.length);
  // Where the paper leans at each of 65 moments, as numbers of the directions the solver chooses from.
  assert.ok(fold.leans.every((path) => path.length === 65 && path.every(Number.isInteger)));

  // Told to hold the paper flat throughout, the player does so: it takes the file's word.
  const flat = { ...fold, leans: fold.leans.map((path) => path.map(() => 0)) };
  const at = (saved) => stored(chainOfSaved(saved, { surface: "table" }).evaluate(0.5));
  assert.notDeepEqual(at(flat), at(fold));
});

test("text without its drawing, emoji and cut mode are refused", () => {
  assert.throws(() => saveFold("Hello"), /without its drawing.*drawings.*font file/s);
  assert.throws(() => saveFold([STAR, "🦊"]), /emoji cannot be saved/i);
  assert.throws(() => saveFold(STAR, { morphMode: "cut" }), /cut/i);
});

test("an empty list is refused: there is nothing to play", () => {
  assert.throws(() => saveFold([]), /at least one/i);
});

test("a single drawing keeps its label, as the full engine resolves it", () => {
  assert.deepEqual(saveFold([{ ...svgTarget(STAR), label: "MyStar" }]).labels, ["MyStar"]);
  assert.deepEqual(saveFold([svgTarget(STAR)]).labels, ["SVG"]);
  assert.deepEqual(saveFold([{ type: "standard", shape: "square" }]).labels, ["Square sheet"]);
});

const made = (options = {}) => {
  const page = fakeCanvas();
  const time = fakeClock();
  const fold = createSavedOrigami(page.canvas, {
    fold: stored(saveFold([STAR, HEART])),
    clock: time.clock,
    reducedMotion: () => false,
    ...options,
  });
  return { ...page, ...time, fold };
};

test("a saved fold is ready at once and plays, reverses, seeks and steps", () => {
  const steps = [];
  const { fold, run, calls } = made({ onStep: (n) => steps.push(n) });
  assert.equal(fold.ready, true);
  assert.equal(fold.maxProgress, 1);
  assert.ok(fold.report.steps.length === 1);
  assert.ok(calls.length > 0, "drawn at once");
  fold.play();
  run(400);
  assert.equal(fold.progress, 1);
  fold.reverse();
  run(400);
  assert.equal(fold.progress, 0);
  fold.stepTo(1);
  run(400);
  assert.equal(fold.progress, 1);
  fold.seek(0.4);
  assert.equal(fold.progress, 0.4);
  assert.equal(fold.animating, false);
  assert.deepEqual(steps, [0, 1, 0, 1, 0]);
});

test("update changes playback options and the fold, and destroy gives the canvas back", () => {
  const { fold, calls, listening } = made({ label: "Star" });
  calls.length = 0;
  fold.update({ scene: { paper: "#123456" }, surface: "table" });
  assert.ok(calls.includes("#123456") || calls.length > 0);
  fold.update({ fold: stored(saveFold(STAR)), progress: 0.5 });
  assert.equal(fold.progress, 0.5);
  assert.equal(fold.ready, true);
  fold.destroy();
  assert.equal(listening(), 0);
});

test("another format version is one clear error that says to save again", () => {
  const fold = { ...stored(saveFold(STAR)), format: 99 };
  const page = fakeCanvas();
  assert.throws(() => createSavedOrigami(page.canvas, { fold }), /format 99.*folds:save|format 99.*save-folds/s);
  assert.equal(page.calls.length, 0);
  assert.equal(page.listening(), 0);
});

for (const [name, damage] of [
  ["one this player cannot read", (fold) => ({ ...fold, format: 99 })],
  // Gets past the file checks and fails when the paper is first drawn.
  ["one that fails as it is drawn", (fold) => {
    for (const program of fold.programs.slice(1)) for (const phase of program.phases) phase.sheet = { flat: { panels: null } };
    return fold;
  }],
]) {
  test(`an update to ${name} throws every time and leaves the old fold playing`, () => {
    const page = fakeCanvas();
    const time = fakeClock();
    const fold = stored(saveFold([STAR, HEART, STAR]));
    const ctrl = createSavedOrigami(page.canvas, { fold, clock: time.clock, reducedMotion: () => false, start: 1 });
    const bad = damage(stored(saveFold(STAR)));
    const report = ctrl.report;

    assert.throws(() => ctrl.update({ fold: bad }));
    assert.throws(() => ctrl.update({ fold: bad }), "the same bad update passed the second time");
    assert.equal(ctrl.maxProgress, 2);
    assert.equal(ctrl.progress, 1);
    assert.deepEqual(ctrl.report, report);
    ctrl.play();
    time.run(600);
    assert.equal(ctrl.progress, 2);

    ctrl.update({ fold: stored(saveFold(STAR)) });
    assert.equal(ctrl.maxProgress, 1);
    ctrl.destroy();
  });
}

const DAMAGED = [
  ["nothing but its format", () => ({ format: 1 })],
  ["no leans", (fold) => (delete fold.leans, fold)],
  ["a lean that is no direction", (fold) => ((fold.leans[1][7] = 1002), fold)],
  ["a negative lean", (fold) => ((fold.leans[1][7] = -1), fold)],
  ["a short lean path", (fold) => (fold.leans[1].pop(), fold)],
  ["a leans list that is short", (fold) => (fold.leans.pop(), fold)],
  ["a label too few", (fold) => (fold.labels.pop(), fold)],
  ["a step too many", (fold) => (fold.steps.push(fold.steps[0]), fold)],
  ["no programs", (fold) => ({ ...fold, programs: [], labels: [], isStart: [], timing: [], leans: [], steps: [] })],
  ["a program without phases", (fold) => ((fold.programs[1].phases = []), fold)],
  ["a phase without its paper", (fold) => (delete fold.programs[1].phases[0].sheet, fold)],
  ["no bounds", (fold) => (delete fold.bounds, fold)],
];

for (const [what, damage] of DAMAGED) {
  test(`a file with ${what} is one clear error that says to save again`, () => {
    const fold = damage(stored(saveFold(STAR)));
    const page = fakeCanvas();
    assert.throws(
      () => createSavedOrigami(page.canvas, { fold, surface: "table" }),
      (error) => error.constructor === Error && /damaged/.test(error.message) && /folds:save.*save-folds/s.test(error.message),
    );
    assert.equal(page.calls.length, 0);
    assert.equal(page.listening(), 0);
  });
}
