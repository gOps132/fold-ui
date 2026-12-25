import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";
const { FoldAlert, FoldAlertTitle, FoldAlertDescription, FoldAlertAction } = await import(
  "@/registry/fold-ui/fold-alert/fold-alert"
);

afterEach(async () => { await cleanup(); });
const h = React.createElement;

test("an alert renders with role alert, title, description and optional action", async () => {
  const box = await render(
    h(
      FoldAlert,
      null,
      h(FoldAlertTitle, null, "Paper low"),
      h(FoldAlertDescription, null, "Five sheets of kozo left in stock."),
      h(FoldAlertAction, null, h("button", { type: "button" }, "Reorder")),
    ),
  );
  const alert = box.querySelector('[role="alert"]');
  assert.ok(alert);
  assert.equal(alert.getAttribute("data-variant"), "default");
  assert.equal(alert.querySelector("[data-slot='alert-title']").textContent, "Paper low");
  assert.equal(alert.querySelector("[data-slot='alert-description']").textContent, "Five sheets of kozo left in stock.");
  assert.equal(alert.querySelector("[data-slot='alert-action'] button").textContent, "Reorder");
});

test("destructive variant sets data-variant and passes className, role and ref", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldAlert,
      { ref, variant: "destructive", role: "status", className: "custom-alert" },
      h(FoldAlertTitle, null, "Order failed"),
      h(FoldAlertDescription, null, "Card was declined."),
    ),
  );
  const el = box.querySelector('[role="status"]');
  assert.ok(el);
  assert.equal(ref.current, el);
  assert.equal(el.getAttribute("data-variant"), "destructive");
  assert.ok(el.className.includes("custom-alert"));
});

test("an alert is static with no folding animation transforms", async () => {
  const box = await render(
    h(
      FoldAlert,
      null,
      h(FoldAlertTitle, null, "Notice"),
      h(FoldAlertDescription, null, "Packed flat."),
    ),
  );
  assert.doesNotMatch(box.innerHTML, /rotate/);
});
