import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OrigamiEngine,
  presets,
  schema,
  validate,
  route,
  descriptor,
} from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";

test("scrubbing is independent of playback history and round trips", () => {
  const scene = { ...presets.crisp, text: "Fö👩🏽‍🚀紙", order: "random-seeded" };
  const engine = new OrigamiEngine(scene);
  assert.deepEqual(engine.setProgress(-1), [0, 0, 0, 0]);
  const mid = engine.seek(0.47);
  assert.deepEqual(engine.seek(2), [1, 1, 1, 1]);
  assert.deepEqual(engine.seek(0.47), mid);
  const restored = OrigamiEngine.fromJSON(JSON.parse(JSON.stringify(engine)));
  assert.deepEqual(restored.seek(0.47), mid);
  assert.deepEqual(restored.toJSON(), scene);
});
test("center out, custom and synchronous timing", () => {
  const scene = { ...presets.plain, text: "abc", stagger: 0.7 };
  assert.deepEqual(
    new OrigamiEngine({ ...scene, order: "center-out" }).seek(0.3),
    [0, 1, 0],
  );
  const custom = { ...scene, order: "custom", custom: [2, 0, 1] };
  assert.deepEqual(new OrigamiEngine(custom).seek(0.3), [0, 0, 1]);
  assert.deepEqual(
    new OrigamiEngine({ ...custom, stagger: 0 }).seek(0.4),
    [0.4, 0.4, 0.4],
  );
});
test("schema rejects malformed or incomplete scenes", () => {
  for (const scene of Object.values(presets)) assert.ok(validate(scene));
  for (const invalid of [
    null,
    {},
    { ...presets.plain, seed: 1.2 },
    { ...presets.plain, grain: NaN },
    { ...presets.plain, angle: 181 },
    { ...presets.plain, paper: "red" },
    { ...presets.plain, extra: true },
    { ...presets.plain, custom: [1, 1] },
  ]) {
    assert.equal(validate(invalid), false);
    assert.throws(() => OrigamiEngine.fromJSON(invalid));
  }
  assert.deepEqual(schema.required.sort(), Object.keys(presets.plain).sort());
});
test("crease route tracks occupied contour rows and ignores blank glyphs", () => {
  const alpha = new Uint8Array(100);
  assert.equal(route(alpha, 10, 10, 2).length, 0);
  alpha.fill(255, 20, 80);
  assert.deepEqual(
    route(alpha, 10, 10, 2).map((v) => v.y),
    [2, 4, 6],
  );
});
import { flat, hinge, map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import {
  stepSpring,
  rubberband,
  project,
} from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { designed, stripFromRoute, CAP } from "../registry/fold-ui/lib/fold-ui/origami/strip.ts";
import { analyze, foldable } from "../registry/fold-ui/lib/fold-ui/origami/skeleton.ts";

// A manual frame clock: `run` advances in fixed 16 ms frames.
function fakeClock() {
  let now = 0,
    id = 0;
  const queue = new Map();
  return {
    now: () => now,
    request: (cb) => (queue.set(++id, cb), id),
    cancel: (i) => queue.delete(i),
    get pending() {
      return queue.size;
    },
    advance(ms = 16) {
      now += ms;
      const due = [...queue.values()];
      queue.clear();
      for (const cb of due) cb(now);
    },
    run(frames = 600) {
      for (let i = 0; i < frames && queue.size; i++) this.advance();
    },
  };
}
const engine = (clock, extra = {}) => {
  const e = new OrigamiEngine(
    { ...presets.plain, text: "fold", stagger: 0, ...extra },
    { clock, reducedMotion: () => false },
  );
  const trace = [];
  e.onFrame = (values, progress, fade) => trace.push([progress, fade]);
  return { e, trace };
};

test("springs are deterministic for the same input sequence", () => {
  const session = () => {
    const clock = fakeClock();
    const { e, trace } = engine(clock);
    e.play();
    for (let i = 0; i < 12; i++) clock.advance();
    e.reverse();
    for (let i = 0; i < 5; i++) clock.advance();
    e.grab(clock.now());
    for (let i = 1; i <= 6; i++) {
      clock.advance();
      e.drag(e.progress + 0.04 * i, clock.now());
    }
    e.release(clock.now());
    clock.run();
    return trace.map(([p]) => p);
  };
  const a = session();
  assert.deepEqual(a, session());
  assert.equal(a.at(-1), 1);
});
test("critically damped play never overshoots and settles", () => {
  const clock = fakeClock();
  const { e, trace } = engine(clock);
  e.play();
  clock.run();
  assert.equal(clock.pending, 0);
  assert.equal(e.progress, 1);
  for (let i = 1; i < trace.length; i++) {
    assert.ok(trace[i][0] <= 1);
    assert.ok(trace[i][0] >= trace[i - 1][0] - 1e-12);
  }
});
test("closed-form spring step is frame-rate independent", () => {
  const params = { damping: 0.8, response: 0.5 };
  let a = [0, 3],
    b = [0, 3];
  for (let i = 0; i < 60; i++) a = stepSpring(...a, 1, params, 1 / 60);
  for (let i = 0; i < 30; i++) b = stepSpring(...b, 1, params, 1 / 30);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9);
});
test("a flick projects past the midpoint, overshoots once, and settles", () => {
  const clock = fakeClock();
  const { e, trace } = engine(clock);
  e.grab(clock.now());
  for (let i = 1; i <= 4; i++) {
    clock.advance();
    e.drag(0.025 * i, clock.now()); // 1.5 progress/s, released at 0.1
  }
  assert.equal(e.release(clock.now()), 1);
  clock.run();
  assert.ok(Math.max(...trace.map(([p]) => p)) > 1);
  assert.equal(e.progress, 1);
  // A slow drag released early returns home without bounce.
  const slow = engine(fakeClock());
  slow.e.grab(0);
  slow.e.drag(0.2, 500);
  assert.equal(slow.e.release(700), 0);
});
test("grabbing mid-flight continues from the live value without a jump", () => {
  const clock = fakeClock();
  const { e } = engine(clock);
  assert.equal(e.goal, undefined);
  e.play();
  assert.equal(e.goal, 1, "a rebuild can finish the fold it interrupts");
  for (let i = 0; i < 8; i++) clock.advance();
  const live = e.progress;
  assert.ok(live > 0 && live < 1);
  assert.equal(e.grab(clock.now()), live);
  assert.equal(e.animating, false);
  assert.equal(e.goal, undefined);
  assert.equal(e.progress, live);
  e.drag(live, clock.now());
  assert.equal(e.progress, live);
  // A release with no motion keeps the side it was heading for.
  e.animateTo(0);
  for (let i = 0; i < 3; i++) clock.advance();
  const back = e.progress;
  e.animateTo(1);
  clock.advance(1);
  assert.ok(Math.abs(e.progress - back) < 0.01);
});
test("rubber band resists past the ends and inverts on grab", () => {
  assert.equal(rubberband(0.4), 0.4);
  assert.ok(rubberband(3) > 1 && rubberband(3) < 2);
  assert.ok(rubberband(-10) < 0 && rubberband(-10) > -1);
  assert.ok(rubberband(1.5) - 1 < 0.5);
  const clock = fakeClock();
  const { e } = engine(clock);
  e.grab(0);
  e.drag(1.6, 10);
  const shown = e.progress;
  assert.ok(shown > 1 && shown < 1.6);
  assert.ok(Math.abs(e.grab(20) - 1.6) < 1e-9);
  assert.equal(e.progress, shown);
  assert.equal(project(0), 0);
  assert.ok(Math.abs(project(1000) - 499) < 1e-6);
});
test("reduced motion cross-fades to the final state", () => {
  const clock = fakeClock();
  const e = new OrigamiEngine(
    { ...presets.plain, text: "ab" },
    { clock, reducedMotion: () => true },
  );
  const fades = [];
  e.onFrame = (values, progress, fade) => fades.push([progress, fade?.amount]);
  e.play();
  clock.run();
  assert.ok(fades.every(([p]) => p === 1));
  assert.equal(fades[0][1], 0);
  assert.equal(fades.at(-1)[1], undefined);
  assert.ok(fades.length > 5 && fades.length < 20);
});
test("scenes saved before springs still load", () => {
  const old = { ...presets.crisp };
  delete old.damping;
  delete old.response;
  const e = OrigamiEngine.fromJSON(old);
  assert.equal(e.toJSON().damping, presets.plain.damping);
  assert.equal(e.toJSON().response, presets.plain.response);
  assert.ok(Object.keys(descriptor.params).includes("damping"));
});

const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
function checkStrip(strip, width) {
  const { panels, creases } = strip;
  assert.equal(creases.length, panels.length - 1);
  for (const [i, [a, b]] of creases.entries()) {
    // Neighbouring panels share exactly the crease edge.
    assert.ok(near(panels[i][2], a) || near(panels[i][2], b));
    assert.ok(near(panels[i + 1][0], a) || near(panels[i + 1][0], b));
  }
  for (const p of panels) {
    // Each panel keeps the strip width between its two sides.
    const [x0, y0] = p[1],
      [x1, y1] = p[2],
      [x2, y2] = p[0];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const d = Math.abs((x1 - x0) * (y0 - y2) - (x0 - x2) * (y1 - y0)) / len;
    if (len > 1e-6) assert.ok(Math.abs(d - width) < 1e-6 || d < width + 1e-6);
  }
}
test("every designed letter and digit is a valid mitered strip", () => {
  const chars = [
    ..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  ];
  for (const c of chars) {
    const glyph = designed(c, 100);
    assert.ok(glyph, c);
    assert.ok(glyph.width > 0 && glyph.strips.length > 0, c);
    for (const strip of glyph.strips) checkStrip(strip, 20);
  }
  assert.equal(designed("€", 100), undefined);
  assert.equal(designed("T", 100).height, 100);
  assert.equal(CAP, 10);
});
test("hinge rotations preserve both crease endpoints along a strip", () => {
  for (const c of ["O", "g", "8"]) {
    for (const { panels, creases } of designed(c, 100).strips) {
      let pose = flat;
      for (const [i, joint] of creases.entries()) {
        const next = hinge(pose, joint, 0.37, i, presets.crisp);
        for (const point of joint) {
          const before = map(pose, point),
            after = map(next, point);
          assert.ok(before.every((v, j) => Math.abs(v - after[j]) < 1e-9));
        }
        pose = next;
      }
      assert.ok(panels.length > 0);
    }
  }
});
test("routes turn into strips at any angle, including reversals", () => {
  checkStrip(stripFromRoute([[0, 0], [100, 0], [100, 80], [0, 80]], 20), 20);
  checkStrip(stripFromRoute([[0, 0], [100, 0], [0, 0]], 20), 20);
  checkStrip(stripFromRoute([[0, 0], [60, 10], [120, 0]], 20), 20);
  const kept = foldable([[0, 0], [5, 0], [5, 5], [100, 5]], 20);
  assert.deepEqual(kept[0], [0, 0]);
  assert.deepEqual(kept.at(-1), [100, 5]);
});
test("skeleton routing never crashes and follows simple strokes", () => {
  const w = 60,
    h = 60;
  assert.equal(analyze(new Uint8Array(w * h), w, h).route(4).length, 0);
  const plus = new Uint8Array(w * h);
  for (let y = 10; y < 50; y++)
    for (let x = 27; x < 33; x++) plus[y * w + x] = plus[x * w + y] = 255;
  const a = analyze(plus, w, h);
  assert.ok(a.stroke > 3 && a.stroke < 9);
  const routes = a.route(a.stroke);
  assert.ok(routes.length >= 1);
  for (const r of routes) checkStrip(stripFromRoute(r, a.stroke), a.stroke);
  const disc = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (Math.hypot(x - 30, y - 30) < 24) disc[y * w + x] = 255;
  const fill = analyze(disc, w, h).route(6);
  assert.ok(fill.length >= 1 && fill[0].length > 4);
  const noise = new Uint8Array(w * h).map((_, i) => ((i * 7919) % 13 < 5 ? 255 : 0));
  for (const r of analyze(noise, w, h).route(3))
    assert.ok(r.every((p) => p.every(Number.isFinite)));
});

import { readFileSync } from "node:fs";
import {
  EM,
  STRIP,
  area,
  pieces,
  place,
  plan,
  project as projectPoint,
  traceMask,
} from "../registry/fold-ui/lib/fold-ui/origami/layout.ts";
const masks = JSON.parse(
  readFileSync(new URL("./fixtures/glyph-masks.json", import.meta.url)),
);
function glyphOf(char) {
  const designedGlyph = designed(char, EM);
  if (designedGlyph) return designedGlyph;
  const { advance, runs } = masks.glyphs[char];
  const alpha = new Uint8Array(masks.width * masks.height);
  let i = 0;
  runs.forEach((n, k) => {
    if (k % 2) alpha.fill(255, i, i + n);
    i += n;
  });
  return traceMask(alpha, advance);
}
// Drawn panel outlines of one glyph at progress t, grouped by strip.
const outlines = (layout, t, scene = presets.crisp) =>
  pieces(layout, t, scene)
    .filter(({ poly }) => area(poly) > 1e-3)
    .map(({ poly, pose, matrix }) =>
      poly.map((p) => place(matrix, projectPoint(pose, p))),
    );

test("at progress 0 every glyph is flat, horizontal strips on the baseline", () => {
  for (const text of ["ひらがな", "折り紙", "🦊", "Origami"]) {
    for (const char of [...new Intl.Segmenter().segment(text)].map((s) => s.segment)) {
      const layout = plan(glyphOf(char));
      assert.ok(layout.glyph.strips.length > 0, char);
      let covered = 0;
      for (const poly of outlines(layout, 0)) {
        for (const [x, y] of poly) {
          assert.ok(y > EM - STRIP - 1e-6 && y < EM + 1e-6, `${char} y ${y}`);
          assert.ok(x > -1e-6 && x < layout.open + 1e-6, `${char} x ${x}`);
        }
        // Side edges run along the strip: both must be horizontal.
        for (const [a, b] of [[1, 2], [3, 0]])
          assert.ok(Math.abs(poly[a][1] - poly[b][1]) < 1e-6, `${char} tilt`);
        covered += area(poly);
      }
      // Panels tile the strips exactly, so nothing overlaps: the panel area
      // adds up to the strips' combined length times their height.
      const strips = layout.placements.length;
      const span = layout.open - (strips - 1) * 12;
      assert.ok(Math.abs(covered - span * STRIP) < 1e-3 * covered, `${char} overlap`);
    }
  }
});
test("strips only turn and travel once progress leaves 0", () => {
  const layout = plan(glyphOf("ひ"));
  const start = outlines(layout, 0);
  assert.deepEqual(outlines(layout, 1e-9), start);
  const folded = outlines(layout, 1);
  const letter = layout.glyph.strips.flatMap((s) =>
    s.panels.filter((p) => area(p) > 1e-3),
  );
  assert.equal(folded.length, letter.length);
  for (const poly of folded)
    assert.ok(
      letter.some((q) =>
        q.every((p, i) => Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1]) < 1e-6),
      ),
    );
});
