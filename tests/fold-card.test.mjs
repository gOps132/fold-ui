import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cleanup, pointer, React, render, setReducedMotion } from "./helpers/dom.mjs";

const { FoldCard } = await import("@/registry/fold-ui/fold-card/fold-card");
const h = React.createElement;

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const card = async () => {
  const box = await render(h(FoldCard, { title: "Kozo", front: "front", back: "back" }));
  const el = box.querySelector('[data-fold-component="card"]');
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 });
  return { el, leaf: box.querySelector("[data-fold-tilt]") };
};
const at = { pointerType: "mouse", clientX: 200, clientY: 0, bubbles: true };

test("a card leans toward the mouse and lies flat again when it leaves", async () => {
  const { el, leaf } = await card();
  await pointer(el, "pointermove", at);
  assert.equal(leaf.style.transform, "perspective(1100px) rotateX(4.50deg) rotateY(5.50deg)");
  await pointer(el, "pointerout", at);
  assert.equal(leaf.style.transform, "");
});

test("a card does not lean under a finger or under reduced motion", async () => {
  const touch = await card();
  await pointer(touch.el, "pointermove", { ...at, pointerType: "touch" });
  assert.equal(touch.leaf.style.transform, "");
  await cleanup();
  setReducedMotion(true);
  const still = await card();
  await pointer(still.el, "pointermove", at);
  assert.equal(still.leaf.style.transform, "");
});
