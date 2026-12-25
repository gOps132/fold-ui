import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldDialog } = await import("@/registry/fold-ui/fold-dialog/fold-dialog");

afterEach(cleanup);
const h = React.createElement;

/** A dialog whose form swaps to a thank-you, moving initial focus elsewhere. */
function Order() {
  const [sent, setSent] = React.useState(false);
  const field = React.useRef(null);
  return h(
    FoldDialog,
    { title: "Order samples", trigger: h("button", { id: "open" }, "Open"), initialFocusRef: sent ? undefined : field },
    sent
      ? h("p", null, "Sent")
      : h("form", { onSubmit: (e) => { e.preventDefault(); setSent(true); } }, h("input", { ref: field }), h("button", { id: "send" }, "Send")),
  );
}

test("submitting a form inside the dialog then pressing Escape returns focus to the trigger", async () => {
  await render(h(Order));
  const trigger = document.getElementById("open");
  await focus(trigger);
  await click(trigger);
  await wait(40);
  await focus(document.getElementById("send"));
  await click(document.getElementById("send"));
  await wait(40);
  await key(document.activeElement, "Escape");
  await wait(40);
  assertFocus(trigger);
});

const letter = () =>
  h(FoldDialog, {
    title: "Order samples",
    trigger: h("button", { id: "open" }, "Open"),
    actions: (close) => h("button", { id: "later", onClick: close }, "Not now"),
  }, h("p", null, "Three small sheets."));
const overlay = () => document.querySelector('[data-fold-component="dialog"]');
const flaps = () => [...overlay().querySelectorAll("[data-fold-flap]")].map((el) => el.style.transform);

test("an action in the foot of the letter closes it and returns focus to the trigger", async () => {
  await render(letter());
  const trigger = document.getElementById("open");
  await focus(trigger);
  await click(trigger);
  await wait(40);
  await click(document.getElementById("later"));
  await wait(40);
  assert.equal(overlay().dataset.state, "closed");
  assertFocus(trigger);
});

test("the letter unfolds flat and is put away again once closed", async () => {
  await render(letter());
  await click(document.getElementById("open"));
  await wait(1600);
  assert.deepEqual(flaps(), ["rotateX(0deg)", "rotateX(0deg)"]);
  assert.equal(overlay().style.visibility, "visible");
  await key(document.activeElement, "Escape");
  await wait(1600);
  assert.equal(overlay().style.visibility, "");
});

test("reduced motion opens the letter without rotating it", async () => {
  setReducedMotion(true);
  try {
    await render(letter());
    await click(document.getElementById("open"));
    await wait(40);
    assert.deepEqual(flaps(), ["", ""]);
    assert.equal(overlay().style.visibility, "visible");
  } finally {
    setReducedMotion(false);
  }
});
