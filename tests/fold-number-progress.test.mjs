import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, key, blur, focus, pointer, render, setReducedMotion, wait, React, window } from "./helpers/dom.mjs";
const { FoldNumber } = await import("@/registry/fold-ui/fold-number/fold-number");
const { FoldProgress } = await import("@/registry/fold-ui/fold-progress/fold-progress");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;
const field = (box) => box.querySelector("input[type=number]");
const button = (box, name) => box.querySelector(`button[aria-label="${name}"]`);

// React tracks the value of an input, so typing has to go through the native setter.
const type = async (input, text) => {
  await React.act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
};

test("number buttons move by one step and stop at the limits", async () => {
  const seen = [];
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2, min: 1, max: 3, onValueChange: (v) => seen.push(v) }));
  await click(button(box, "Increase Seats"));
  assert.equal(field(box).value, "3");
  assert.equal(button(box, "Increase Seats").disabled, true);
  await click(button(box, "Decrease Seats"));
  await click(button(box, "Decrease Seats"));
  assert.equal(field(box).value, "1");
  assert.equal(button(box, "Decrease Seats").disabled, true);
  assert.deepEqual(seen, [3, 2, 1]);
});

test("number keys: arrows step, Page keys step ten times, Home and End go to the limits", async () => {
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 50, min: 0, max: 99, step: 2 }));
  const input = field(box);
  const press = async (k) => { await key(input, k); return input.value; };
  assert.equal(await press("ArrowUp"), "52");
  assert.equal(await press("ArrowDown"), "50");
  assert.equal(await press("PageUp"), "70");
  assert.equal(await press("PageDown"), "50");
  assert.equal(await press("End"), "99");
  assert.equal(await press("Home"), "0");
});

test("a typed number is kept inside the limits when the field is left", async () => {
  const seen = [];
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2, min: 1, max: 8, onValueChange: (v) => seen.push(v) }));
  await focus(field(box));
  await type(field(box), "40");
  assert.deepEqual(seen, []);
  await blur(field(box));
  assert.equal(field(box).value, "8");
  assert.deepEqual(seen, [8]);
});

test("decimal steps do not drift, and a controlled number follows its prop", async () => {
  const seen = [];
  const box = await render(h(FoldNumber, { label: "Weight", value: 0.2, step: 0.1, onValueChange: (v) => seen.push(v) }));
  await click(button(box, "Increase Weight"));
  assert.deepEqual(seen, [0.3]);
  assert.equal(field(box).value, "0.2");
});

test("the paper copies of a turning number are hidden, and then removed", async () => {
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2 }));
  await click(button(box, "Increase Seats"));
  const turning = box.querySelector("[data-fold-turning]");
  assert.ok(turning);
  assert.equal(turning.getAttribute("aria-hidden"), "true");
  assert.ok(turning.hasAttribute("inert"));
  assert.equal(box.querySelectorAll("input[type=number]").length, 1);
  await wait(500);
  assert.equal(box.querySelector("[data-fold-turning]"), null);
});

test("a turning number only cross-fades under reduced motion", async () => {
  setReducedMotion(true);
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2 }));
  await click(button(box, "Increase Seats"));
  assert.doesNotMatch(box.innerHTML, /rotate/);
  await wait(250);
  assert.equal(box.querySelector("[data-fold-turning]"), null);
});

test("progress reports its value, and clamps it", async () => {
  const box = await render(h(FoldProgress, { label: "Upload", value: 140, max: 120, showValue: true }));
  const bar = box.querySelector('[role="progressbar"]');
  assert.equal(bar.getAttribute("aria-valuenow"), "120");
  assert.equal(bar.getAttribute("aria-valuemin"), "0");
  assert.equal(bar.getAttribute("aria-valuemax"), "120");
  assert.equal(bar.getAttribute("aria-valuetext"), "100%");
  assert.equal(window.document.getElementById(bar.getAttribute("aria-labelledby")).textContent, "Upload");
});

test("progress turns one part per share of the value, and hides the parts", async () => {
  const box = await render(h(FoldProgress, { label: "Upload", value: 50, parts: 8 }));
  const parts = [...box.querySelectorAll("[data-fold-part]")];
  assert.equal(parts.length, 8);
  assert.equal(parts.filter((p) => p.dataset.foldPart === "on").length, 4);
  for (const p of parts) assert.ok(p.closest('[aria-hidden="true"]'));
});

test("the filled parts lie flat and the rest wait folded at the end of them", async () => {
  const box = await render(h(FoldProgress, { label: "Upload", value: 50, parts: 8 }));
  const turns = [...box.querySelectorAll("[data-fold-part]")].map((p) => Math.abs(Number(p.style.transform.match(/rotateY\((.+?)deg\)/)[1])));
  assert.equal(turns[0], 0);
  assert.equal(turns[7], 84);
});

test("progress parts do not turn under reduced motion", async () => {
  setReducedMotion(true);
  const box = await render(h(FoldProgress, { label: "Upload", value: 50 }));
  assert.doesNotMatch(box.innerHTML, /rotate/);
  assert.match(box.innerHTML, /opacity 180ms/);
});

test("pointing at a step button lifts a flap toward that number without changing it", async () => {
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2 }));
  const more = button(box, "Increase Seats");
  await pointer(more, "pointerover", { pointerType: "mouse" });
  const flap = box.querySelector("[data-fold-turning]");
  assert.equal(flap.textContent, "23");
  assert.equal(field(box).value, "2");
  await pointer(more, "pointerout", { pointerType: "mouse" });
  await wait(600);
  assert.equal(box.querySelector("[data-fold-turning]"), null);
});

test("a number says its new value out loud", async () => {
  const box = await render(h(FoldNumber, { label: "Seats", defaultValue: 2 }));
  await click(button(box, "Increase Seats"));
  assert.equal(box.querySelector('[role="status"]').textContent, "3");
});
