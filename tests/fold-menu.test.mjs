import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, render, React } from "./helpers/dom.mjs";
const { FoldMenu } = await import("@/registry/fold-ui/fold-menu/fold-menu");

afterEach(cleanup);
const h = React.createElement;
const items = ["Duplicate", "Move", "Archive"].map((label) => ({ id: label, label, icon: h("svg"), onSelect() {} }));

test("every item hangs from the one above it, and only an open list can be reached", async () => {
  const box = await render(h(FoldMenu, { label: "Sheet options", items }));
  const [trigger, ...rows] = box.querySelectorAll("button");
  const menu = box.querySelector("[role=menu]");
  assert.equal(menu.getAttribute("aria-labelledby"), trigger.id);
  assert.ok(menu.closest("[inert]"), "a closed list takes no focus");
  assert.equal(rows[1].closest(".fold-leaf").parentElement, rows[0].closest(".fold-leaf"));
  assert.ok(rows[0].querySelector("[aria-hidden='true'] svg"), "the icon is decoration");
  await click(trigger);
  assert.equal(menu.closest("[inert]"), null);
});

test("ArrowDown opens the list on its first item", async () => {
  const box = await render(h(FoldMenu, { label: "Sheet options", items }));
  const [trigger, first] = box.querySelectorAll("button");
  const { act } = React;
  await act(async () => { trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); });
  assertFocus(first);
  assert.ok(first.closest('[data-open="true"]'), "the list is shown with it");
});
