import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  assertFocus,
  cleanup,
  click,
  flush,
  focus,
  key,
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
