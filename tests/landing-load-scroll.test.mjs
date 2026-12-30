import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import "./helpers/canvas.mjs";
import { comesNear, wait, watching } from "./helpers/origami-load.mjs";

// The module with the saved drawings does not arrive while `failing` is set.
let failing = true;
registerHooks({
  resolve(specifier, context, next) {
    if (failing && specifier.endsWith("/saved-drawings")) throw new Error("load failed");
    return next(specifier, context);
  },
});

const { ScrollFold } = await import("@/app/_landing/sections");

test("ScrollFold loads the saved star on a later visit when the first load fails", async () => {
  const box = await render(React.createElement(ScrollFold));
  const played = () => box.querySelector('[data-fold-primitive="saved-origami"]');
  await comesNear("600px");
  assert.equal(watching("600px"), true, "still watching after a failure");
  assert.ok(box.querySelector(".s-star svg"), "the drawing itself is in view meanwhile");
  failing = false;
  await comesNear("600px", false);
  await comesNear("600px");
  for (let i = 0; i < 200 && !played(); i++) await wait(10);
  assert.ok(played(), "played on the retry");
  assert.equal(watching("600px"), false, "stops watching after a success");
  await cleanup();
});
