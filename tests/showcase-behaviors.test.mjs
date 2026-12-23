import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDialogOriginOffset,
  resolveDialogLayerDepth,
} from "../registry/fold-ui/lib/fold-ui/fold-motion.ts";
import {
  createWordTransition,
  normalizeShowcaseWord,
} from "../app/foundation/showcase-word.ts";

test("FoldDialog layer depth stays above parent while closing until settled", () => {
  // Dialog 1 opens at stack depth 0 -> z-index layer 0
  const d1Open = resolveDialogLayerDepth({ open: true, liveDepth: 0, latchedDepth: 0 });
  assert.equal(d1Open, 0);

  // Dialog 2 opens above Dialog 1 at stack depth 1 -> z-index layer 1
  const d2Open = resolveDialogLayerDepth({ open: true, liveDepth: 1, latchedDepth: 0 });
  assert.equal(d2Open, 1);

  // Dialog 2 begins closing: removed from LIFO stack (liveDepth = -1),
  // but must keep latchedDepth = 1 so it stays above Dialog 1 (depth 0) during close.
  const d2Closing = resolveDialogLayerDepth({ open: false, liveDepth: -1, latchedDepth: 1 });
  assert.equal(d2Closing, 1);
  assert.ok(50 + d2Closing > 50 + d1Open, "closing nested dialog stays above parent");

  // After closing animation settles, latchedDepth resets to 0.
  const d2Settled = resolveDialogLayerDepth({ open: false, liveDepth: -1, latchedDepth: 0 });
  assert.equal(d2Settled, 0);
});

test("computeDialogOriginOffset computes exact trigger-to-center delta", () => {
  const offset = computeDialogOriginOffset(
    { left: 100, top: 500, width: 400, height: 200 },
    { width: 1440, height: 900 },
  );
  // Trigger center: (300, 600), viewport center: (720, 450) -> offset (-420, +150)
  assert.equal(offset.dx, -420);
  assert.equal(offset.dy, 150);

  // Null origin rect yields zero offset
  const none = computeDialogOriginOffset(null, { width: 1440, height: 900 });
  assert.deepEqual(none, { dx: 0, dy: 0 });
});

test("normalizeShowcaseWord enforces grapheme length limit without splitting emoji", () => {
  assert.equal(normalizeShowcaseWord("FOLD", 8), "FOLD");
  assert.equal(normalizeShowcaseWord("ORIGAMIFOLDING", 8), "ORIGAMIF");
  // Emoji (surrogate pairs) count as 1 grapheme each and are never split into broken UTF-16
  assert.equal(normalizeShowcaseWord("🦊🌸🍙🎏🐢🎉🦊🌸🍙", 8), "🦊🌸🍙🎏🐢🎉🦊🌸");
  assert.equal(normalizeShowcaseWord("   ", 8), "");
  assert.equal(normalizeShowcaseWord("", 8), "");
});

test("word transition unfolds current word before folding a newly typed word or emoji", () => {
  const tr = createWordTransition("FOLD");
  assert.equal(tr.state().shown, "FOLD");
  assert.equal(tr.state().goal, 1);

  // Pick an emoji while folded (progress = 1)
  const step1 = tr.request("🦊", 1);
  assert.equal(step1.action, "unfold");
  assert.equal(step1.shown, "FOLD");
  assert.equal(step1.pending, "🦊");

  // Still mid-unfold (progress = 0.5): keep unfolding
  const mid = tr.tick(0.5);
  assert.equal(mid.action, "none");
  assert.equal(mid.shown, "FOLD");

  // Reaches flat strip (progress = 0.04): swap to emoji and fold in
  const swap = tr.tick(0.04);
  assert.equal(swap.action, "swap-and-fold");
  assert.equal(swap.shown, "🦊");
  assert.equal(swap.pending, null);
  assert.equal(swap.goal, 1);
});

test("word transition handles fast typing without stale intermediate results", () => {
  const tr = createWordTransition("FOLD");

  // Rapid typing while unfolding
  tr.request("P", 1);
  tr.request("PA", 0.7);
  tr.request("PAP", 0.45);
  tr.request("PAPE", 0.2);
  tr.request("PAPER", 0.12);

  // Only the final word swaps in when flat
  const swap = tr.tick(0.03);
  assert.equal(swap.action, "swap-and-fold");
  assert.equal(swap.shown, "PAPER");
  assert.equal(swap.pending, null);
});

test("word transition handles repeated picks without flicker or redundant unfold", () => {
  const tr = createWordTransition("🦊");

  // Already folded at 🦊: picking 🦊 again is a clean no-op
  const repeat = tr.request("🦊", 1);
  assert.equal(repeat.action, "none");
  assert.equal(repeat.shown, "🦊");

  // If currently unfolded at 0, picking 🦊 folds it back up cleanly
  const refold = tr.request("🦊", 0);
  assert.equal(refold.action, "fold");
  assert.equal(refold.shown, "🦊");
});

test("word transition handles empty input cleanly by unfolding flat without clearing valid glyph", () => {
  const tr = createWordTransition("FOLD");

  const empty = tr.request("", 1);
  assert.equal(empty.action, "unfold");
  assert.equal(empty.shown, "FOLD");
  assert.equal(empty.empty, true);

  // When flat, stays flat without swapping to empty string
  const flat = tr.tick(0.02);
  assert.equal(flat.action, "none");
  assert.equal(flat.shown, "FOLD");
  assert.equal(flat.empty, true);

  // Typing a new word while already flat swaps and folds immediately
  const next = tr.request("HI", 0.01);
  assert.equal(next.action, "swap-and-fold");
  assert.equal(next.shown, "HI");
  assert.equal(next.empty, false);
});

test("word transition interrupts mid-fold when a newer pick arrives", () => {
  const tr = createWordTransition("FOLD");
  tr.request("🦊", 1);
  tr.tick(0.02); // Now folding in 🦊

  // Halfway through folding 🦊 (progress = 0.45), user clicks 🌸
  const interrupt = tr.request("🌸", 0.45);
  assert.equal(interrupt.action, "unfold");
  assert.equal(interrupt.shown, "🦊");
  assert.equal(interrupt.pending, "🌸");

  const swap = tr.tick(0.03);
  assert.equal(swap.action, "swap-and-fold");
  assert.equal(swap.shown, "🌸");
});
