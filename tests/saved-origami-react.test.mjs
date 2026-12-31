import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { React, cleanup, render, rerender, window } from "./helpers/dom.mjs";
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

const logged = (error) => error.mock.calls.map((call) => String(call.arguments[0]?.message ?? call.arguments[0]));
// Gets past the file check and fails when the paper is first drawn.
const undrawable = () => {
  const bad = structuredClone(fold);
  for (const phase of bad.programs[1].phases) phase.sheet = { flat: { panels: null } };
  return bad;
};

for (const [what, bad] of [["a damaged file", { format: 1 }], ["a file that cannot be drawn", undrawable()]]) {
  test(`${what} is reported once and the fallback drawing stays`, async (t) => {
    const error = t.mock.method(console, "error", () => {});
    const box = await render(h(SavedOrigami, { fold: bad, label: "Star", fallbackSvg: FALLBACK }));
    assert.ok(box.querySelector("[data-fallback]"));
    assert.equal(box.firstChild.dataset.ready, "false");
    assert.equal(logged(error).length, 1, logged(error).join("\n"));
  });

  test(`a good fold replaced by ${what} gives way to the fallback, and a good one comes back`, async (t) => {
    const error = t.mock.method(console, "error", () => {});
    const calls = [];
    const context = window.HTMLCanvasElement.prototype.getContext;
    t.mock.method(window.HTMLCanvasElement.prototype, "getContext", function () {
      const ctx = context.call(this);
      return new Proxy({}, { get: (_, name) => (calls.push(name), ctx[name]), set: () => true });
    });
    const star = (given) => h(SavedOrigami, { fold: given, label: "Star", fallbackSvg: FALLBACK });
    const box = await render(star(fold));
    assert.equal(box.firstChild.dataset.ready, "true");

    await rerender(box, star(bad));
    assert.ok(box.querySelector("[data-fallback]"));
    assert.equal(box.firstChild.dataset.ready, "false");
    assert.equal(calls.at(-1), "clearRect", "the old drawing is still on the canvas");
    assert.equal(logged(error).length, 1, logged(error).join("\n"));

    await rerender(box, star(structuredClone(fold)));
    assert.equal(box.querySelector("[data-fallback]"), null);
    assert.equal(box.firstChild.dataset.ready, "true");
  });
}
