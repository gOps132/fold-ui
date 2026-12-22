/**
 * Slice 1 of docs/uncut-solver.md: decomposition report (analysis only).
 * Seam: decompose(svgMarkup) -> islands, holes, skeleton graph, radius, solver class.
 * Expected values are counted from the path data, not from the code under test.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decompose } from "../registry/fold-ui/lib/fold-ui/origami/decompose.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";

// [islands, holes, solver class]
const EXPECT = {
  heart: [1, 0, "solid"],
  apple: [2, 0, "composite"],
  "letter-a": [1, 1, "band"],
  meta: [1, 2, "band"],
  ring: [1, 1, "band"],
  star: [1, 0, "solid"],
  arrow: [1, 0, "band"],
  "two-islands": [2, 0, "composite"],
};

for (const [name, [islands, holes, solver]] of Object.entries(EXPECT)) {
  test(`decompose(${name}): ${islands} island(s), ${holes} hole(s), solver ${solver}`, () => {
    const d = decompose(FIX[name]);
    assert.equal(d.islandCount, islands);
    assert.equal(d.holeCount, holes);
    assert.equal(d.islands.length, islands);
    assert.equal(d.solver, solver);
  });
}

// Skeleton graph of band islands: nodes/ends/junctions/cycles counted by hand.
const SKELETON = {
  ring: { ends: 0, junctions: 0, cycles: 1 },
  meta: { ends: 0, junctions: 1, cycles: 2 }, // one crossing node of degree 4
  arrow: { ends: 3, junctions: 1, cycles: 0 }, // shaft tail + 2 chevron tips, one junction
};
for (const [name, want] of Object.entries(SKELETON)) {
  test(`decompose(${name}): skeleton ends/junctions/cycles`, () => {
    const s = decompose(FIX[name]).islands[0].skeleton;
    assert.equal(s.ends, want.ends);
    assert.equal(s.junctions, want.junctions);
    assert.equal(s.cycles, want.cycles);
  });
}

test("band radius: a uniform ring reads as steady width, long and thin, width / length = stroke / circumference", () => {
  const i = decompose(FIX.ring).islands[0];
  assert.ok(i.width.cv < 0.15, `width cv ${i.width.cv}`);
  assert.ok(i.aspect > 10, `aspect ${i.aspect}`);
  // stroke 12 on a circle of radius 38: 12 / (2 pi 38) = 0.0503. Units cancel, so this is scale free.
  const ratio = i.width.median / i.skeleton.length;
  assert.ok(Math.abs(ratio - 12 / (2 * Math.PI * 38)) < 0.006, `ratio ${ratio}`);
});

test("pinches: diamonds that touch at a point count, two circles do not", () => {
  const diamonds = `<svg viewBox="0 0 100 100"><path d="M10 50L30 25L50 50L30 75Z M50 50L70 25L90 50L70 75Z"/></svg>`;
  assert.equal(decompose(diamonds).pinches, 1);
  assert.equal(decompose(FIX["two-islands"]).pinches, 0);
});

test("empty or unreadable markup returns an empty report with a warning, never throws", () => {
  const d = decompose("");
  assert.equal(d.islandCount, 0);
  assert.equal(d.solver, "none");
  assert.ok(d.warnings.length > 0);
});
