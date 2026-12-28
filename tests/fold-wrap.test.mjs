import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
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
