import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  assertFocus,
  cleanup,
  click,
  flush,
  focus,
  key,
  pointer,
  render,
  setReducedMotion,
  wait,
  React,
  window,
} from "./helpers/dom.mjs";

const {
  FoldSheet,
  FoldSheetTrigger,
  FoldSheetClose,
  FoldSheetContent,
  FoldSheetHeader,
  FoldSheetFooter,
  FoldSheetTitle,
  FoldSheetDescription,
} = await import("@/registry/fold-ui/fold-sheet/fold-sheet");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function SampleSheet({ open, defaultOpen, onOpenChange, side = "right", disabled, showCloseButton = true, contentRef } = {}) {
  return h(
    FoldSheet,
    { open, defaultOpen, onOpenChange, disabled },
    h(FoldSheetTrigger, null, "Open sheet"),
    h(
      FoldSheetContent,
      { ref: contentRef, side, showCloseButton, className: "custom-sheet" },
      h(
        FoldSheetHeader,
        null,
        h(FoldSheetTitle, null, "Edit profile"),
        h(FoldSheetDescription, null, "Update your studio details."),
      ),
      h("input", { type: "text", "aria-label": "Display name", defaultValue: "Hana" }),
      h(
        FoldSheetFooter,
        null,
        h(FoldSheetClose, null, "Save changes"),
      ),
    ),
  );
}

test("opens modal sheet with ARIA wiring, traps Tab focus, and returns focus on Escape", async () => {
  const ref = React.createRef();
  const box = await render(h(SampleSheet, { contentRef: ref }));

  const trigger = box.querySelector('[data-slot="sheet-trigger"]');
  assert.ok(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");

  await focus(trigger);
  await click(trigger);
  await wait(24);

  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(ref.current, dialog);
  assert.ok(dialog.classList.contains("custom-sheet"));
  assert.equal(dialog.getAttribute("aria-modal"), "true");
  assert.equal(dialog.getAttribute("data-side"), "right");

  const titleId = dialog.getAttribute("aria-labelledby");
  const descId = dialog.getAttribute("aria-describedby");
  assert.equal(document.getElementById(titleId)?.textContent, "Edit profile");
  assert.equal(document.getElementById(descId)?.textContent, "Update your studio details.");

  // Focus moved inside dialog
  assert.ok(dialog.contains(document.activeElement));

  // Tab trap wraps from last focusable back to first
  const saveBtn = dialog.querySelector('[data-slot="sheet-close"]');
  const closeX = dialog.querySelector('[data-slot="sheet-close-x"]');
  assert.ok(saveBtn && closeX);

  await focus(saveBtn);
  await key(saveBtn, "Tab");
  assertFocus(closeX);

  // Shift+Tab wraps from first back to last
  await key(closeX, "Tab", { shiftKey: true });
  assertFocus(saveBtn);

  // Escape closes and returns focus to trigger
  await key(saveBtn, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(trigger);
});

test("supports all four sides, close button, and backdrop click", async () => {
  for (const side of ["top", "right", "bottom", "left"]) {
    const box = await render(h(SampleSheet, { defaultOpen: true, side }));
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog?.getAttribute("data-side"), side);
    assert.equal(dialog?.getAttribute("data-state"), "open");
    await cleanup();
    assert.equal(box.childElementCount, 0);
  }

  // Backdrop click closes
  await render(h(SampleSheet, { defaultOpen: true }));
  const overlay = document.querySelector('[data-fold-component="sheet"]');
  assert.equal(overlay?.getAttribute("data-state"), "open");
  await flush(() => {
    overlay.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
  });
  assert.equal(overlay?.getAttribute("data-state"), "closed");
});

test("supports controlled open, FoldSheetClose, and disabled state", async () => {
  const onOpenChange = mock.fn();
  let setOpen;
  let setDis;
  function Controlled() {
    const [open, _setOpen] = React.useState(false);
    const [dis, _setDis] = React.useState(false);
    setOpen = _setOpen;
    setDis = _setDis;
    return h(SampleSheet, { open, disabled: dis, onOpenChange });
  }

  const box = await render(h(Controlled));
  const trigger = box.querySelector('[data-slot="sheet-trigger"]');
  await click(trigger);
  assert.equal(onOpenChange.mock.calls.length, 1);
  assert.deepEqual(onOpenChange.mock.calls[0].arguments, [true]);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");

  await flush(() => setOpen(true));
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const saveBtn = document.querySelector('[data-slot="sheet-close"]');
  await click(saveBtn);
  assert.equal(onOpenChange.mock.calls.length, 2);
  assert.deepEqual(onOpenChange.mock.calls[1].arguments, [false]);

  await flush(() => setDis(true));
  assert.equal(trigger.disabled, true);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});

test("supports showCloseButton=false and reduced motion opacity cross-fade", async () => {
  setReducedMotion(true);
  await render(h(SampleSheet, { defaultOpen: true, showCloseButton: false }));

  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.querySelector('[data-slot="sheet-close-x"]'), null);
  const overlay = document.querySelector('[data-fold-component="sheet"]');
  assert.ok(overlay?.style.transition.includes("180ms"));
});

// Drag to close. The flap starts shut-ready at (100, 100) and a right sheet
// closes when released more than about 91px to the right of the press.
async function openForDrag(extra, props = {}) {
  const changes = [];
  const box = await render(
    h(
      FoldSheet,
      { defaultOpen: true, onOpenChange: (next) => changes.push(next) },
      h(FoldSheetContent, props, h(FoldSheetTitle, null, "Edit profile"), extra),
    ),
  );
  await wait(24);
  const flap = document.querySelector("[data-fold-flap]");
  const captured = [];
  flap.setPointerCapture = (id) => captured.push(id);
  const title = document.querySelector('[data-slot="sheet-title"]');
  const at = (x, y = 100, more = {}) => ({ pointerId: 1, button: 0, buttons: 1, clientX: x, clientY: y, ...more });
  const down = (target = title, more) => pointer(target, "pointerdown", at(100, 100, more));
  const move = (x, y, target = title) => pointer(target, "pointermove", at(x, y));
  const up = (x, target = title) => pointer(target, "pointerup", at(x));
  return { box, flap, captured, title, changes, at, down, move, up, rest: flap.getAttribute("style") };
}

test("a plain press neither captures the pointer nor moves the sheet", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(103);
  await s.up(103);
  assert.deepEqual(s.captured, []);
  assert.equal(s.flap.getAttribute("style"), s.rest);
  assert.deepEqual(s.changes, []);
});

test("the sheet captures only once the pointer has travelled, then closes on a far release", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(103);
  assert.deepEqual(s.captured, []);
  await s.move(300);
  assert.deepEqual(s.captured, [1]);
  await s.up(300);
  assert.deepEqual(s.changes, [false]);
});

test("a release outside the sheet still closes it", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(1200, 100, document.body);
  await s.up(1200, document.body);
  assert.deepEqual(s.changes, [false]);
});

test("a short drag and a cancelled drag leave the sheet open", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(140);
  await s.up(140);
  assert.deepEqual(s.changes, []);
  await s.down();
  await s.move(300);
  await pointer(s.title, "pointercancel", s.at(300));
  await s.move(400);
  await s.up(400);
  assert.deepEqual(s.changes, []);
});

test("buttons other than the primary one never drag", async () => {
  const s = await openForDrag();
  await s.down(s.title, { button: 2 });
  await s.move(300);
  await s.up(300);
  assert.deepEqual(s.captured, []);
  assert.deepEqual(s.changes, []);
});

test("a mostly vertical move is left to scrolling", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(102, 140);
  await s.move(300, 140);
  await s.up(300);
  assert.deepEqual(s.captured, []);
  assert.deepEqual(s.changes, []);
});

test("a finished drag does not click what is under it, and the next click works", async () => {
  let clicks = 0;
  const s = await openForDrag(h("div", { id: "row", onClick: () => clicks++ }, "Row"));
  const row = document.getElementById("row");
  await s.down(row);
  await s.move(140, 100, row);
  await s.up(140, row);
  await click(row);
  assert.equal(clicks, 0);
  await wait(5);
  await click(row);
  assert.equal(clicks, 1);
});

test("layers and controls inside the sheet keep their own pointer", async () => {
  const { createPortal } = await import("react-dom");
  const s = await openForDrag(
    h(
      React.Fragment,
      null,
      h("div", { role: "listbox" }, h("div", { role: "option", id: "in-list" }, "Gampi")),
      h("div", { role: "menu" }, h("span", { id: "in-menu" }, "Duplicate")),
      h("div", { role: "slider", id: "in-slider", "aria-valuenow": 1 }),
      createPortal(h("div", { id: "in-portal" }, "Portaled"), document.body),
    ),
  );
  for (const id of ["in-list", "in-menu", "in-slider", "in-portal"]) {
    const target = document.getElementById(id);
    await s.down(target);
    await s.move(300, 100, target);
    await s.up(300, target);
    assert.deepEqual(s.captured, [], id);
    assert.deepEqual(s.changes, [], id);
  }
});

test("unmounting mid-drag drops the drag", async () => {
  const s = await openForDrag();
  await s.down();
  await s.move(300);
  await cleanup();
  await pointer(document.body, "pointerup", s.at(300));
  assert.deepEqual(s.changes, []);
});
