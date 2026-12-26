import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import { FoldAspectRatio } from "../registry/fold-ui/fold-aspect-ratio/fold-aspect-ratio.tsx";

test.afterEach(cleanup);

test("FoldAspectRatio defaults to 16/9 and holds children inside the frame", async () => {
  const container = await render(
    React.createElement(
      FoldAspectRatio,
      null,
      React.createElement("div", { "data-child": "yes" }, "Sheet"),
    ),
  );
  const el = container.querySelector('[data-fold-component="aspect-ratio"]');
  assert.ok(el);
  assert.ok(el.classList.contains("fold-aspect"));
  const ratio = Number(el.style.getPropertyValue("--fold-aspect-ratio"));
  assert.ok(Math.abs(ratio - 16 / 9) < 0.001);
  assert.ok(el.querySelector('[data-child="yes"]'));
});

test("FoldAspectRatio applies custom ratios and guards invalid values", async () => {
  const container = await render(
    React.createElement(
      "div",
      null,
      React.createElement(FoldAspectRatio, { ratio: 4 / 3, id: "four-three" }),
      React.createElement(FoldAspectRatio, { ratio: 0, id: "zero-ratio" }),
      React.createElement(FoldAspectRatio, { ratio: -2, id: "neg-ratio" }),
    ),
  );
  const a = container.querySelector("#four-three");
  const b = container.querySelector("#zero-ratio");
  const c = container.querySelector("#neg-ratio");
  assert.ok(Math.abs(Number(a.style.getPropertyValue("--fold-aspect-ratio")) - 4 / 3) < 0.001);
  assert.ok(Math.abs(Number(b.style.getPropertyValue("--fold-aspect-ratio")) - 16 / 9) < 0.001);
  assert.ok(Math.abs(Number(c.style.getPropertyValue("--fold-aspect-ratio")) - 16 / 9) < 0.001);
});

test("FoldAspectRatio passes ref, className, framed, and disabled props through", async () => {
  const ref = React.createRef();
  const container = await render(
    React.createElement(FoldAspectRatio, {
      ref,
      ratio: 1,
      framed: false,
      disabled: true,
      className: "square-cut",
      "aria-label": "Square paper specimen",
    }),
  );
  assert.ok(ref.current instanceof HTMLElement);
  assert.equal(ref.current, container.querySelector('[data-fold-component="aspect-ratio"]'));
  assert.ok(ref.current.classList.contains("square-cut"));
  assert.equal(ref.current.getAttribute("data-framed"), "false");
  assert.equal(ref.current.getAttribute("data-disabled"), "true");
  assert.equal(ref.current.getAttribute("aria-label"), "Square paper specimen");
});
