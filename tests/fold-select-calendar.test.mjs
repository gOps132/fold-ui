import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, key, render, setReducedMotion, wait, React, pointer } from "./helpers/dom.mjs";
const { FoldSelect } = await import("@/registry/fold-ui/fold-select/fold-select");
const { FoldCalendar } = await import("@/registry/fold-ui/fold-calendar/fold-calendar");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

const SIZES = ["Letter", "Legal", "A4", "A5", "A6"].map((label) => ({ value: label.toLowerCase(), label }));
const select = async (props) => {
  const seen = [];
  const box = await render(h(FoldSelect, { label: "Sheet size", options: SIZES, defaultValue: "a4", onValueChange: (v) => seen.push(v), ...props }));
  const trigger = box.querySelector("button");
  const list = box.querySelector('[role="listbox"]');
  const active = () => box.ownerDocument.getElementById(list.getAttribute("aria-activedescendant"))?.textContent;
  await focus(trigger);
  return { box, trigger, list, active, seen };
};
const closed = (list) => list.hasAttribute("inert") && list.getAttribute("aria-hidden") === "true";

test("a closed select shows its value and keeps the list out of reach", async () => {
  const { trigger, list } = await select();
  assert.equal(trigger.getAttribute("aria-haspopup"), "listbox");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.match(trigger.textContent, /A4/);
  assert.ok(closed(list));
});

test("arrows, Home and End move the active option, and Enter chooses it", async () => {
  const { trigger, list, active, seen } = await select();
  await key(trigger, "ArrowDown");
  assertFocus(list);
  assert.equal(active(), "A4");
  await key(list, "ArrowDown");
  assert.equal(active(), "A5");
  await key(list, "End");
  await key(list, "ArrowDown");
  assert.equal(active(), "A6");
  await key(list, "Home");
  await key(list, "ArrowUp");
  assert.equal(active(), "Letter");
  await key(list, "Enter");
  assert.deepEqual(seen, ["letter"]);
  assert.ok(closed(list));
  assertFocus(trigger);
  assert.match(trigger.textContent, /Letter/);
});

test("Escape closes without choosing and returns to the button", async () => {
  const { trigger, list, seen } = await select();
  await click(trigger);
  await key(list, "ArrowDown");
  await key(list, "Escape");
  assert.deepEqual(seen, []);
  assert.ok(closed(list));
  assertFocus(trigger);
});

test("typing jumps to the option that starts that way", async () => {
  const { trigger, list, active } = await select();
  await key(trigger, "l");
  assert.equal(active(), "Letter");
  await key(list, "e");
  await key(list, "g");
  assert.equal(active(), "Legal");
  await wait(550);
  await key(list, "a");
  assert.equal(active(), "A4");
  await key(list, "a");
  assert.equal(active(), "A5");
});

test("Tab takes the active option and leaves", async () => {
  const { trigger, list, seen } = await select();
  await click(trigger);
  await key(list, "ArrowDown");
  await key(list, "Tab");
  assert.deepEqual(seen, ["a5"]);
  assert.ok(closed(list));
});

test("a controlled select follows its prop, and submits under its name", async () => {
  const { box, trigger, list } = await select({ value: "a6", name: "size" });
  await click(trigger);
  await key(list, "Home");
  await key(list, "Enter");
  assert.match(trigger.textContent, /A6/);
  assert.equal(box.querySelector('input[type="hidden"][name="size"]').value, "a6");
});

test("select rows do not turn under reduced motion", async () => {
  setReducedMotion(true);
  const { box, trigger } = await select();
  assert.doesNotMatch(box.innerHTML, /rotate/);
  await click(trigger);
  assert.doesNotMatch(box.innerHTML, /rotate/);
  assert.match(box.innerHTML, /opacity 180ms/);
});

const MARCH_10 = new Date(2026, 2, 10);
const calendar = async (props) => {
  const seen = [];
  const box = await render(h(FoldCalendar, { today: MARCH_10, onValueChange: (d) => seen.push(d), ...props }));
  const day = () => box.querySelector('[role="grid"] button[tabindex="0"]');
  const press = async (k, init) => {
    await key(day(), k, init);
    return day().getAttribute("aria-label");
  };
  return { box, day, press, seen, title: () => box.querySelector("[aria-live]").textContent };
};

test("the calendar is a grid with one tab stop, with today announced", async () => {
  const { box, day, title } = await calendar();
  assert.equal(title(), "March 2026");
  const grid = box.querySelector('[role="grid"]');
  assert.equal(box.ownerDocument.getElementById(grid.getAttribute("aria-labelledby")).textContent, "March 2026");
  assert.equal(box.querySelectorAll('[role="grid"] button[tabindex="0"]').length, 1);
  assert.equal(day().getAttribute("aria-label"), "Tuesday, March 10, 2026, today");
  assert.equal(day().getAttribute("aria-current"), "date");
});

test("arrows, Home, End and Page keys move the focused day", async () => {
  const { day, press, title } = await calendar();
  await focus(day());
  assert.equal(await press("ArrowRight"), "Wednesday, March 11, 2026");
  assert.equal(await press("ArrowDown"), "Wednesday, March 18, 2026");
  assert.equal(await press("ArrowLeft"), "Tuesday, March 17, 2026");
  assert.equal(await press("ArrowUp"), "Tuesday, March 10, 2026, today");
  assert.equal(await press("Home"), "Sunday, March 8, 2026");
  assert.equal(await press("End"), "Saturday, March 14, 2026");
  assert.equal(await press("PageDown"), "Tuesday, April 14, 2026");
  assert.equal(title(), "April 2026");
  assertFocus(day());
  assert.equal(await press("PageUp"), "Saturday, March 14, 2026");
  assert.equal(await press("PageDown", { shiftKey: true }), "Sunday, March 14, 2027");
});

test("a month ahead keeps the day inside the shorter month", async () => {
  const { day, press } = await calendar({ defaultValue: new Date(2026, 0, 31) });
  await focus(day());
  assert.equal(await press("PageDown"), "Saturday, February 28, 2026");
});

test("choosing a day selects it, and days outside the limits cannot be chosen", async () => {
  const { box, seen } = await calendar({ min: new Date(2026, 2, 9), max: new Date(2026, 2, 20) });
  const on = (n) => [...box.querySelectorAll('[role="grid"] button')].find((b) => b.textContent === String(n));
  await click(on(12));
  assert.equal(on(12).closest('[role="gridcell"]').getAttribute("aria-selected"), "true");
  assert.equal(on(10).closest('[role="gridcell"]').getAttribute("aria-selected"), "false");
  assert.equal(on(5).getAttribute("aria-disabled"), "true");
  await click(on(5));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].getDate(), 12);
});

test("month buttons turn the page, and the paper copies are hidden", async () => {
  const { box, title } = await calendar();
  await click(box.querySelector('button[aria-label="Next month"]'));
  assert.equal(title(), "April 2026");
  const turning = box.querySelector("[data-fold-turning]");
  assert.equal(turning.getAttribute("aria-hidden"), "true");
  assert.ok(turning.hasAttribute("inert"));
  assert.equal(turning.querySelectorAll("button, [role=grid]").length, 0);
});

test("the calendar page does not turn under reduced motion", async () => {
  setReducedMotion(true);
  const { box } = await calendar();
  await click(box.querySelector('button[aria-label="Next month"]'));
  assert.doesNotMatch(box.innerHTML, /rotate/);
});

test("the days around a month are there too, and choosing one turns to its month", async () => {
  const { box, seen, title } = await calendar();
  const eleventh = [...box.querySelectorAll('[role="grid"] button')].filter((b) => b.textContent === "11").at(-1);
  assert.equal(eleventh.getAttribute("aria-label"), "Saturday, April 11, 2026");
  assert.ok(eleventh.hasAttribute("data-out"));
  await click(eleventh);
  assert.equal(seen[0].getMonth(), 3);
  assert.equal(title(), "April 2026");
});

test("pointing at a month button lifts the corner and shows that month underneath", async () => {
  const { box, title } = await calendar();
  const next = box.querySelector('button[aria-label="Next month"]');
  await pointer(next, "pointerover", { pointerType: "mouse" });
  const under = box.querySelector("[data-fold-peek]");
  assert.equal(under.getAttribute("aria-hidden"), "true");
  assert.equal(under.querySelectorAll("button").length, 0);
  assert.equal(title(), "March 2026");
  await pointer(next, "pointerout", { pointerType: "mouse" });
  await wait(600);
  assert.equal(box.querySelector("[data-fold-peek]"), null);
});

test("select options can carry a detail and a picture, and say their place in the list", async () => {
  const options = [
    { value: "a", label: "Postcard", detail: "10 × 15 cm", art: h("svg", { "data-art": "" }) },
    { value: "b", label: "Letter" },
    { value: "c", label: "Roll" },
  ];
  const { box, trigger, list } = await select({ options, defaultValue: "b", hideLabel: true });
  assert.ok(box.ownerDocument.getElementById(trigger.getAttribute("aria-labelledby").split(" ")[0]).classList.contains("sr-only"));
  await click(trigger);
  const row = (name) => [...list.querySelectorAll('[role="option"]')].find((o) => o.textContent.includes(name));
  assert.match(row("Postcard").textContent, /10 × 15 cm/);
  assert.ok(row("Postcard").querySelector("[data-art]").closest('[aria-hidden="true"]'));
  assert.deepEqual(["Postcard", "Letter", "Roll"].map((n) => [row(n).getAttribute("aria-posinset"), row(n).getAttribute("aria-setsize")]), [["1", "3"], ["2", "3"], ["3", "3"]]);
});

test("a list taller than the window lies flat and scrolls instead of unfolding", async () => {
  const options = Array.from({ length: 40 }, (_, i) => ({ value: `${i}`, label: `Sheet ${i}` }));
  const { trigger, list } = await select({ options, defaultValue: "20" });
  await click(trigger);
  assert.equal(list.querySelectorAll('[role="option"]').length, 40);
  assert.equal(list.querySelectorAll(".fold-leaf").length, 0);
});
