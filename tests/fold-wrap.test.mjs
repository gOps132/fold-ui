import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import {
  assertFocus,
  cleanup,
  click,
  focus,
  render,
  setReducedMotion,
  wait,
  React,
} from "./helpers/dom.mjs";

const {
  FoldWrap,
  DEFAULT_WRAP_ORDER,
  clampWrapReach,
  computeWrapFrame,
} = await import("@/registry/fold-ui/fold-wrap/fold-wrap");

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});

const h = React.createElement;

function cssEscape(id) {
  return id.replace(/[^\w-]/g, "\\$&");
}

test("computeWrapFrame never has more than one flap between flat states across [0, 1]", () => {
  for (let i = 0; i <= 400; i += 1) {
    const p = i / 400;
    const frame = computeWrapFrame(p, DEFAULT_WRAP_ORDER, true);
    const moving = Object.values(frame.flaps).filter((f) => f.fold > 1e-4 && f.fold < 1 - 1e-4);
    assert.ok(
      moving.length <= 1,
      `at progress=${p}, expected <=1 moving flap, got ${moving.map((f) => f.edge).join(", ")}`,
    );
  }
});

test("computeWrapFrame closes in order, opens in reverse order, and paints moving flap on top and closed flaps in closing order", () => {
  const customOrder = ["top", "left", "right", "bottom"];
  // Sample midpoints of each of the 4 flap slots (with seal slot at [0.9, 1.0], each flap is 0.225).
  const midPoints = [0.1125, 0.3375, 0.5625, 0.7875];
  const seenClosing = [];

  for (let i = 0; i < midPoints.length; i += 1) {
    const frame = computeWrapFrame(midPoints[i], customOrder, true);
    const moving = Object.values(frame.flaps).filter((f) => f.moving);
    assert.equal(moving.length, 1);
    const active = moving[0];
    seenClosing.push(active.edge);

    // Moving flap paints strictly above every other flap.
    for (const other of Object.values(frame.flaps)) {
      if (other.edge !== active.edge) {
        assert.ok(
          active.zIndex > other.zIndex,
          `moving ${active.edge} (${active.zIndex}) must paint above ${other.edge} (${other.zIndex})`,
        );
      }
    }
    // Seal stays hidden while any flap is moving or open.
    assert.equal(frame.sealOpacity, 0);
  }
  assert.deepEqual(seenClosing, customOrder);

  // Opening reverses progress 1 -> 0, so flaps lift in reverse order after seal leaves.
  const seenOpening = [];
  for (let i = midPoints.length - 1; i >= 0; i -= 1) {
    const frame = computeWrapFrame(midPoints[i], customOrder, true);
    const moving = Object.values(frame.flaps).find((f) => f.moving);
    seenOpening.push(moving.edge);
  }
  assert.deepEqual(seenOpening, [...customOrder].reverse());

  // Closed at rest (progress = 1): flaps paint strictly in closing order and seal is visible.
  const closed = computeWrapFrame(1, customOrder, true);
  assert.equal(closed.sealOpacity, 1);
  for (let i = 1; i < customOrder.length; i += 1) {
    const prev = closed.flaps[customOrder[i - 1]];
    const curr = closed.flaps[customOrder[i]];
    assert.ok(
      curr.zIndex > prev.zIndex,
      `${curr.edge} (${curr.zIndex}) should paint above ${prev.edge} (${prev.zIndex})`,
    );
  }

  // Seal leaves before the first flap lifts (progress = 0.90 -> all 4 flaps still at fold=1, seal=0).
  const sealGone = computeWrapFrame(0.9, customOrder, true);
  assert.equal(sealGone.sealOpacity, 0);
  for (const edge of customOrder) {
    assert.equal(sealGone.flaps[edge].fold, 1);
  }
});

test("clampWrapReach clamps to [0.25, 1] with default 0.6", () => {
  assert.equal(clampWrapReach(undefined), 0.6);
  assert.equal(clampWrapReach(0.1), 0.25);
  assert.equal(clampWrapReach(1.5), 1);
  assert.equal(clampWrapReach(0.75), 0.75);
});

test("FoldWrap trigger links aria-expanded and aria-controls, pressing closed wrap opens it, and focus hands back on close", async () => {
  const box = await render(
    h(
      FoldWrap,
      {
        defaultOpen: false,
        speed: 4,
        trigger: h("button", { type: "button", id: "wrap-trigger" }, "Toggle wrap"),
        seal: h("span", { id: "wrap-seal" }, "SEAL"),
      },
      h("button", { type: "button", id: "inside-action" }, "Take dish"),
    ),
  );

  const root = box.querySelector('[data-fold-component="wrap"]');
  const trigger = box.querySelector("#wrap-trigger");
  const content = box.querySelector('[data-slot="wrap-content"]');
  const base = box.querySelector('[data-slot="wrap-base"]');
  const sealWrap = box.querySelector('[data-slot="wrap-seal"]');

  assert.ok(root);
  assert.equal(root.getAttribute("data-state"), "closed");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(box.querySelector(`#${cssEscape(trigger.getAttribute("aria-controls"))}`), content);

  // Content under closed flaps is inert and aria-hidden; seal is visible.
  assert.ok(content.hasAttribute("inert"));
  assert.equal(content.getAttribute("aria-hidden"), "true");
  assert.ok(!sealWrap.hasAttribute("inert"));

  // Away-facing side (inside) of closed flaps is inert and aria-hidden; outside is active.
  const leftInside = box.querySelector('[data-fold-flap="left"] [data-side="inside"]');
  const leftOutside = box.querySelector('[data-fold-flap="left"] [data-side="outside"]');
  assert.ok(leftInside.hasAttribute("inert"));
  assert.equal(leftInside.getAttribute("aria-hidden"), "true");
  assert.ok(!leftOutside.hasAttribute("inert"));

  // Pressing the closed wrap opens it.
  await click(base);
  assert.equal(root.getAttribute("data-state"), "open");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  await wait(350);
  // Once open at rest: content interactive, seal hidden/inert, flap transforms cleared.
  assert.ok(!content.hasAttribute("inert"));
  assert.equal(content.getAttribute("aria-hidden"), null);
  assert.ok(sealWrap.hasAttribute("inert"));
  assert.ok(leftOutside.hasAttribute("inert"));
  assert.ok(!leftInside.hasAttribute("inert"));
  for (const flap of box.querySelectorAll("[data-fold-flap]")) {
    assert.equal(flap.style.transform, "");
    assert.equal(flap.style.willChange, "");
  }

  // Focus inside, then close via trigger -> focus moves to trigger and content becomes inert.
  const insideBtn = box.querySelector("#inside-action");
  await focus(insideBtn);
  assertFocus(insideBtn);

  await click(trigger);
  assert.equal(root.getAttribute("data-state"), "closed");
  assert.ok(content.hasAttribute("inert"));
  assert.equal(content.getAttribute("aria-hidden"), "true");
  assertFocus(trigger);
});

test("FoldWrap reverses mid-fold from live progress without crossing flaps", async () => {
  const box = await render(
    h(
      FoldWrap,
      {
        defaultOpen: true,
        speed: 0.75,
        trigger: h("button", { type: "button", id: "wrap-trigger" }, "Wrap"),
      },
      h("p", null, "Contents"),
    ),
  );

  const root = box.querySelector('[data-fold-component="wrap"]');
  const trigger = box.querySelector("#wrap-trigger");

  // Start closing.
  await click(trigger);
  await wait(90);

  const midProgress = Number.parseFloat(root.dataset.foldProgress ?? "0");
  assert.ok(midProgress > 0.02 && midProgress < 0.98, `expected mid-fold progress, got ${midProgress}`);

  // At most one flap has a live 3D transform mid-fold.
  const rotatingFlaps = [...box.querySelectorAll("[data-fold-flap]")].filter(
    (el) => el.style.transform && el.style.transform !== "none",
  );
  assert.ok(rotatingFlaps.length <= 1, `expected <=1 rotating flap mid-fold, got ${rotatingFlaps.length}`);

  // Reverse back to open mid-way.
  await click(trigger);
  await wait(35);
  const afterReverse = Number.parseFloat(root.dataset.foldProgress ?? "1");
  // Did not jump to 0 or 1 immediately — smoothly reverses from live position.
  assert.ok(afterReverse < 0.99, `expected smooth reversal, got ${afterReverse}`);
  await wait(950);
  const settled = Number.parseFloat(root.dataset.foldProgress ?? "1");
  assert.ok(settled < 0.02, `expected settled open near 0, got ${settled}`);
});

test("FoldWrap reduced motion cross-fades without rotation", async () => {
  setReducedMotion(true);
  const box = await render(
    h(
      FoldWrap,
      {
        defaultOpen: false,
        trigger: h("button", { type: "button", id: "t" }, "Toggle"),
      },
      h("p", null, "Bento"),
    ),
  );

  await click(box.querySelector("#t"));
  await wait(60);
  for (const flap of box.querySelectorAll("[data-fold-flap]")) {
    assert.equal(flap.style.transform, "");
    assert.equal(flap.style.willChange, "");
  }
});

test("FoldWrap server markup matches both initial states", () => {
  const closedHtml = renderToStaticMarkup(
    h(
      FoldWrap,
      { defaultOpen: false, trigger: h("button", { type: "button" }, "Open"), seal: "Seal" },
      h("div", null, "Inside"),
    ),
  );
  const openHtml = renderToStaticMarkup(
    h(
      FoldWrap,
      { defaultOpen: true, trigger: h("button", { type: "button" }, "Close"), seal: "Seal" },
      h("div", null, "Inside"),
    ),
  );

  assert.ok(closedHtml.includes('data-state="closed"'));
  assert.ok(closedHtml.includes('aria-expanded="false"'));
  assert.ok(closedHtml.includes('aria-hidden="true"'));
  assert.ok(closedHtml.includes("inert"));

  assert.ok(openHtml.includes('data-state="open"'));
  assert.ok(openHtml.includes('aria-expanded="true"'));
});

test("FoldWrap does not paint destination state before next rAF on toggle, parent re-render, or mid-fold reversal, and leaves no transform: none at rest", async () => {
  const queued = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    queued.push({ id, fn });
    return id;
  };
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => {
    const idx = queued.findIndex((q) => q.id === id);
    if (idx >= 0) queued.splice(idx, 1);
  };

  try {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      const [tick, setTick] = React.useState(0);
      return h(
        "div",
        null,
        h("button", { type: "button", id: "rerender", onClick: () => setTick((t) => t + 1) }, `R:${tick}`),
        h(
          FoldWrap,
          {
            open,
            onOpenChange: setOpen,
            trigger: h("button", { type: "button", id: "toggle" }, open ? "Close" : "Open"),
            seal: h("span", null, "SEAL"),
          },
          h("p", null, `Parcel ${tick}`),
        ),
      );
    }

    const box = await render(h(Harness));
    const flaps = [...box.querySelectorAll("[data-fold-flap]")];
    const seal = box.querySelector('[data-slot="wrap-seal"]');
    const topOutside = box.querySelector('[data-fold-flap="top"] [data-side="outside"]');

    // Closed at rest: no transform: none left on any resting face.
    for (const flap of flaps) {
      assert.equal(flap.getAttribute("data-flap-rest"), "closed");
      assert.equal(flap.style.transform, "");
      assert.equal(flap.querySelector('[data-side="outside"]').style.transform, "");
      assert.equal(flap.querySelector('[data-side="inside"]').style.transform, "");
    }

    // Toggle closed -> open, BEFORE next rAF: flaps & seal must stay visually closed!
    await click(box.querySelector("#toggle"));
    for (const flap of flaps) {
      assert.equal(flap.getAttribute("data-flap-rest"), "closed", "flap must not jump to open rest before first rAF");
    }
    assert.equal(seal.style.visibility, "", "seal must not vanish before first rAF");
    assert.equal(topOutside.style.visibility, "", "outside face must stay visible before first rAF");

    // Advance several frames into mid-fold.
    let now = performance.now();
    for (let i = 0; i < 10; i++) {
      now += 16;
      const batch = queued.splice(0);
      for (const item of batch) item.fn(now);
    }
    const snapshot = flaps.map((f) => ({
      rest: f.getAttribute("data-flap-rest"),
      transform: f.style.transform,
      zIndex: f.style.zIndex,
    }));
    assert.ok(snapshot.some((s) => s.transform.includes("rotate")), "expected a moving flap mid-fold");

    // Parent re-render mid-fold changes nothing on screen.
    await click(box.querySelector("#rerender"));
    assert.deepEqual(
      flaps.map((f) => ({ rest: f.getAttribute("data-flap-rest"), transform: f.style.transform, zIndex: f.style.zIndex })),
      snapshot,
      "parent re-render during fold must not overwrite live styles",
    );

    // Reverse mid-fold (open -> closed), BEFORE next rAF: stays at live mid-fold snapshot.
    await click(box.querySelector("#toggle"));
    assert.deepEqual(
      flaps.map((f) => ({ rest: f.getAttribute("data-flap-rest"), transform: f.style.transform, zIndex: f.style.zIndex })),
      snapshot,
      "mid-fold reversal must not jump before next rAF",
    );

    // Also test open -> closed from flat open rest, BEFORE next rAF: stays visually open.
    await cleanup();
    function OpenHarness() {
      const [open, setOpen] = React.useState(true);
      return h(
        FoldWrap,
        {
          open,
          onOpenChange: setOpen,
          trigger: h("button", { type: "button", id: "toggle-open" }, open ? "Close" : "Open"),
          seal: h("span", null, "SEAL"),
        },
        h("p", null, "Parcel"),
      );
    }
    const openBox = await render(h(OpenHarness));
    const openFlaps = [...openBox.querySelectorAll("[data-fold-flap]")];
    const openSeal = openBox.querySelector('[data-slot="wrap-seal"]');
    const openInside = openBox.querySelector('[data-fold-flap="top"] [data-side="inside"]');
    const openOutside = openBox.querySelector('[data-fold-flap="top"] [data-side="outside"]');

    for (const flap of openFlaps) {
      assert.equal(flap.getAttribute("data-flap-rest"), "open");
    }
    await click(openBox.querySelector("#toggle-open"));
    for (const flap of openFlaps) {
      assert.equal(flap.getAttribute("data-flap-rest"), "open", "open -> closed must not jump to closed rest before first rAF");
    }
    assert.equal(openInside.style.visibility, "", "inside face must stay visible before first rAF on open -> closed");
    assert.equal(openOutside.style.visibility, "hidden", "outside face must stay hidden before first rAF on open -> closed");
    assert.equal(openSeal.style.visibility, "hidden", "seal must stay hidden before first rAF on open -> closed");
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = origCancel;
  }
});

test("FoldWrap without trigger is keyboard-operable with button semantics and does not nest children in a button", async () => {
  const box = await render(
    h(
      FoldWrap,
      { defaultOpen: false, speed: 4 },
      h("button", { type: "button", id: "inner-btn" }, "Inner action"),
    ),
  );

  const coverTrigger = box.querySelector('button[data-slot="wrap-trigger"]');
  const innerBtn = box.querySelector("#inner-btn");
  assert.ok(coverTrigger, "FoldWrap without trigger must expose a real <button> control");
  assert.ok(
    coverTrigger.getAttribute("aria-label") || coverTrigger.textContent.trim(),
    "cover trigger button must have an accessible name",
  );
  assert.equal(coverTrigger.getAttribute("aria-expanded"), "false");
  assert.ok(!coverTrigger.contains(innerBtn), "interactive children must never be nested inside the button");

  // Keyboard activation via click/Enter opens the wrap.
  await focus(coverTrigger);
  assertFocus(coverTrigger);
  await click(coverTrigger);
  assert.equal(box.querySelector('[data-fold-component="wrap"]').getAttribute("data-state"), "open");
  await wait(350);
  assert.ok(coverTrigger.hidden || coverTrigger.hasAttribute("inert"), "cover trigger must step aside when open");

  // CSS has focus-visible ring and lives outside batch: chat.
  const css = readFileSync("registry/fold-ui/lib/fold-ui/fold-foundation.css", "utf8");
  assert.match(css, /\.fold-wrap-cover-trigger:focus-visible/);
  const chatStart = css.indexOf("/* === batch: chat === */");
  const chatEnd = css.indexOf("/* === /batch: chat === */");
  const chatSlice = css.slice(chatStart, chatEnd);
  assert.ok(!chatSlice.includes(".fold-wrap"), "wrap CSS must be outside batch: chat");
  assert.ok(!chatSlice.includes(".fold-box"), "box CSS must be outside batch: chat");
});

test("FoldWrap rejects React.Fragment passed as trigger with a clear error", () => {
  assert.throws(
    () =>
      renderToStaticMarkup(
        h(
          FoldWrap,
          { trigger: h(React.Fragment, null, "Open") },
          h("div", null, "Contents"),
        ),
      ),
    /Fragment/i,
  );
});

test("FoldWrap reduced motion cross-fades without empty frame and handles mid-fade interruption from live progress", async () => {
  setReducedMotion(true);
  const queued = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    queued.push({ id, fn });
    return id;
  };
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => {
    const idx = queued.findIndex((q) => q.id === id);
    if (idx >= 0) queued.splice(idx, 1);
  };

  try {
    const box = await render(
      h(
        FoldWrap,
        {
          defaultOpen: false,
          trigger: h("button", { type: "button", id: "t" }, "Toggle"),
        },
        h("p", null, "Bento"),
      ),
    );
    const root = box.querySelector('[data-fold-component="wrap"]');
    const flaps = [...box.querySelectorAll("[data-fold-flap]")];
    const leftInside = box.querySelector('[data-fold-flap="left"] [data-side="inside"]');
    const leftOutside = box.querySelector('[data-fold-flap="left"] [data-side="outside"]');

    // Start reduced-motion fade from closed (1) -> open (0).
    await click(box.querySelector("#t"));
    let now = performance.now();
    let minCombinedOpacity = Infinity;
    for (let i = 0; i < 3; i++) {
      now += 16;
      const batch = queued.splice(0);
      for (const item of batch) item.fn(now);
      const inOp = Number.parseFloat(leftInside.style.opacity || "0");
      const outOp = Number.parseFloat(leftOutside.style.opacity || "0");
      minCombinedOpacity = Math.min(minCombinedOpacity, inOp + outOp);
      for (const flap of flaps) {
        assert.equal(flap.getAttribute("data-reduced-fade"), "true", "flap must set data-reduced-fade during cross-fade");
        assert.equal(
          flap.getAttribute("data-flap-rest"),
          null,
          "flap must remove data-flap-rest while data-reduced-fade is set",
        );
      }
    }
    assert.ok(
      minCombinedOpacity >= 0.9,
      `reduced-motion cross-fade must never show an empty frame; min combined opacity was ${minCombinedOpacity}`,
    );

    const midP = Number.parseFloat(root.dataset.foldProgress);
    const midInOp = Number.parseFloat(leftInside.style.opacity);
    const midOutOp = Number.parseFloat(leftOutside.style.opacity);
    assert.ok(midP > 0.15 && midP < 0.85, `expected mid-fade progress, got ${midP}`);

    // Interrupt mid-fade back toward closed (1): must continue from live opacity without jumping.
    await click(box.querySelector("#t"));
    now += 16;
    let batch = queued.splice(0);
    for (const item of batch) item.fn(now);
    const afterInterrupt = Number.parseFloat(root.dataset.foldProgress);
    const afterInOp = Number.parseFloat(leftInside.style.opacity);
    const afterOutOp = Number.parseFloat(leftOutside.style.opacity);
    assert.ok(
      Math.abs(afterInterrupt - midP) < 0.25 && afterInterrupt > midP,
      `interrupted fade must reverse smoothly from ${midP}, got ${afterInterrupt}`,
    );
    assert.ok(
      Math.abs(afterOutOp - midOutOp) < 0.25 && afterOutOp > midOutOp,
      `outside opacity must continue from ${midOutOp}, got ${afterOutOp}`,
    );
    assert.ok(
      Math.abs(afterInOp - midInOp) < 0.25 && afterInOp < midInOp,
      `inside opacity must continue from ${midInOp}, got ${afterInOp}`,
    );

    // Advance until settled at closed: data-reduced-fade must clear and data-flap-rest must return.
    for (let i = 0; i < 30; i++) {
      now += 16;
      batch = queued.splice(0);
      for (const item of batch) item.fn(now);
    }
    for (const flap of flaps) {
      assert.equal(flap.getAttribute("data-reduced-fade"), null, "data-reduced-fade must clear on settle");
      assert.equal(flap.getAttribute("data-flap-rest"), "closed", "data-flap-rest must return on settle");
    }

    // CSS rule for reduced-fade container must not be outranked by [data-fold-flap][data-flap-rest] rules.
    const css = readFileSync("registry/fold-ui/lib/fold-ui/fold-foundation.css", "utf8");
    assert.match(
      css,
      /\.fold-wrap-flap\[data-fold-flap\]\[data-reduced-fade="true"\]/,
      "reduced-fade flap container rule must match at (0,3,0) specificity",
    );
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = origCancel;
  }
});
