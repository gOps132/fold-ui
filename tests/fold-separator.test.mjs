import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import { FoldSeparator } from "../registry/fold-ui/fold-separator/fold-separator.tsx";

test.afterEach(cleanup);

test("FoldSeparator defaults to decorative horizontal crease", async () => {
  const container = await render(React.createElement(FoldSeparator));
  const el = container.querySelector('[data-fold-component="separator"]');
  assert.ok(el);
  assert.equal(el.getAttribute("role"), "none");
  assert.equal(el.getAttribute("aria-orientation"), null);
  assert.equal(el.getAttribute("data-orientation"), "horizontal");
  assert.ok(el.classList.contains("fold-sep"));
});

test("FoldSeparator exposes separator role and orientation when non-decorative", async () => {
  const container = await render(
    React.createElement(FoldSeparator, { decorative: false, orientation: "vertical" }),
  );
  const el = container.querySelector('[role="separator"]');
  assert.ok(el);
  assert.equal(el.getAttribute("aria-orientation"), "vertical");
  assert.equal(el.getAttribute("data-orientation"), "vertical");
});

test("FoldSeparator renders an optional label flanked by crease lines", async () => {
  const container = await render(
    React.createElement(FoldSeparator, { decorative: false, label: "Fold here" }),
  );
  const el = container.querySelector('[role="separator"]');
  assert.ok(el);
  assert.equal(el.getAttribute("data-labelled"), "true");
  assert.match(el.textContent ?? "", /Fold here/);
});

test("FoldSeparator passes className, ref, and disabled state through", async () => {
  const ref = React.createRef();
  const container = await render(
    React.createElement(FoldSeparator, {
      ref,
      disabled: true,
      className: "my-sep",
      variant: "mountain",
    }),
  );
  assert.ok(ref.current instanceof HTMLElement);
  assert.ok(ref.current.classList.contains("my-sep"));
  assert.equal(ref.current.getAttribute("data-disabled"), "true");
  assert.equal(ref.current.getAttribute("data-variant"), "mountain");
  assert.equal(container.querySelector('[data-fold-component="separator"]'), ref.current);
});
