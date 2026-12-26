import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldCarousel,
  FoldCarouselContent,
  FoldCarouselItem,
  FoldCarouselPrevious,
  FoldCarouselNext,
} = await import("@/registry/fold-ui/fold-carousel/fold-carousel");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;

function sample(props = {}) {
  return h(
    FoldCarousel,
    { "aria-label": "Sample prints", ...props },
    h(
      FoldCarouselContent,
      null,
      h(FoldCarouselItem, null, "Slide one"),
      h(FoldCarouselItem, null, "Slide two"),
      h(FoldCarouselItem, null, "Slide three"),
    ),
    h(FoldCarouselPrevious),
    h(FoldCarouselNext),
  );
}

test("carousel exposes ARIA region/slide roles, navigates via buttons and keyboard, and disables ends when not looping", async () => {
  const seen = [];
  const rootRef = React.createRef();
  const box = await render(
    sample({
      ref: rootRef,
      className: "custom-carousel",
      onIndexChange: (i) => seen.push(i),
    }),
  );

  const region = box.querySelector('[role="region"]');
  assert.ok(region);
  assert.equal(region.getAttribute("aria-roledescription"), "carousel");
  assert.equal(rootRef.current, region);
  assert.ok(region.className.includes("custom-carousel"));

  const prev = box.querySelector('[data-slot="carousel-previous"]');
  const next = box.querySelector('[data-slot="carousel-next"]');
  assert.equal(prev.disabled, true);
  assert.equal(next.disabled, false);

  const slide = box.querySelector('[role="group"][aria-roledescription="slide"]');
  assert.ok(slide);
  assert.equal(slide.getAttribute("aria-label"), "1 of 3");
  assert.equal(slide.textContent, "Slide one");

  await click(next);
  assert.deepEqual(seen, [1]);
  assert.equal(box.querySelector('[role="group"][aria-roledescription="slide"]')?.textContent, "Slide two");
  assert.equal(prev.disabled, false);

  // Keyboard ArrowRight advances to slide 3, then End/Home work
  await key(region, "ArrowRight");
  assert.deepEqual(seen, [1, 2]);
  assert.equal(next.disabled, true);

  await key(region, "Home");
  assert.deepEqual(seen, [1, 2, 0]);
  await key(region, "End");
  assert.deepEqual(seen, [1, 2, 0, 2]);
});

test("carousel supports loop, vertical orientation, controlled index, and disabled state", async () => {
  const seen = [];
  const box = await render(
    sample({
      loop: true,
      orientation: "vertical",
      defaultIndex: 0,
      onIndexChange: (i) => seen.push(i),
    }),
  );

  const region = box.querySelector('[role="region"]');
  const prev = box.querySelector('[data-slot="carousel-previous"]');
  assert.equal(prev.disabled, false);

  // Looping backward from 0 wraps to 2
  await click(prev);
  assert.deepEqual(seen, [2]);
  assert.equal(box.querySelector('[role="group"][aria-roledescription="slide"]')?.textContent, "Slide three");

  // Vertical uses ArrowDown/ArrowUp
  await key(region, "ArrowDown");
  assert.deepEqual(seen, [2, 0]);

  await cleanup();

  // Controlled + disabled
  const controlled = [];
  const box2 = await render(
    sample({
      index: 1,
      disabled: true,
      onIndexChange: (i) => controlled.push(i),
    }),
  );
  const next2 = box2.querySelector('[data-slot="carousel-next"]');
  assert.equal(next2.disabled, true);
  await click(next2);
  assert.deepEqual(controlled, []);
  assert.equal(box2.querySelector('[role="group"][aria-roledescription="slide"]')?.textContent, "Slide two");
});

test("carousel turns a hinged paper leaf on slide change and cross-fades without rotation under reduced motion", async () => {
  const box = await render(sample());
  await click(box.querySelector('[data-slot="carousel-next"]'));
  await wait(40);

  const turning = box.querySelector("[data-fold-turning]");
  assert.ok(turning, "renders paper turning overlay mid-transition");
  const flap = box.querySelector('[data-slot="carousel-flap"]');
  assert.ok(flap, "renders hinged half-page flap in normal motion");

  await cleanup();
  setReducedMotion(true);
  const rBox = await render(sample());
  await click(rBox.querySelector('[data-slot="carousel-next"]'));
  await wait(40);
  const rFlap = rBox.querySelector('[data-slot="carousel-flap"]');
  assert.equal(rFlap, null, "reduced motion uses cross-fade layer without 3D flap");
});
