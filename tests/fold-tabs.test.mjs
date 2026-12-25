import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, React, window } from "./helpers/dom.mjs";
const { FoldTabs } = await import("@/registry/fold-ui/fold-tabs/fold-tabs");

// jsdom has no Web Animations; this one never finishes, so a fold can be looked at.
window.HTMLElement.prototype.animate = () => ({ finished: new Promise(() => {}), cancel() {} });
afterEach(cleanup);
const h = React.createElement;
const items = [{ id: "a", label: "Valley", panel: "Toward you" }, { id: "b", label: "Mountain", panel: "Away from you" }];
const panels = (box) => [...box.querySelectorAll('[role="tabpanel"][id]')];

test("only the chosen tab's page is shown", async () => {
  const box = await render(h(FoldTabs, { label: "Folds", items }));
  await click(box.querySelectorAll('[role="tab"]')[1]);
  const [first, second] = panels(box);
  assert.ok(first.hasAttribute("inert"));
  assert.equal(first.getAttribute("aria-hidden"), "true");
  assert.ok(!second.hasAttribute("inert"));
  assert.equal(second.textContent, "Away from you");
});

test("the old page turns over to the new one, out of reach of assistive tech", async () => {
  const box = await render(h(FoldTabs, { label: "Folds", items }));
  await click(box.querySelectorAll('[role="tab"]')[1]);
  const turning = box.querySelector("[data-fold-swap] > [aria-hidden]");
  assert.ok(turning.inert);
  assert.match(turning.textContent, /Toward you/);
  assert.equal(panels(box).length, 2);
});
