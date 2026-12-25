import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, blur, cleanup, click, focus, key, pointer, render, setReducedMotion, wait, React, window } from "./helpers/dom.mjs";
const { FoldTooltip } = await import("@/registry/fold-ui/fold-tooltip/fold-tooltip");
const { FoldToast } = await import("@/registry/fold-ui/fold-toast/fold-toast");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

const tip = async (props) => {
  const box = await render(h(FoldTooltip, { content: "Saves a copy", ...props }, h("button", { type: "button" }, "Save")));
  const button = box.querySelector("button");
  const panel = window.document.getElementById(button.getAttribute("aria-describedby"));
  return { box, button, panel };
};

test("a tooltip describes its control, and is hidden until asked for", async () => {
  const { panel } = await tip();
  assert.equal(panel.getAttribute("role"), "tooltip");
  assert.equal(panel.textContent, "Saves a copy");
  assert.ok(panel.closest("[hidden]"));
});

test("focus shows the tooltip, Escape dismisses it without moving focus, blur hides it", async () => {
  const { button, panel } = await tip();
  await focus(button);
  assert.equal(panel.closest("[hidden]"), null);
  await key(button, "Escape");
  assert.ok(panel.closest("[hidden]"));
  assertFocus(button);
  await blur(button);
  await focus(button);
  assert.equal(panel.closest("[hidden]"), null);
  await blur(button);
  await wait(900); // it folds away first
  assert.ok(panel.closest("[hidden]"));
});

test("hover shows the tooltip and leaving hides it", async () => {
  const { button, panel } = await tip();
  await pointer(button, "pointerover");
  assert.equal(panel.closest("[hidden]"), null);
  await pointer(button, "pointerout");
  await wait(200); // the grace
  await wait(900); // then the fold
  assert.ok(panel.closest("[hidden]"));
});

test("a tooltip keeps the control's own handlers and descriptions", async () => {
  let focused = 0;
  const box = await render(
    h(FoldTooltip, { content: "Saves a copy" }, h("button", { type: "button", "aria-describedby": "note", onFocus: () => focused++ }, "Save")),
  );
  const button = box.querySelector("button");
  await focus(button);
  assert.equal(focused, 1);
  assert.match(button.getAttribute("aria-describedby"), /^note /);
});

test("a tooltip does not turn under reduced motion", async () => {
  setReducedMotion(true);
  const { box, button } = await tip();
  await focus(button);
  assert.doesNotMatch(box.innerHTML, /rotate/);
});

test("a picture hangs from the words on a second leaf, and is not read out", async () => {
  const { panel } = await tip({ art: h("svg") });
  assert.ok(panel.querySelector(".fold-leaf .fold-leaf svg").closest("[aria-hidden]"));
  assert.equal(panel.textContent, "Saves a copy");
  assert.equal(panel.querySelector("div"), null, "it can sit inside a paragraph");
});

const toast = async (props) => {
  const changes = [];
  const box = await render(h(FoldToast, { defaultOpen: true, onOpenChange: (v) => changes.push(v), ...props }, "Message archived"));
  return { box, changes, status: box.querySelector('[role="status"]'), panel: box.querySelector("[data-fold-toast]") };
};
const button = (box, name) => [...box.querySelectorAll("button")].find((b) => b.textContent === name);

test("a toast is read from a polite live region that exists before it opens", async () => {
  const box = await render(h(FoldToast, { open: false }, "Message archived"));
  const status = box.querySelector('[role="status"]');
  assert.equal(status.getAttribute("aria-live"), "polite");
  assert.equal(status.textContent, "");
  const panel = box.querySelector("[data-fold-toast]");
  assert.ok(panel.hasAttribute("inert"));
  assert.equal(panel.getAttribute("aria-hidden"), "true");
});

test("a toast leaves after its duration", async () => {
  const { changes, status, panel } = await toast({ duration: 60 });
  assert.equal(status.textContent, "Message archived");
  await wait(120);
  assert.deepEqual(changes, [false]);
  assert.equal(status.textContent, "");
  assert.ok(panel.hasAttribute("inert"));
});

test("hover and focus hold a toast open", async () => {
  const { box, changes, panel } = await toast({ duration: 80, onUndo: () => {} });
  await pointer(panel, "pointerover");
  await wait(150);
  assert.deepEqual(changes, []);
  await focus(button(box, "Undo"));
  await pointer(panel, "pointerout");
  await wait(150);
  assert.deepEqual(changes, []);
  await blur(button(box, "Undo"));
  await wait(150);
  assert.deepEqual(changes, [false]);
});

test("Undo runs the action and closes; Escape closes; focus goes back where it was", async () => {
  let undone = 0;
  const before = window.document.createElement("button");
  window.document.body.append(before);
  const { box, changes } = await toast({ onUndo: () => undone++ });
  await focus(before);
  await focus(button(box, "Undo"));
  await click(button(box, "Undo"));
  assert.equal(undone, 1);
  assert.deepEqual(changes, [false]);
  assertFocus(before);

  await cleanup();
  const again = await toast({ onUndo: () => {} });
  await focus(button(again.box, "Undo"));
  await key(button(again.box, "Undo"), "Escape");
  assert.deepEqual(again.changes, [false]);
});

test("a toast does not turn under reduced motion", async () => {
  setReducedMotion(true);
  const { box } = await toast();
  assert.doesNotMatch(box.innerHTML, /rotate/);
  assert.match(box.innerHTML, /opacity 180ms/);
});

test("a toast counts its seconds down, and stops counting while held", async () => {
  const { panel } = await toast({ duration: 2000 });
  const on = () => panel.querySelectorAll('[data-fold-toast-time] i[data-on="true"]').length;
  assert.equal(on(), 2);
  await wait(1100);
  assert.equal(on(), 1);
  await pointer(panel, "pointerover");
  await wait(1100);
  assert.equal(on(), 1);
});

test("a toast folds open flat, and is gone from sight once folded away", async () => {
  const Host = () => {
    const [open, setOpen] = React.useState(false);
    return h("div", null, h("button", { type: "button", onClick: () => setOpen(true) }, "Archive"), h(FoldToast, { open }, "Message archived"));
  };
  const box = await render(h(Host));
  const slip = box.querySelector("[data-fold-toast] [data-fold-flap]");
  assert.equal(slip.style.visibility, "hidden");
  await click(button(box, "Archive"));
  await wait(900);
  assert.equal(slip.style.visibility, "visible");
  assert.equal(slip.style.transform, "rotateX(0deg)");
});
