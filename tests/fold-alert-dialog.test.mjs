import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, key, pointer, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldAlertDialog,
  FoldAlertDialogTrigger,
  FoldAlertDialogContent,
  FoldAlertDialogHeader,
  FoldAlertDialogFooter,
  FoldAlertDialogTitle,
  FoldAlertDialogDescription,
  FoldAlertDialogAction,
  FoldAlertDialogCancel,
} = await import("@/registry/fold-ui/fold-alert-dialog/fold-alert-dialog");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;

function sample({ onConfirm, defaultOpen = false, open, onOpenChange, contentRef } = {}) {
  return h(
    FoldAlertDialog,
    { defaultOpen, open, onOpenChange },
    h(FoldAlertDialogTrigger, null, "Delete batch"),
    h(
      FoldAlertDialogContent,
      { ref: contentRef, className: "custom-alert-dialog" },
      h(
        FoldAlertDialogHeader,
        null,
        h(FoldAlertDialogTitle, null, "Delete paper batch?"),
        h(FoldAlertDialogDescription, null, "This removes 24 sheets from inventory permanently."),
      ),
      h(
        FoldAlertDialogFooter,
        null,
        h(FoldAlertDialogCancel, null, "Cancel"),
        h(FoldAlertDialogAction, { variant: "destructive", onClick: onConfirm }, "Delete"),
      ),
    ),
  );
}

test("alert-dialog opens on trigger click, sets alertdialog ARIA, focuses Cancel, and ignores backdrop click", async () => {
  const box = await render(sample());
  const trigger = box.querySelector("button");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");

  await click(trigger);
  await wait(30);

  const dialog = document.querySelector('[role="alertdialog"]');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute("aria-modal"), "true");
  const labelledBy = dialog.getAttribute("aria-labelledby");
  const describedBy = dialog.getAttribute("aria-describedby");
  assert.ok(labelledBy);
  assert.ok(describedBy);
  assert.equal(document.getElementById(labelledBy)?.textContent, "Delete paper batch?");
  assert.equal(
    document.getElementById(describedBy)?.textContent,
    "This removes 24 sheets from inventory permanently.",
  );

  const cancel = document.querySelector('[data-slot="alert-dialog-cancel"]');
  assertFocus(cancel);

  // Backdrop click must NOT dismiss an alert dialog
  const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]');
  assert.ok(overlay);
  await pointer(overlay, "pointerdown", { pointerId: 1, button: 0 });
  await click(overlay);
  assert.equal(overlay.getAttribute("data-state"), "open");
});

test("alert-dialog traps Tab focus and Escape closes returning focus to trigger", async () => {
  const box = await render(sample());
  const trigger = box.querySelector("button");
  await click(trigger);
  await wait(30);

  const cancel = document.querySelector('[data-slot="alert-dialog-cancel"]');
  const action = document.querySelector('[data-slot="alert-dialog-action"]');
  assertFocus(cancel);

  await key(cancel, "Tab", { shiftKey: true });
  assertFocus(action);

  await key(action, "Tab");
  assertFocus(cancel);

  await key(cancel, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(trigger);
});

test("alert-dialog Action runs handler and closes; Cancel closes without firing action; controlled mode, ref, className", async () => {
  let confirmed = 0;
  const contentRef = React.createRef();
  const changes = [];
  const box = await render(
    sample({
      onConfirm: () => {
        confirmed += 1;
      },
      contentRef,
      onOpenChange: (v) => changes.push(v),
    }),
  );
  const trigger = box.querySelector("button");
  await click(trigger);
  await wait(30);
  assert.ok(contentRef.current);
  assert.ok(contentRef.current.className.includes("custom-alert-dialog"));

  await click(document.querySelector('[data-slot="alert-dialog-cancel"]'));
  assert.equal(confirmed, 0);
  assert.deepEqual(changes, [true, false]);

  await click(trigger);
  await wait(30);
  await click(document.querySelector('[data-slot="alert-dialog-action"]'));
  assert.equal(confirmed, 1);
  assert.deepEqual(changes, [true, false, true, false]);
});

test("alert-dialog unfolds 2 hinged leaves on open and skips rotation under reduced motion", async () => {
  const box = await render(sample());
  await click(box.querySelector("button"));
  await wait(320);

  const leaves = document.querySelectorAll('[data-slot="alert-dialog-overlay"] .fold-leaf');
  assert.equal(leaves.length, 2);
  assert.equal(leaves[0].style.visibility, "visible");
  await cleanup();

  setReducedMotion(true);
  await render(sample({ defaultOpen: true }));
  await wait(60);
  const reducedLeaves = document.querySelectorAll('[data-slot="alert-dialog-overlay"] .fold-leaf');
  assert.equal(reducedLeaves.length, 2);
  for (const leaf of reducedLeaves) {
    assert.equal(leaf.style.transform, "");
  }
});
