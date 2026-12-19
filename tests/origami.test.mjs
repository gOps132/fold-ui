import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OrigamiEngine,
  presets,
  schema,
  validate,
  route,
} from "../lib/origami/engine.ts";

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
import { flat, hinge, joints, map, paths } from "../lib/origami/geometry.ts";
test("mitered loops close, and compound rotations preserve both hinge endpoints", () => {
  for (const letter of ["O", "D"]) {
    const chain = joints(paths[letter], 22);
    assert.deepEqual(chain[0], chain.at(-1));
    let pose = flat;
    for (const [i, joint] of chain.entries()) {
      const next = hinge(pose, joint, 0.37, i, presets.crisp);
      for (const point of joint) {
        const before = map(pose, point),
          after = map(next, point);
        assert.ok(before.every((v, j) => Math.abs(v - after[j]) < 1e-9));
      }
      pose = next;
    }
  }
});
