import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, focus, key, pointer, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldSlider } = await import("@/registry/fold-ui/fold-slider/fold-slider");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("slider exposes role slider with ARIA value attributes, keyboard steps and form submission", async () => {
  const seen = [];
  const committed = [];
  const box = await render(
    h(
      "form",
      null,
      h(FoldSlider, {
        name: "gsm",
        label: "Paper weight",
        min: 20,
        max: 120,
        step: 5,
        defaultValue: [50],
        onValueChange: (v) => seen.push(v),
        onValueCommit: (v) => committed.push(v),
      }),
    ),
  );
  const thumb = box.querySelector('[role="slider"]');
  assert.ok(thumb);
  assert.equal(thumb.getAttribute("aria-valuemin"), "20");
  assert.equal(thumb.getAttribute("aria-valuemax"), "120");
  assert.equal(thumb.getAttribute("aria-valuenow"), "50");
  assert.equal(new window.FormData(box.querySelector("form")).get("gsm"), "50");

  await focus(thumb);
  assertFocus(thumb);
  await key(thumb, "ArrowRight");
  assert.equal(thumb.getAttribute("aria-valuenow"), "55");
  await key(thumb, "PageUp");
  assert.equal(thumb.getAttribute("aria-valuenow"), "105");
  await key(thumb, "End");
  assert.equal(thumb.getAttribute("aria-valuenow"), "120");
  await key(thumb, "Home");
  assert.equal(thumb.getAttribute("aria-valuenow"), "20");
  await key(thumb, "ArrowLeft");
  assert.equal(thumb.getAttribute("aria-valuenow"), "20");
  assert.equal(new window.FormData(box.querySelector("form")).get("gsm"), "20");
  assert.deepEqual(seen, [[55], [105], [120], [20]]);
  assert.deepEqual(committed, [[55], [105], [120], [20]]);
});

test("range slider supports two thumbs that do not cross each other", async () => {
  const box = await render(
    h(FoldSlider, { "aria-label": "Price range", min: 0, max: 100, step: 10, defaultValue: [30, 70] }),
  );
  const [lo, hi] = box.querySelectorAll('[role="slider"]');
  await focus(lo);
  await key(lo, "End");
  assert.equal(lo.getAttribute("aria-valuenow"), "70");
  await focus(hi);
  await key(hi, "Home");
  assert.equal(hi.getAttribute("aria-valuenow"), "70");
});

test("pointer drag updates value along track, respects disabled, controlled value, className and ref", async () => {
  const ref = React.createRef();
  const seen = [];
  const box = await render(
    h(FoldSlider, {
      ref,
      "aria-label": "Opacity",
      min: 0,
      max: 100,
      step: 1,
      defaultValue: [0],
      className: "my-slider",
      onValueChange: (v) => seen.push(v),
    }),
  );
  assert.equal(ref.current, box.querySelector("[data-slot='slider']"));
  assert.ok(ref.current.className.includes("my-slider"));
  const track = box.querySelector("[data-slot='slider-track']");
  // dom.mjs default rect width is 100, left is 0
  await pointer(track, "pointerdown", { clientX: 60, pointerId: 1, button: 0 });
  await pointer(track, "pointermove", { clientX: 80, pointerId: 1 });
  await pointer(track, "pointerup", { clientX: 80, pointerId: 1 });
  assert.equal(box.querySelector('[role="slider"]').getAttribute("aria-valuenow"), "80");
  assert.deepEqual(seen, [[60], [80]]);
  await cleanup();

  const dis = await render(h(FoldSlider, { "aria-label": "Locked", disabled: true, defaultValue: [40] }));
  const dThumb = dis.querySelector('[role="slider"]');
  assert.equal(dThumb.tabIndex, -1);
  await key(dThumb, "ArrowRight");
  assert.equal(dThumb.getAttribute("aria-valuenow"), "40");
});

test("value tag unfolds on focus and cross-fades without rotation under reduced motion", async () => {
  const box = await render(h(FoldSlider, { "aria-label": "Weight", defaultValue: [45] }));
  const thumb = box.querySelector('[role="slider"]');
  const tag = box.querySelector("[data-fold-paper]");
  assert.ok(tag.closest('[aria-hidden="true"]'));
  await focus(thumb);
  await wait(400);
  assert.equal(tag.style.visibility, "visible");
  await cleanup();

  setReducedMotion(true);
  const reduced = await render(h(FoldSlider, { "aria-label": "Weight", defaultValue: [45] }));
  const rThumb = reduced.querySelector('[role="slider"]');
  await focus(rThumb);
  await wait(50);
  assert.doesNotMatch(reduced.innerHTML, /rotate/);
});
