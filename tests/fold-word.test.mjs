import assert from "node:assert/strict";
import { test } from "node:test";

const { offersUnfold } = await import("@/lib/fold-word");

// The button offers to unfold paper that is folded or on its way there.
const at = (progress, extra) => ({ progress, max: 1, animating: true, ...extra });

test("paper at either end offers the other one", () => {
  assert.equal(offersUnfold(at(1, { animating: false }), undefined, false), true);
  assert.equal(offersUnfold(at(0, { animating: false }), undefined, true), false);
  // A spring runs a little past the end and comes back.
  assert.equal(offersUnfold(at(1.001), 1.004, true), true);
});

test("paper on the move offers to go back", () => {
  assert.equal(offersUnfold(at(0.4), 0.3, false), true);
  assert.equal(offersUnfold(at(0.6), 0.7, true), false);
  assert.equal(offersUnfold(at(0.6), 0.6, true), true);
});

test("a chain resting at a middle stop offers to fold on", () => {
  assert.equal(offersUnfold(at(1, { max: 2, animating: false }), 1, true), false);
  assert.equal(offersUnfold(at(2, { max: 2, animating: false }), 1.9, false), true);
});
