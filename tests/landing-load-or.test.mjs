import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import { comesNear, registry, watching } from "./helpers/origami-load.mjs";

const { Or } = await import("@/app/_landing/sections");

test("Or loads <fold-origami> on a later visit when the first load fails", async () => {
  await render(React.createElement(Or));
  await comesNear("0px 0px -22% 0px");
  assert.equal(watching("0px 0px -22% 0px"), true, "still watching after a failure");
  registry.failing = false;
  await comesNear("0px 0px -22% 0px", false);
  await comesNear("0px 0px -22% 0px");
  assert.ok(registry.get("fold-origami"), "defined on the retry");
  assert.equal(watching("0px 0px -22% 0px"), false, "stops watching after a success");
  await cleanup();
});
