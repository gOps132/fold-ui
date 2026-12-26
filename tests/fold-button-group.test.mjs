import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldButtonGroup,
  FoldButtonGroupText,
  FoldButtonGroupSeparator,
} = await import("@/registry/fold-ui/fold-button-group/fold-button-group");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

test("renders a horizontal role=group with text and vertical crease separator", async () => {
  const box = await render(
    h(
      FoldButtonGroup,
      { "aria-label": "Sheet actions" },
      h(FoldButtonGroupText, null, "Sheets"),
      h("button", { type: "button" }, "Cut"),
      h(FoldButtonGroupSeparator),
      h("button", { type: "button" }, "Fold"),
    ),
  );
  const group = box.querySelector('[role="group"]');
  assert.ok(group);
  assert.equal(group.getAttribute("data-orientation"), "horizontal");
  assert.equal(group.getAttribute("aria-label"), "Sheet actions");

  const text = box.querySelector('[data-slot="button-group-text"]');
  assert.equal(text.textContent, "Sheets");

  const sep = box.querySelector('[role="separator"]');
  assert.ok(sep);
  assert.equal(sep.getAttribute("aria-orientation"), "vertical");
  assert.equal(sep.getAttribute("data-orientation"), "vertical");
});

test("supports vertical orientation and horizontal separator", async () => {
  const box = await render(
    h(
      FoldButtonGroup,
      { orientation: "vertical", "aria-label": "Zoom" },
      h("button", { type: "button" }, "+"),
      h(FoldButtonGroupSeparator, { orientation: "horizontal" }),
      h("button", { type: "button" }, "-"),
    ),
  );
  const group = box.querySelector('[role="group"]');
  assert.equal(group.getAttribute("data-orientation"), "vertical");
  const sep = box.querySelector('[role="separator"]');
  assert.equal(sep.getAttribute("aria-orientation"), "horizontal");
});

test("supports asChild on FoldButtonGroupText and forwards ref and className", async () => {
  const groupRef = React.createRef();
  const labelRef = React.createRef();
  const box = await render(
    h(
      FoldButtonGroup,
      { ref: groupRef, className: "extra-group" },
      h(
        FoldButtonGroupText,
        { asChild: true, className: "extra-text" },
        h("label", { ref: labelRef, htmlFor: "qty" }, "Qty"),
      ),
      h("input", { id: "qty", type: "text" }),
    ),
  );
  const group = box.querySelector('[role="group"]');
  const label = box.querySelector("label");
  assert.equal(groupRef.current, group);
  assert.equal(labelRef.current, label);
  assert.ok(group.className.includes("extra-group"));
  assert.ok(label.className.includes("fold-button-group-text"));
  assert.ok(label.className.includes("extra-text"));
  assert.equal(label.getAttribute("for"), "qty");
});
