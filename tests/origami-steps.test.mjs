import assert from "node:assert/strict";
import { test } from "node:test";
import { chainRenderer, compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { standardTarget, svgTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { lookAround } from "../registry/fold-ui/lib/fold-ui/origami/orbit.ts";
import { momentsOf, stepScene, stepView } from "../registry/fold-ui/lib/fold-ui/origami/steps.ts";
import { configJSON, reactSnippet } from "../lib/playground-export.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";

const base = { ...presets.crisp, paper: "#ffffff", back: "#000000", light: 350, shading: 0.5 };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
/** A chain of start sheets (S) and figures (F). */
const chain = (kinds, cut) => ({
  moments: momentsOf([...kinds].map((k) => k === "S"), cut),
  maxProgress: kinds.length - 1,
});
const spots = (kinds, cut) =>
  chain(kinds, cut).moments.map((s) => [s.moment, Math.round(s.at * 1e6) / 1e6, s.targets]);

test("moments sit where the paper is a sheet, a strip and a figure", () => {
  assert.deepEqual(spots("SF"), [["sheet", 0, [0, 1]], ["strip", 0.4, [1]], ["figure", 1, [1]]]);
  assert.deepEqual(spots("FS"), [["figure", 0, [0]], ["strip", 0.6, [0]], ["sheet", 1, [0, 1]]]);
  assert.deepEqual(spots("FF"), [
    ["figure", 0, [0]], ["strip", 0.3, [0]], ["sheet", 0.5, [0, 1]], ["strip", 0.7, [1]], ["figure", 1, [1]],
  ]);
  assert.deepEqual(spots("F"), [["figure", 0, [0]]]);
  assert.deepEqual(spots("SFF", true), [["sheet", 0, [0, 1]], ["figure", 1, [1]], ["figure", 2, [2]]]);
});

test("the sheet moments of a compiled chain are really flat", () => {
  const targets = [textTarget("L"), svgTarget(FIX.heart, {}, "heart"), standardTarget("square")];
  const compiled = compileChain(targets, { startShape: "square", morphMode: "fold" });
  const height = (at) =>
    compiled.evaluate(at, base, true).panels.reduce(
      (most, { pose: [r, d], poly }) =>
        poly.reduce((m, [x, y]) => Math.max(m, Math.abs(r[2] * x + d[2] * y)), most), 0);
  const sheets = compiled.moments.filter((s) => s.moment === "sheet");
  assert.deepEqual(sheets.map((s) => s.at), [0.5, 2]);
  for (const { at } of sheets) near(height(at), 0, 1e-3);
  assert.ok(height(0.15) > 1);
});

test("without steps the scene is the base itself", () => {
  assert.equal(stepScene(chain("SF"), base).at(0.3), base);
  assert.equal(stepScene(chain("SF"), base, [{ at: 0.5, scene: {} }]).at(0.3), base);
});

test("a setting meets each step, returns to the base at open ends, and never overshoots", () => {
  const { at } = stepScene(chain("SF"), base, [
    { at: 0.5, scene: { shading: 0.9 } },
    { at: 0.6, scene: { shading: 0.9 } },
  ]);
  near(at(0).shading, 0.5);
  near(at(0.5).shading, 0.9);
  near(at(1).shading, 0.5);
  for (let k = 0; k <= 200; k++) {
    const { shading, ambient } = at(k / 200);
    assert.ok(shading >= 0.5 - 1e-9 && shading <= 0.9 + 1e-9, `${shading}`);
    assert.equal(ambient, base.ambient);
  }
});

test("two stops blend evenly and colours blend by channel", () => {
  const { at } = stepScene(chain("SF"), base, [
    { at: "figure", scene: { paper: "#ff0000", shading: 1 } },
    { at: "sheet", scene: { paper: "#0000ff", shading: 0 } },
  ]);
  near(at(0.25).shading, 0.25);
  assert.equal(at(0).paper, "#0000ff");
  assert.equal(at(0.5).paper, "#800080");
  assert.equal(at(1).paper, "#ff0000");
});

test("a base colour in any CSS form blends, and one that cannot be read switches halfway", () => {
  const steps = [{ at: "figure", scene: { paper: "#0000ff" } }];
  for (const paper of ["#f00", "red", "rgb(255, 0, 0)"])
    assert.equal(stepScene(chain("SF"), { ...base, paper }, steps).at(0.5).paper, "#800080");
  const { at } = stepScene(chain("SF"), { ...base, paper: "var(--ink)" }, steps);
  assert.equal(at(0.4).paper, "var(--ink)");
  assert.equal(at(0.6).paper, "#0000ff");
});

test("the light swings the shorter way round and switches flip halfway", () => {
  const { at } = stepScene(chain("SF"), { ...base, lines: false }, [{ at: 1, scene: { light: 10, lines: true } }]);
  near(at(0.5).light, 0);
  near(at(0.25).light, 355);
  assert.equal(at(0.49).lines, false);
  assert.equal(at(0.51).lines, true);
});

test("a step can name one target, and the later of two at one moment wins", () => {
  const { at } = stepScene(chain("SFF"), base, [
    { at: "figure", scene: { shading: 0.1 } },
    { at: "figure", target: 2, scene: { shading: 0.9 } },
    { at: "figure", target: 0, scene: { shading: 0.3 } },
    { at: "figure", target: 9, scene: { shading: 0 } },
  ]);
  near(at(0).shading, 0.3);
  near(at(1).shading, 0.1);
  near(at(2).shading, 0.9);
});

test("bad steps are left out and wild numbers are brought into range", () => {
  const steps = [
    null, {}, { at: NaN, scene: { shading: 0 } }, { at: "middle", scene: { shading: 0 } },
    { at: 1, scene: { paper: "red", lines: 1, light: "10", grain: Infinity, seed: 5 }, view: { tilt: "x" } },
  ];
  assert.equal(stepScene(chain("SF"), base, steps).at(0.7), base);
  assert.deepEqual(stepView(chain("SF"), steps)(0.7), { tilt: 0, turn: 0 });
  near(stepScene(chain("SF"), base, [{ at: 7, scene: { shading: 4 } }]).at(1).shading, 1);
  for (const broken of [null, "steps", 3]) assert.equal(stepScene(chain("SF"), base, broken).at(0), base);
  near(stepScene(chain("F"), base, [{ at: "figure", scene: { shading: 1 } }]).at(0).shading, 1);
});

test("turn counts on past a full circle", () => {
  const at = stepView(chain("SF"), [{ at: "sheet", view: { turn: 0 } }, { at: "figure", view: { turn: 360, tilt: 60 } }]);
  assert.deepEqual(at(0.25), { tilt: 15, turn: 90 });
  assert.deepEqual(at(0.5), { tilt: 30, turn: 180 });
  assert.deepEqual(at(0.75), { tilt: 45, turn: -90 });
  assert.deepEqual(at(0, { tilt: 20 }), { tilt: 20, turn: 0 });
});

test("dragging adds to the steps' view until a new view is passed", () => {
  const look = lookAround({ tilt: 10 });
  const at = stepView(chain("SF"), [{ at: "figure", view: { turn: 90 } }]);
  let progress = 0;
  const seen = [];
  const bases = [];
  const { view, home, onView } = look.steer((from) => at(progress, from), (v, base) => {
    seen.push(v);
    bases.push(base);
  });
  onView({ tilt: 30, turn: 40 });
  assert.deepEqual(view(), { tilt: 30, turn: 40 });
  assert.deepEqual(bases[0], { tilt: 30, turn: 40 });
  progress = 1;
  assert.deepEqual(view(), { tilt: 30, turn: 130 });
  assert.equal(look.place(seen[0]), false);
  onView(home());
  assert.deepEqual(look.dragged(), { tilt: 0, turn: 0 });
  assert.equal(look.place({ tilt: 5 }), true);
  assert.deepEqual(view(), { tilt: 5, turn: 90 });
});

test("lookAround reports base plus drag separately and ignores echoed base views without jumping", () => {
  const look = lookAround({ tilt: 0, turn: 0 });
  const at = stepView(chain("SF"), [{ at: "figure", view: { tilt: 40 } }]);
  let progress = 1;
  const seen = [];
  const bases = [];
  const { view, onView } = look.steer((from) => at(progress, from), (v, base) => {
    seen.push(v);
    bases.push(base);
  });
  // Drag sideways (turn -20) and slightly up (+5 tilt) while on the tilt:40 step.
  onView({ tilt: 45, turn: -20 });
  assert.deepEqual(seen[0], { tilt: 45, turn: -20 });
  assert.deepEqual(bases[0], { tilt: 5, turn: -20 });
  // Echoing the base view back must not reset the drag or jump the view.
  assert.equal(look.place(bases[0], true), false);
  assert.deepEqual(view(), { tilt: 45, turn: -20 });
  // At progress 0 the unfolded view matches the base view.
  progress = 0;
  assert.deepEqual(view(), { tilt: 5, turn: -20 });
  // Passing a genuinely new base view (even one that equals the step's tilt) updates home.
  assert.equal(look.place({ tilt: 45, turn: -20 }, true), true);
  assert.deepEqual(look.home(), { tilt: 45, turn: -20 });
  assert.deepEqual(look.dragged(), { tilt: 0, turn: 0 });
});

// ---- Painting ----------------------------------------------------------------

/** Fill colours, stroke widths and alphas used to draw one frame. */
function painted(compiled, progress, steps, fade) {
  const used = [];
  let tiles = 0;
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get: (_, name) => (...args) => {
      if (name === "createPattern") tiles++;
      used.push([name, ...args.filter((a) => typeof a !== "object")]);
      if (name === "createImageData") return { data: new Uint8ClampedArray(args[0] * args[1] * 4) };
      return String(name).startsWith("create") ? gradient : undefined;
    },
    set: (_, name, value) => (typeof value === "object" || used.push([name, value]), true),
  });
  const canvas = { width: 400, height: 300, getContext: () => ctx };
  chainRenderer(canvas, compiled, base, steps)(progress, fade);
  return { used, tiles };
}
const heart = compileChain([standardTarget("square"), svgTarget(FIX.heart, {}, "heart")], { morphMode: "fold" });

test("the painter uses the step's style, and draws the same as before without one", () => {
  const plain = painted(heart, 1).used;
  assert.deepEqual(painted(heart, 1, []).used, plain);
  assert.notDeepEqual(painted(heart, 1, [{ at: "figure", scene: { paper: "#123456" } }]).used, plain);
  assert.deepEqual(painted(heart, 1, [{ at: "sheet", scene: { paper: "#123456" } }]).used, plain);
  assert.notDeepEqual(painted(heart, 1, [{ at: "figure", view: { tilt: 40 } }]).used, plain);
});

test("each half of a cross-fade has its own style", () => {
  const steps = [{ at: "sheet", scene: { paper: "#123456", back: "#654321" } }];
  const half = { from: 0, amount: 0.5 };
  assert.notDeepEqual(painted(heart, 1, steps, half).used, painted(heart, 1, [], half).used);
});

test("steps go into the config and the React code only when there are some", () => {
  const source = { scene: base, theme: { id: "221", name: "Carmine and black" }, svg: "<svg/>" };
  const steps = [{ at: "strip", scene: { shading: 1 } }];
  assert.deepEqual(JSON.parse(configJSON({ ...source, steps })).steps, steps);
  assert.ok(reactSnippet({ ...source, steps }).includes(` steps={${JSON.stringify(steps)}}`));
  assert.ok(!/steps/.test(configJSON({ ...source, steps: [] }) + reactSnippet({ ...source, steps: [] })));
});
