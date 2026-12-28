import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, click, React, render } from "./helpers/dom.mjs";
import { comesNear, registry, wait } from "./helpers/origami-load.mjs";

const { Editor } = await import("@/app/_landing/sections");

test("Editor tries a failed load again when the sample changes", async () => {
  const box = await render(React.createElement(Editor));
  await comesNear("300px");
  await wait(400);
  registry.failing = false;
  await click([...box.querySelectorAll(".s-picks button")][1]);
  await wait(400);
  assert.equal(box.querySelector(".s-stage fold-origami")?.getAttribute("text"), "fold");
  await cleanup();
});
