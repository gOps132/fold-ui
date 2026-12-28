import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import { comesNear, registry, watching } from "./helpers/origami-load.mjs";

const { ScrollFold } = await import("@/app/_landing/sections");

test("ScrollFold loads <fold-origami> on a later visit when the first load fails", async () => {
  await render(React.createElement(ScrollFold));
  await comesNear("600px");
  assert.equal(watching("600px"), true, "still watching after a failure");
  registry.failing = false;
  await comesNear("600px", false);
  await comesNear("600px");
  assert.ok(registry.get("fold-origami"), "defined on the retry");
  assert.equal(watching("600px"), false, "stops watching after a success");
  await cleanup();
});
