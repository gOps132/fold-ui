import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkOrigami, optionsSchema } from "../registry/fold-ui/lib/fold-ui/origami/check.ts";
import { cssProperty, cssStyle, readSetting } from "../registry/fold-ui/lib/fold-ui/origami/css-style.ts";
import { ATTRIBUTES, STEP_ATTRIBUTES, defineFoldOrigami } from "../registry/fold-ui/lib/fold-ui/origami/element.ts";
import { standardTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { createOrigami, targetsOf } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";
import { STYLE } from "../registry/fold-ui/lib/fold-ui/origami/steps.ts";
import { fakeCanvas, fakeClock } from "./fixtures/page.mjs";
import { FIX } from "./fixtures/uncut-shapes.mjs";

const SQUARE = '<svg viewBox="0 0 10 10"><path d="M1 1H9V9H1Z"/></svg>';
const DIAMOND = '<svg viewBox="0 0 10 10"><path d="M5 0L10 5L5 10L0 5Z"/></svg>';

globalThis.devicePixelRatio ??= 1;

const made = (options = {}) => {
  const page = fakeCanvas();
  const time = fakeClock();
  const fold = createOrigami(page.canvas, {
    targets: [standardTarget("square"), SQUARE, DIAMOND],
    clock: time.clock,
    reducedMotion: () => false,
    ...options,
  });
  return { ...page, ...time, fold };
};

test("one shape folds from the start sheet, a list from its first shape", () => {
  assert.deepEqual(targetsOf({ targets: SQUARE, startShape: "strip" }).map((t) => t.type), ["standard", "svg"]);
  assert.deepEqual(targetsOf({ targets: ["A 🦊", SQUARE] }).map((t) => t.type), ["text", "svg"]);
});

test("play, reverse, stepTo and seek go where they say, and steps are reported", () => {
  const steps = [];
  const { fold, run, calls } = made({ onStep: (n) => steps.push(n) });
  assert.equal(fold.maxProgress, 2);
  assert.ok(calls.length > 0, "drawn at once");
  fold.play();
  run(400);
  assert.equal(fold.progress, 2);
  fold.stepTo(1);
  run(400);
  assert.equal(fold.progress, 1);
  fold.reverse();
  run(400);
  assert.equal(fold.progress, 0);
  fold.seek(1.4);
  assert.equal(fold.progress, 1.4);
  assert.equal(fold.animating, false);
  assert.deepEqual(steps, [0, 1, 2, 1, 0, 1]);
});

test("toggle folds to the last shape, turns round on the way and goes back from the end", () => {
  const { fold, run } = made();
  fold.toggle();
  run(10);
  assert.ok(fold.progress > 0 && fold.progress < 2);
  fold.toggle();
  run(400);
  assert.equal(fold.progress, 0);
  fold.toggle();
  run(400);
  fold.toggle();
  run(400);
  assert.equal(fold.progress, 0);
});

test("changing options while the paper moves neither jumps nor stops it", () => {
  const { fold, run, calls } = made();
  fold.play();
  run(12);
  const at = fold.progress;
  fold.update({ scene: { paper: "#123456", shading: 0 } });
  assert.equal(fold.progress, at);
  fold.update({ targets: [standardTarget("square"), DIAMOND, SQUARE] });
  assert.equal(fold.progress, at);
  assert.equal(fold.animating, true);
  calls.length = 0;
  run(1);
  assert.ok(Math.abs(fold.progress - at) < 0.1);
  assert.ok(calls.includes("#123456") || calls.length > 0);
  run(400);
  assert.equal(fold.progress, 2);
});

test("only a change of shape or folding works the fold out again", () => {
  let reports = 0;
  const { fold } = made({ onReport: () => reports++ });
  fold.update({ preset: "soft", scene: { paper: "#102030" }, view: { tilt: 30 }, orbit: true, label: "Fold" });
  fold.update({ targets: [standardTarget("square"), SQUARE, DIAMOND] });
  assert.equal(reports, 1);
  fold.update({ startShape: "strip" });
  assert.equal(reports, 2);
});

test("progress from outside is shown, and takes folding away from the visitor", () => {
  const { fold, listening } = made({ progress: 0.5 });
  const passive = listening();
  assert.equal(fold.progress, 0.5);
  fold.update({ progress: 1.5 });
  assert.equal(fold.progress, 1.5);
  fold.update({ progress: undefined });
  assert.equal(fold.progress, 1.5);
  assert.ok(listening() > passive);
});

test("a label brings a role and the keyboard, and is taken back with them", () => {
  const { fold, attributes, send, run } = made({ label: "Star" });
  assert.deepEqual([attributes.get("role"), attributes.get("tabindex"), attributes.get("aria-label")], ["button", "0", "Star"]);
  let stopped = 0;
  send("keydown", { key: "Enter", preventDefault: () => stopped++ });
  run(400);
  assert.equal(stopped, 1);
  assert.equal(fold.progress, 1);
  fold.update({ progress: 0 });
  assert.equal(attributes.get("role"), "img");
  fold.update({ label: undefined });
  assert.equal(attributes.size, 0);
});

test("destroy leaves nothing behind and later calls do nothing", () => {
  const { fold, listening, waiting, attributes, calls, run } = made({ label: "Star" });
  fold.play();
  run(3);
  fold.destroy();
  fold.destroy();
  assert.deepEqual([listening(), waiting(), attributes.size], [0, 0, 0]);
  calls.length = 0;
  fold.play();
  fold.update({ scene: { paper: "#ffffff" } });
  fold.refresh();
  assert.equal(calls.length, 0);
});

test("settings that cannot be used are left out instead of breaking the paper", () => {
  const { fold } = made({ preset: "nope", scene: { paper: 3, shading: "much", damping: null }, steps: [null, { at: "never" }], view: { tilt: NaN } });
  fold.seek(1);
  assert.equal(fold.progress, 1);
});

test("CSS values are read as the settings they stand for", () => {
  assert.equal(cssProperty("paper"), "--fold-face");
  assert.equal(cssProperty("lineWidth"), "--fold-line-width");
  assert.equal(readSetting("paper", " rgb(255 0 0) "), "#ff0000");
  assert.equal(readSetting("paper", "rgb(255 0 0 / 50%)"), undefined);
  assert.equal(readSetting("shading", "40%"), 0.4);
  assert.equal(readSetting("shading", "7"), 1);
  assert.equal(readSetting("light", "90deg"), 90);
  assert.equal(readSetting("shading", "90deg"), undefined);
  assert.equal(readSetting("lines", "none"), false);
  assert.equal(readSetting("lines", ""), undefined);
  assert.deepEqual(cssStyle({}), {});
});

test("CSS wins over scene, and is left alone without themed", () => {
  const css = { "--fold-face": "rgb(255 0 0)", "--fold-shading": "10%" };
  globalThis.getComputedStyle = () => ({ touchAction: "none", getPropertyValue: (name) => css[name] ?? "" });
  try {
    const drawn = (scene, themed) => made({ start: 1, scene: { back: "#445566", ...scene }, themed }).calls;
    const own = { paper: "#112233", shading: 0.9 };
    assert.deepEqual(drawn(own, true), drawn({ paper: "#ff0000", shading: 0.1 }, false));
    assert.notDeepEqual(drawn(own, true), drawn(own, false));
  } finally {
    delete globalThis.getComputedStyle;
  }
});

test("good options have no problems", () => {
  assert.deepEqual(checkOrigami({ targets: SQUARE }), []);
  assert.deepEqual(
    checkOrigami({
      targets: [standardTarget("square"), "狐 🦊", textTarget("Hi", "Hi", { font: { family: "Georgia", weight: 700 } }), { type: "svg", svg: FIX.heart, options: { maxPanels: 90 } }],
      startShape: "square", surface: "table", fidelity: { tolerance: 0.01 }, preset: "soft",
      scene: { paper: "#a62c37", shading: 0.4, damping: 0.8 },
      steps: [{ at: "strip", scene: { lines: true } }, { at: 1.5, view: { tilt: 40, turn: 400 } }, { at: "figure", target: 3, scene: { back: "#ffffff" } }],
      view: { tilt: 20 }, orbit: true, autoplay: true, start: 0, label: "Fold", onStep() {}, clock: {},
    }),
    [],
  );
});

for (const [name, options, wanted] of [
  ["nothing at all", null, "The options are null; use an object."],
  ["no shape", {}, "targets is missing."],
  ["an empty list", { targets: [] }, "targets is an empty list."],
  ["empty text", { targets: " " }, "targets is empty."],
  ["a target of no kind", { targets: { svg: SQUARE } }, 'targets.type is missing; use "svg", "text" or "standard".'],
  ["a range", { targets: "A", scene: { shading: 3 } }, "scene.shading is 3; use a number from 0 to 1."],
  ["a colour", { targets: "A", scene: { paper: "red" } }, 'scene.paper is "red"; use a colour as six hex digits, such as #a62c37.'],
  ["a misspelling", { targets: "A", scene: { shadng: 1 } }, "scene.shadng is not an option. Did you mean shading?"],
  ["another case", { targets: "A", scene: { "line-width": 1 } }, "scene.line-width is not an option. Did you mean lineWidth?"],
  ["a letter setting", { targets: "A", scene: { stagger: 0.2 } }, "scene.stagger only works in OrigamiText; leave it out."],
  ["springs in a step", { targets: "A", steps: [{ at: 1, scene: { damping: 1 } }] }, "steps[0].scene.damping cannot change during a fold; set it in scene."],
  ["a step without a moment", { targets: "A", steps: [{}] }, "steps[0].at is missing."],
  ["a moment that is none", { targets: "A", steps: [{ at: "end" }] }, 'steps[0].at is "end"; use "sheet", "strip" or "figure".'],
  ["a step past the end", { targets: "A", steps: [{ at: 2 }] }, "steps[0].at is 2, but the last shape is at 1."],
  ["a target past the end", { targets: "A", steps: [{ at: "strip", target: 4 }] }, "steps[0].target is 4, but the last shape is number 1."],
  ["a strip when cutting", { targets: "A", morphMode: "cut", steps: [{ at: "strip" }] }, 'steps[0].at is "strip", which morphMode "cut" never reaches here; use a number.'],
  ["a table when cutting", { targets: "A", morphMode: "cut", surface: "table" }, 'surface "table" does nothing with morphMode "cut"; leave one of them out.'],
  ["too much tilt", { targets: "A", view: { tilt: 90 } }, "view.tilt is 90; use a number from 0 to 75."],
  ["an unknown sheet", { targets: "A", startShape: "round" }, 'startShape is "round"; use "square", "strip" or "diamond", or register it with registerStandardShape first.'],
  ["progress past the end", { targets: ["A", "B"], progress: 3 }, "progress is 3, but the last shape is at 1."],
  ["a callback that is none", { targets: "A", onStep: "go" }, 'onStep is "go"; use a function.'],
  ["fidelity", { targets: "A", fidelity: { tolerance: 0 } }, "fidelity.tolerance is 0; use a number above 0 and up to 0.05."],
]) {
  test(`the checker names ${name}`, () => assert.deepEqual(checkOrigami(options), [wanted]));
}

test("importing and defining the element on a server does nothing", () => {
  assert.doesNotThrow(() => defineFoldOrigami());
});

test("onBaseViewChange reports base view plus drag while onViewChange keeps the on-screen view", () => {
  const shown = [];
  const bases = [];
  const { fold, send } = made({
    targets: SQUARE,
    orbit: true,
    view: { tilt: 0, turn: 0 },
    steps: [{ at: 1, view: { tilt: 40 } }],
    start: 1,
    onViewChange: (v) => shown.push(v),
    onBaseViewChange: (v) => bases.push(v),
  });
  send("pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 100, timeStamp: 0 });
  send("pointermove", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 130, clientY: 100, timeStamp: 40 });
  send("pointerup", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 130, clientY: 100, timeStamp: 200 });

  assert.equal(shown.length, 1);
  assert.equal(bases.length, 1);
  assert.equal(shown[0].tilt, 40, "onViewChange keeps the stepped on-screen tilt");
  assert.equal(bases[0].tilt, 0, "onBaseViewChange keeps the base tilt of 0");
  assert.equal(bases[0].turn, shown[0].turn);
  assert.notEqual(bases[0].turn, 0);

  // Echoing the base view back via update() must not reset the drag on a subsequent move.
  fold.update({ view: bases[0] });
  send("pointerdown", { pointerId: 2, pointerType: "mouse", button: 0, clientX: 130, clientY: 100, timeStamp: 300 });
  send("pointermove", { pointerId: 2, pointerType: "mouse", button: 0, clientX: 160, clientY: 100, timeStamp: 340 });
  send("pointerup", { pointerId: 2, pointerType: "mouse", button: 0, clientX: 160, clientY: 100, timeStamp: 500 });
  assert.equal(bases.length, 2);
  assert.equal(bases[1].tilt, 0);
  assert.ok(Math.abs(bases[1].turn) > Math.abs(bases[0].turn) * 1.5, "second drag continues smoothly from first");
  assert.deepEqual(checkOrigami({ targets: SQUARE, onBaseViewChange() {} }), []);
  assert.deepEqual(checkOrigami({ targets: SQUARE, onBaseViewChange: "bad" }), ['onBaseViewChange is "bad"; use a function.']);
});

const GUIDE = "docs/origami-sdk.md";
test("the guide names every option, property and attribute, and its examples are right", () => {
  const guide = readFileSync(GUIDE, "utf8");
  const missing = [
    ...Object.keys(optionsSchema.properties),
    ...Object.keys(optionsSchema.properties.scene.properties),
    ...STYLE.map(cssProperty),
    ...ATTRIBUTES, ...STEP_ATTRIBUTES,
  ].filter((name) => !guide.includes(`\`${name}\``));
  assert.deepEqual(missing, []);
  const examples = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  assert.ok(examples.length >= 4);
  for (const example of examples) assert.deepEqual(checkOrigami(example), []);
});
