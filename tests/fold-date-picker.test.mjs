import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const { FoldDatePicker } = await import("@/registry/fold-ui/fold-date-picker/fold-date-picker");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;

test("date-picker opens calendar inside popover, selects a day, updates ISO form value, and returns focus", async () => {
  const seen = [];
  const triggerRef = React.createRef();
  const box = await render(
    h(FoldDatePicker, {
      ref: triggerRef,
      label: "Dispatch date",
      name: "dispatchDate",
      today: new Date(2026, 4, 10),
      placeholder: "Choose a day",
      className: "custom-date-picker",
      onValueChange: (d) => seen.push(d),
    }),
  );

  assert.ok(box.querySelector(".custom-date-picker"));
  const trigger = triggerRef.current;
  assert.ok(trigger instanceof window.HTMLButtonElement);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.ok(trigger.textContent?.includes("Choose a day"));

  const hidden = box.querySelector('input[type="hidden"][name="dispatchDate"]');
  assert.equal(hidden?.value, "");

  await click(trigger);
  await wait(40);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  const grid = dialog.querySelector('[role="grid"]');
  assert.ok(grid, "renders FoldCalendar grid inside FoldPopover");

  const day15 = [...grid.querySelectorAll("button")].find(
    (b) => b.textContent === "15" && !b.hasAttribute("data-out"),
  );
  assert.ok(day15);
  await click(day15);

  assert.equal(seen.length, 1);
  assert.equal(seen[0].getFullYear(), 2026);
  assert.equal(seen[0].getMonth(), 4);
  assert.equal(seen[0].getDate(), 15);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(hidden?.value, "2026-05-15");
  assertFocus(trigger);
});

test("date-picker supports controlled value, clearable, disabled state, and Escape dismissal", async () => {
  const seen = [];
  const box = await render(
    h(FoldDatePicker, {
      label: "Press date",
      value: new Date(2026, 4, 20),
      today: new Date(2026, 4, 10),
      clearable: true,
      onValueChange: (d) => seen.push(d),
    }),
  );

  const trigger = box.querySelector('[data-slot="date-picker-trigger"]');
  assert.ok(trigger.textContent?.includes("2026"));

  const clearBtn = box.querySelector('[data-slot="date-picker-clear"]');
  assert.ok(clearBtn);
  await click(clearBtn);
  assert.deepEqual(seen, [null]);

  await click(trigger);
  await wait(30);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await key(document.activeElement || trigger, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(trigger);

  await cleanup();
  const dBox = await render(
    h(FoldDatePicker, {
      label: "Locked date",
      disabled: true,
      today: new Date(2026, 4, 10),
    }),
  );
  const dTrigger = dBox.querySelector('[data-slot="date-picker-trigger"]');
  assert.equal(dTrigger.disabled, true);
  await click(dTrigger);
  assert.equal(dTrigger.getAttribute("aria-expanded"), "false");
});

test("date-picker respects reduced motion", async () => {
  setReducedMotion(true);
  const box = await render(
    h(FoldDatePicker, {
      label: "Dispatch date",
      today: new Date(2026, 4, 10),
    }),
  );
  await click(box.querySelector('[data-slot="date-picker-trigger"]'));
  await wait(60);
  const leaf = document.querySelector(".fold-popover-panel .fold-leaf");
  assert.ok(leaf);
  assert.equal(leaf.style.transform, "");
});

const openByKeyboard = async (trigger) => {
  // A button's Enter and Space arrive as a click.
  trigger.focus();
  await click(trigger);
  await wait(40);
};
const dayButton = (name) => document.querySelector(`[role="grid"] button[aria-label="${name}"]`);

test("date-picker opens with focus on the selected day, ready for the arrow keys", async () => {
  const box = await render(
    h(FoldDatePicker, { label: "Dispatch date", defaultValue: new Date(2026, 2, 18), today: new Date(2026, 4, 10) }),
  );
  await openByKeyboard(box.querySelector('[data-slot="date-picker-trigger"]'));
  assertFocus(dayButton("Wednesday, March 18, 2026"));
  await key(document.activeElement, "ArrowRight");
  assertFocus(dayButton("Thursday, March 19, 2026"));
});

test("date-picker opens with focus on today when no day is selected", async () => {
  const box = await render(h(FoldDatePicker, { label: "Dispatch date", today: new Date(2026, 4, 14) }));
  await openByKeyboard(box.querySelector('[data-slot="date-picker-trigger"]'));
  assertFocus(dayButton("Thursday, May 14, 2026, today"));
});

test("date-picker returns to the selected day when reopened after browsing another month", async () => {
  const box = await render(
    h(FoldDatePicker, { label: "Dispatch date", defaultValue: new Date(2026, 4, 18), today: new Date(2026, 4, 10) }),
  );
  const trigger = box.querySelector('[data-slot="date-picker-trigger"]');
  await openByKeyboard(trigger);
  await key(document.activeElement, "PageDown");
  await key(document.activeElement, "Escape");
  await openByKeyboard(trigger);
  assertFocus(dayButton("Monday, May 18, 2026"));
});
