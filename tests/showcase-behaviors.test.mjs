import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDialogOriginOffset,
  resolveDialogLayerDepth,
} from "../registry/fold-ui/lib/fold-ui/fold-motion.ts";
import {
  createWordTransition,
  isSingleEmoji,
  normalizeShowcaseWord,
} from "../app/foundation/showcase-word.ts";
import {
  buildActiveChainTargets,
  createChainScrollController,
  selectRestingStop,
} from "../app/foundation/chain-scroll.ts";
import {
  createInitialDispatchState,
  validateDispatchForm,
  submitDispatchOrder,
} from "../app/foundation/dispatch-state.ts";
import {
  DEFAULT_FIGURE_STYLE,
  FIGURE_PALETTES,
  FIGURE_TILT_RANGE,
  FIGURE_TURN_RANGE,
  buildFigureCssVars,
  buildFigureStyleSnippet,
  parseFigureStyleSnippet,
} from "../app/foundation/style-snippet.ts";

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

// ---------------------------------------------------------------------------
// Checkpoint 2 — A5: Single-emoji detection for full band-height sizing
// ---------------------------------------------------------------------------
test("isSingleEmoji detects single pictographic emoji vs words or multi-emoji", () => {
  for (const glyph of ["🦊", "🌸", "🍙", "🎏", "🐢", "🎉"]) {
    assert.equal(isSingleEmoji(glyph), true, `expected single emoji for ${glyph}`);
  }
  assert.equal(isSingleEmoji("FOLD"), false);
  assert.equal(isSingleEmoji("🦊🌸"), false);
  assert.equal(isSingleEmoji(""), false);
  assert.equal(isSingleEmoji("A"), false);
});

// ---------------------------------------------------------------------------
// Checkpoint 2 — A1/A2: Scroll-fold resting stops & animated progress
// ---------------------------------------------------------------------------
test("buildActiveChainTargets skips unsolved shapes instead of inserting duplicate squares", () => {
  const sq = "square";
  const mid = (flags) => [
    { target: "fox", solved: flags[0] },
    { target: "second", solved: flags[1] },
    { target: "onigiri", solved: flags[2] },
  ];

  assert.deepEqual(buildActiveChainTargets(sq, mid([false, false, false])), ["square"]);
  assert.deepEqual(buildActiveChainTargets(sq, mid([true, false, false])), ["square", "fox", "square"]);
  assert.deepEqual(buildActiveChainTargets(sq, mid([true, true, false])), ["square", "fox", "second", "square"]);
  assert.deepEqual(buildActiveChainTargets(sq, mid([true, true, true])), [
    "square",
    "fox",
    "second",
    "onigiri",
    "square",
  ]);
  // Out-of-order solve still skips unsolved shape cleanly without duplicate adjacent squares
  assert.deepEqual(buildActiveChainTargets(sq, mid([true, false, true])), [
    "square",
    "fox",
    "onigiri",
    "square",
  ]);
});

test("selectRestingStop assigns equal track bands to each resting shape", () => {
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 25; i++) {
    const u = i / 24;
    const stop = selectRestingStop(u, 5);
    assert.ok(stop >= 0 && stop <= 4);
    counts[stop] += 1;
  }
  // Every shape owns ~20% of the track
  assert.deepEqual(counts, [5, 5, 5, 5, 5]);
  assert.equal(selectRestingStop(0, 5), 0);
  assert.equal(selectRestingStop(1, 5), 4);
  assert.equal(selectRestingStop(0.5, 1), 0);
});

test("chain scroll controller animates over 1.2-1.6s, rushes through the narrow strip, reverses smoothly, and always settles on an integer shape", () => {
  const ctrl = createChainScrollController(0);

  // Crossing boundary 0 -> 1 starts timed fold
  ctrl.setTarget(1, 0, false);
  const dur = ctrl.durationMs();
  assert.ok(dur >= 1200 && dur <= 1600, `expected 1200..1600ms, got ${dur}`);

  // Sample across the transition and measure time spent inside the narrow strip [0.3, 0.7]
  let stripSamples = 0;
  const totalSamples = 100;
  for (let i = 0; i <= totalSamples; i++) {
    const t = (dur * i) / totalSamples;
    const p = ctrl.sample(t);
    if (p > 0.3 && p < 0.7) stripSamples += 1;
  }
  const stripShare = stripSamples / totalSamples;
  assert.ok(
    stripShare < 0.35,
    `expected narrow strip [0.3..0.7] to take < 35% of transition time, got ${(stripShare * 100).toFixed(1)}%`,
  );

  // Settled cleanly at exact integer 1
  assert.equal(ctrl.sample(dur + 50), 1);
  assert.equal(ctrl.isAnimating(), false);

  // Forward to 2, then reverse mid-flight back to 1 with ZERO jump
  ctrl.setTarget(2, 2000, false);
  const midVal = ctrl.sample(2550);
  assert.ok(midVal > 1.05 && midVal < 1.95, `expected mid-flight value, got ${midVal}`);

  ctrl.setTarget(1, 2550, false);
  const rightAfterReverse = ctrl.sample(2550);
  assert.ok(
    Math.abs(rightAfterReverse - midVal) < 1e-6,
    `reversal must continue from current position with no jump (${midVal} vs ${rightAfterReverse})`,
  );
  // Moves downward toward 1 and settles cleanly at exact integer 1
  const laterVal = ctrl.sample(2550 + 300);
  assert.ok(laterVal < midVal, `expected reverse motion downward (${laterVal} < ${midVal})`);
  assert.equal(ctrl.sample(2550 + 2000), 1);
  assert.equal(ctrl.isAnimating(), false);

  // Fast scroll jump 1 -> 4 starts seamlessly from 1 and settles within 1.6s
  ctrl.setTarget(4, 5000, false);
  assert.equal(ctrl.sample(5000), 1);
  assert.ok(ctrl.durationMs() <= 1600, `fast scroll jump must settle quickly, got ${ctrl.durationMs()}ms`);
  assert.equal(ctrl.sample(5000 + 1650), 4);
  assert.equal(Number.isInteger(ctrl.sample(5000 + 1650)), true);

  // Reduced motion jumps straight to target with no strip animation
  ctrl.setTarget(2, 7000, true);
  assert.equal(ctrl.sample(7000), 2);
  assert.equal(ctrl.isAnimating(), false);
});

// ---------------------------------------------------------------------------
// Checkpoint 2 — Moment 4: Sample Dispatch workflow state & validation
// ---------------------------------------------------------------------------
test("Moment 4 dispatch workflow validates inputs and produces a complete paper dispatch order", () => {
  const initial = createInitialDispatchState();
  assert.equal(initial.stockId, "kozo");
  assert.equal(initial.formatId, "a4-folio");

  // Empty fields return clear field errors
  const errs = validateDispatchForm({ recipient: "  ", address: "" });
  assert.ok(errs.recipient && errs.recipient.length > 0);
  assert.ok(errs.address && errs.address.length > 0);

  // Valid form completes the dispatch order cleanly
  const validErrs = validateDispatchForm({
    recipient: "Hana Mori",
    address: "4-12 Kamiyama, Kyoto",
  });
  assert.equal(validErrs.recipient, undefined);
  assert.equal(validErrs.address, undefined);

  const order = submitDispatchOrder({
    stockId: "mitsumata",
    formatId: "letter-trifold",
    recipient: "Hana Mori",
    address: "4-12 Kamiyama, Kyoto",
  });
  assert.equal(order.stockId, "mitsumata");
  assert.equal(order.formatId, "letter-trifold");
  assert.equal(order.recipient, "Hana Mori");
  assert.ok(order.referenceCode.startsWith("OTK-"));
});

// ---------------------------------------------------------------------------
// Checkpoint 2 — Moment 5: Copied CSS & props reproduce exact folded heart state
// ---------------------------------------------------------------------------
test("Moment 5 copied CSS and props reproduce the exact styled folded heart state", () => {
  assert.ok(
    Math.abs(DEFAULT_FIGURE_STYLE.turn) <= 10,
    `expected subtle default turn, got ${DEFAULT_FIGURE_STYLE.turn}`,
  );
  assert.ok(
    DEFAULT_FIGURE_STYLE.tilt >= FIGURE_TILT_RANGE.min &&
      DEFAULT_FIGURE_STYLE.tilt <= FIGURE_TILT_RANGE.max,
  );
  assert.ok(
    DEFAULT_FIGURE_STYLE.turn >= FIGURE_TURN_RANGE.min &&
      DEFAULT_FIGURE_STYLE.turn <= FIGURE_TURN_RANGE.max,
  );

  const config = {
    paletteId: FIGURE_PALETTES[2].id,
    shading: 0.64,
    grain: 0.12,
    lines: false,
    tilt: 24,
    turn: -18,
  };

  const cssVars = buildFigureCssVars(config);
  const snippet = buildFigureStyleSnippet(config);
  const parsed = parseFigureStyleSnippet(snippet);

  assert.ok(snippet.includes(".folded-heart {"));
  assert.ok(snippet.includes('textTarget("❤️", "Heart"'));
  assert.ok(snippet.includes('label="Styled folded heart"'));
  assert.equal(parsed.cssVars["--fold-face"], cssVars["--fold-face"]);
  assert.equal(parsed.cssVars["--fold-back"], cssVars["--fold-back"]);
  assert.equal(parsed.cssVars["--fold-shading"], cssVars["--fold-shading"]);
  assert.equal(parsed.cssVars["--fold-grain"], cssVars["--fold-grain"]);
  assert.equal(parsed.cssVars["--fold-lines"], cssVars["--fold-lines"]);
  assert.deepEqual(parsed.view, { tilt: 24, turn: -18 });

  // Extreme tilt/turn clamp cleanly inside recognisable ranges
  const clamped = parseFigureStyleSnippet(
    buildFigureStyleSnippet({ ...config, tilt: 90, turn: -90 }),
  );
  assert.deepEqual(clamped.view, {
    tilt: FIGURE_TILT_RANGE.max,
    turn: FIGURE_TURN_RANGE.min,
  });
});
