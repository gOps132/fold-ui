import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const { FoldToggle } = await import("@/registry/fold-ui/fold-toggle/fold-toggle");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

test("toggles aria-pressed and data-state in uncontrolled mode and turns the two-sided sheet", async () => {
  const seen = [];
  const box = await render(
    h(FoldToggle, { defaultPressed: false, onPressedChange: (v) => seen.push(v) }, "Deckle edge"),
  );
  const btn = box.querySelector("button");
  const sheet = box.querySelector(".fold-toggle-sheet");
  assert.equal(btn.getAttribute("type"), "button");
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(btn.getAttribute("data-state"), "off");
  assert.equal(sheet.getAttribute("aria-hidden"), "true");

  await click(btn);
  assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.equal(btn.getAttribute("data-state"), "on");
  assert.deepEqual(seen, [true]);

  await wait(700);
  assert.equal(sheet.style.transform, "rotateX(180deg)");

  await click(btn);
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.deepEqual(seen, [true, false]);
  await wait(700);
  assert.equal(sheet.style.transform, "rotateX(0deg)");
});

test("supports controlled pressed state and reversing mid-fold", async () => {
  let set;
  function Controlled() {
    const [pressed, setPressed] = React.useState(false);
    set = setPressed;
    return h(
      FoldToggle,
      { pressed, onPressedChange: setPressed, variant: "outline", size: "lg" },
      "Watermark",
    );
  }
  const box = await render(h(Controlled));
  const btn = box.querySelector("button");
  const sheet = box.querySelector(".fold-toggle-sheet");
  assert.equal(btn.getAttribute("data-variant"), "outline");
  assert.equal(btn.getAttribute("data-size"), "lg");

  await click(btn);
  await wait(45);
  // Interrupt halfway through the turn
  await React.act(async () => set(false));
  await wait(700);
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(sheet.style.transform, "rotateX(0deg)");
});

test("respects disabled state and forwards ref and className", async () => {
  const ref = React.createRef();
  const seen = [];
  const box = await render(
    h(
      FoldToggle,
      { ref, disabled: true, className: "my-toggle", onPressedChange: (v) => seen.push(v) },
      "Unbleached",
    ),
  );
  const btn = box.querySelector("button");
  assert.equal(ref.current, btn);
  assert.ok(btn.className.includes("my-toggle"));
  assert.equal(btn.disabled, true);
  await click(btn);
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.deepEqual(seen, []);
});

test("cross-fades faces without 3D rotation when reduced motion is enabled", async () => {
  setReducedMotion(true);
  const box = await render(h(FoldToggle, { defaultPressed: false }, "Folded"));
  const btn = box.querySelector("button");
  const sheet = box.querySelector(".fold-toggle-sheet");
  const front = box.querySelector(".fold-toggle-front");
  const back = box.querySelector(".fold-toggle-back");
  assert.equal(sheet.getAttribute("data-reduced"), "true");

  await click(btn);
  await wait(350);
  assert.equal(sheet.style.transform, "");
  assert.equal(front.style.opacity, "0");
  assert.equal(back.style.opacity, "1");
});
