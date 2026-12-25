import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { FoldLabel } = await import("@/registry/fold-ui/fold-label/fold-label");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

test("renders a native label associated with a form control via htmlFor", async () => {
  const box = await render(
    h(
      "div",
      null,
      h(FoldLabel, { htmlFor: "sheet-name" }, "Paper name"),
      h("input", { id: "sheet-name", type: "text" }),
    ),
  );
  const label = box.querySelector("label");
  assert.ok(label, "renders a <label> element");
  assert.equal(label.getAttribute("for"), "sheet-name");
  assert.equal(label.textContent, "Paper name");
  assert.equal(label.getAttribute("data-slot"), "label");
});

test("marks required labels with a visual-only asterisk", async () => {
  const box = await render(h(FoldLabel, { htmlFor: "gsm", required: true }, "Weight"));
  const mark = box.querySelector('[aria-hidden="true"]');
  assert.ok(mark, "renders visual required indicator");
  assert.equal(mark.textContent, "*");
  assert.equal(box.querySelector("label").getAttribute("data-required"), "true");
});

test("passes className, ref, and disabled state through", async () => {
  const ref = React.createRef();
  const box = await render(
    h(FoldLabel, { ref, className: "custom-label", disabled: true }, "Finish"),
  );
  const label = box.querySelector("label");
  assert.equal(ref.current, label);
  assert.ok(label.className.includes("fold-label"));
  assert.ok(label.className.includes("custom-label"));
  assert.equal(label.getAttribute("data-disabled"), "true");
});
