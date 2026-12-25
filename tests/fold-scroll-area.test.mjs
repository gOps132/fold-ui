import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, flush, pointer, React, render, setReducedMotion, wait } from "./helpers/dom.mjs";
import { FoldDirection } from "../registry/fold-ui/fold-direction/fold-direction.tsx";
import {
  FoldScrollArea,
  FoldScrollBar,
} from "../registry/fold-ui/fold-scroll-area/fold-scroll-area.tsx";

test.afterEach(() => {
  setReducedMotion(false);
  return cleanup();
});

function setScrollMetrics(el, { scrollHeight, clientHeight, scrollTop = 0, scrollWidth = 200, clientWidth = 200, scrollLeft = 0 }) {
  Object.defineProperty(el, "scrollHeight", { value: scrollHeight, configurable: true });
  Object.defineProperty(el, "clientHeight", { value: clientHeight, configurable: true });
  Object.defineProperty(el, "scrollWidth", { value: scrollWidth, configurable: true });
  Object.defineProperty(el, "clientWidth", { value: clientWidth, configurable: true });
  el.scrollTop = scrollTop;
  el.scrollLeft = scrollLeft;
}

test("FoldScrollArea renders an accessible scrollable viewport and vertical scrollbar", async () => {
  const ref = React.createRef();
  const container = await render(
    React.createElement(
      FoldScrollArea,
      { ref, label: "Paper notes", className: "h-40 custom-scroll" },
      React.createElement("div", null, "Long paper notes"),
    ),
  );

  assert.ok(ref.current instanceof HTMLElement);
  assert.ok(ref.current.classList.contains("custom-scroll"));
  const viewport = container.querySelector(".fold-scroll-viewport");
  assert.ok(viewport);
  assert.equal(viewport.getAttribute("role"), "region");
  assert.equal(viewport.getAttribute("aria-label"), "Paper notes");
  assert.equal(viewport.getAttribute("tabindex"), "0");

  const bar = container.querySelector('[data-fold-scrollbar="vertical"]');
  assert.ok(bar);
});

test("FoldScrollArea folds edge lips on scroll and supports scrollbar thumb drag", async () => {
  const container = await render(
    React.createElement(
      FoldScrollArea,
      { label: "Crease archive", className: "h-40" },
      React.createElement("div", null, "Many items"),
    ),
  );

  const viewport = container.querySelector(".fold-scroll-viewport");
  const topLip = container.querySelector('.fold-scroll-lip[data-edge="top"]');
  const bottomLip = container.querySelector('.fold-scroll-lip[data-edge="bottom"]');
  const thumb = container.querySelector('[data-fold-scrollbar="vertical"] .fold-scroll-thumb');

  setScrollMetrics(viewport, { scrollHeight: 500, clientHeight: 100, scrollTop: 0 });
  await flush(() => {
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  await wait(450);

  // At top: bottom lip is visible (more content below), top lip is hidden
  assert.equal(bottomLip.getAttribute("data-active"), "true");
  assert.equal(topLip.getAttribute("data-active"), "false");

  // Scroll to middle: both lips active
  viewport.scrollTop = 200;
  await flush(() => {
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  await wait(80);
  assert.equal(topLip.getAttribute("data-active"), "true");
  assert.equal(bottomLip.getAttribute("data-active"), "true");
  assert.match(thumb.style.transform, /translateY/);

  // Scroll to bottom: bottom lip folds away
  viewport.scrollTop = 400;
  await flush(() => {
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  await wait(450);
  assert.equal(bottomLip.getAttribute("data-active"), "false");
  assert.equal(topLip.getAttribute("data-active"), "true");

  // Drag thumb up to scroll back
  const bar = container.querySelector('[data-fold-scrollbar="vertical"]');
  bar.dataset.testHeight = "100";
  await pointer(thumb, "pointerdown", { clientY: 80, pointerId: 1 });
  await pointer(window, "pointermove", { clientY: 30, pointerId: 1 });
  await pointer(window, "pointerup", { clientY: 30, pointerId: 1 });
  assert.ok(viewport.scrollTop < 400);
});

test("FoldScrollArea supports horizontal FoldScrollBar, RTL direction, disabled state, and reduced motion", async () => {
  setReducedMotion(true);
  const container = await render(
    React.createElement(
      FoldDirection,
      { dir: "rtl" },
      React.createElement(
        FoldScrollArea,
        { label: "Wide sheet", orientation: "both", disabled: true },
        React.createElement("div", null, "Wide RTL content"),
        React.createElement(FoldScrollBar, { orientation: "horizontal" }),
      ),
    ),
  );

  const root = container.querySelector('[data-fold-component="scroll-area"]');
  const viewport = container.querySelector(".fold-scroll-viewport");
  const hbar = container.querySelector('[data-fold-scrollbar="horizontal"]');
  assert.equal(root.getAttribute("data-disabled"), "true");
  assert.equal(viewport.getAttribute("tabindex"), "-1");
  assert.ok(hbar);

  setScrollMetrics(viewport, {
    scrollHeight: 400,
    clientHeight: 100,
    scrollTop: 150,
    scrollWidth: 600,
    clientWidth: 200,
    scrollLeft: -100,
  });
  await flush(() => {
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  const topLip = container.querySelector('.fold-scroll-lip[data-edge="top"]');
  assert.equal(topLip.style.transform, "");
});
