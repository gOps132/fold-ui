import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, click, React, render } from "./helpers/dom.mjs";
import { comesNear, registry, wait, watching } from "./helpers/origami-load.mjs";

const { Editor } = await import("@/app/_landing/sections");

// Longer than the pause in typing the editor waits for.
const typed = () => wait(400);

test("Editor survives a failed load of <fold-origami> and tries again", async () => {
  const thrown = [];
  const box = await render(React.createElement(Editor));
  const paper = () => box.querySelector(".s-stage fold-origami");
  const fold = box.querySelector(".s-paper button");
  window.addEventListener("error", (e) => thrown.push(e.message));

  await comesNear("300px");
  await typed();
  assert.equal(paper(), null, "no element without a definition");
  assert.doesNotMatch(box.textContent, /No problems found/);
  await click(fold);
  assert.deepEqual(thrown, [], "the Fold button does not throw");

  // Coming back into view tries again.
  registry.failing = false;
  await comesNear("300px", false);
  await comesNear("300px");
  await typed();
  assert.ok(registry.get("fold-origami"), "defined on the retry");
  assert.ok(paper(), "the paper is shown");
  assert.equal(watching("300px"), false, "nothing left to watch for");
  await cleanup();
});
