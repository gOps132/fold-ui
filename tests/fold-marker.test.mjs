import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { FoldMarker, FoldMarkerIcon, FoldMarkerContent } = await import(
  "@/registry/fold-ui/fold-marker/fold-marker"
);

afterEach(cleanup);
const h = React.createElement;

test("renders default marker with icon, content, ref, and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldMarker,
      { ref, className: "custom-marker" },
      h(FoldMarkerIcon, null, "*"),
      h(FoldMarkerContent, null, "Switched branch"),
    ),
  );
  const el = box.querySelector('[data-slot="marker"]');
  assert.equal(ref.current, el);
  assert.equal(el.getAttribute("data-variant"), "default");
  assert.ok(el.classList.contains("fold-marker"));
  assert.ok(el.classList.contains("custom-marker"));
  const icon = box.querySelector('[data-slot="marker-icon"]');
  assert.equal(icon.getAttribute("aria-hidden"), "true");
  assert.equal(box.querySelector('[data-slot="marker-content"]').textContent, "Switched branch");
});

test("supports border and separator variants", async () => {
  const box = await render(
    h(
      "div",
      null,
      h(FoldMarker, { variant: "border" }, h(FoldMarkerContent, null, "Build finished")),
      h(FoldMarker, { variant: "separator" }, h(FoldMarkerContent, null, "Earlier today")),
    ),
  );
  const markers = box.querySelectorAll('[data-slot="marker"]');
  assert.equal(markers[0].getAttribute("data-variant"), "border");
  assert.equal(markers[1].getAttribute("data-variant"), "separator");
  assert.equal(markers[1].textContent, "Earlier today");
});

test("asChild forwards ref, className, and data attributes onto child element", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldMarker,
      { ref, asChild: true, variant: "border", className: "row-mark" },
      h("li", { className: "item-li" }, h(FoldMarkerContent, null, "Archived")),
    ),
  );
  const li = box.querySelector("li");
  assert.ok(li);
  assert.equal(ref.current, li);
  assert.equal(li.getAttribute("data-slot"), "marker");
  assert.equal(li.getAttribute("data-variant"), "border");
  assert.ok(li.classList.contains("fold-marker"));
  assert.ok(li.classList.contains("row-mark"));
  assert.ok(li.classList.contains("item-li"));
});
