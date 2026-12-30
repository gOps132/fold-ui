import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { React, cleanup, render } from "./helpers/dom.mjs";
import "./helpers/canvas.mjs";

const { SavedOrigami } = await import("../registry/fold-ui/saved-origami/saved-origami.tsx");
const { saveFold } = await import("../registry/fold-ui/lib/fold-ui/origami/save.ts");
const { STAR } = await import("./fixtures/saved-drawings.mjs");

afterEach(cleanup);

const h = React.createElement;
const fold = JSON.parse(JSON.stringify(saveFold(STAR)));
const FALLBACK = '<svg data-fallback="" viewBox="0 0 1 1"></svg>';

test("a saved fold shows its paper in the place of the fallback", async () => {
  const box = await render(h(SavedOrigami, { fold, label: "Star", fallbackSvg: FALLBACK }));
  assert.equal(box.querySelector("[data-fallback]"), null);
  assert.equal(box.querySelector("canvas").getAttribute("aria-label"), "Star");
  assert.equal(box.firstChild.dataset.ready, "true");
});

test("another format version is reported once and the fallback drawing stays", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const box = await render(h(SavedOrigami, { fold: { ...fold, format: 99 }, label: "Star", fallbackSvg: FALLBACK }));
  assert.ok(box.querySelector("[data-fallback]"));
  assert.equal(box.firstChild.dataset.ready, "false");
  assert.equal(error.mock.callCount(), 1);
  assert.match(String(error.mock.calls[0].arguments[0]?.message ?? error.mock.calls[0].arguments[0]), /format 99/);
});
