import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, key, render, React, window } from "./helpers/dom.mjs";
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

test("panel-free mode renders only the tablist and wires deterministic ARIA ids when id is given", async () => {
  const seen = [];
  function Controlled() {
    const [val, setVal] = React.useState("canvas");
    return h(FoldTabs, {
      id: "pg",
      label: "Playground views",
      size: "compact",
      value: val,
      onValueChange: (next) => { seen.push(next); setVal(next); },
      items: [
        { id: "canvas", label: "Canvas" },
        { id: "editor", label: "Single fold" },
      ],
    });
  }
  const box = await render(h(Controlled));
  const root = box.querySelector('[data-fold-component="tabs"]');
  assert.equal(root.getAttribute("data-size"), "compact");
  assert.equal(panels(box).length, 0);
  assert.equal(box.querySelector("[data-fold-swap]"), null);

  const [canvasTab, editorTab] = [...box.querySelectorAll('[role="tab"]')];
  assert.equal(canvasTab.id, "pg-tab-canvas");
  assert.equal(canvasTab.getAttribute("aria-controls"), "pg-panel-canvas");
  assert.equal(canvasTab.getAttribute("aria-selected"), "true");
  assert.equal(editorTab.id, "pg-tab-editor");
  assert.equal(editorTab.getAttribute("aria-controls"), "pg-panel-editor");
  assert.equal(editorTab.getAttribute("aria-selected"), "false");

  await key(canvasTab, "ArrowRight");
  assertFocus(editorTab);
  assert.equal(editorTab.getAttribute("aria-selected"), "true");
  assert.deepEqual(seen, ["editor"]);

  await key(editorTab, "Home");
  assertFocus(canvasTab);
  assert.equal(canvasTab.getAttribute("aria-selected"), "true");
  assert.deepEqual(seen, ["editor", "canvas"]);
});

test("panel-free mode omits aria-controls unless id or panelId is provided", async () => {
  const box = await render(h(FoldTabs, {
    label: "Modes",
    items: [
      { id: "one", label: "One" },
      { id: "two", label: "Two", panelId: "custom-two" },
    ],
  }));
  const [one, two] = [...box.querySelectorAll('[role="tab"]')];
  assert.equal(one.getAttribute("aria-controls"), null);
  assert.equal(two.getAttribute("aria-controls"), "custom-two");
});
