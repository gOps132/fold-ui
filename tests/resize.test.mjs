// A narrower page changes what a piece measures. jsdom has no layout, so the test sets the
// sizes and tells whoever is watching that they changed.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, flush, render, wait, React, window } from "./helpers/dom.mjs";

const watched = new Set();
globalThis.ResizeObserver = window.ResizeObserver = class {
  constructor(fn) { this.fn = fn; this.seen = new Set(); }
  observe(el) { this.seen.add(el); watched.add(this); }
  unobserve(el) { this.seen.delete(el); }
  disconnect() { watched.delete(this); }
};
const resize = () => flush(() => watched.forEach((o) => o.seen.size && o.fn([...o.seen].map((target) => ({ target })), o)));

const { PleatBox } = await import("@/registry/fold-ui/lib/fold-ui/fold-mechanics");
const { FoldAccordion } = await import("@/registry/fold-ui/fold-accordion/fold-accordion");
const { FoldProgress } = await import("@/registry/fold-ui/fold-progress/fold-progress");

afterEach(cleanup);
const h = React.createElement;
const tall = (panels, px) => panels.forEach((p) => { p.dataset.testHeight = String(px); });

test("an open pleat box follows its panels when they rewrap", async () => {
  const box = (await render(h(PleatBox, { open: true }, [h("p", { key: 1 }, "one"), h("p", { key: 2 }, "two")]))).firstChild;
  assert.equal(box.style.height, "60px");
  tall([...box.children], 80);
  await resize();
  assert.equal(box.style.height, "160px");
});

test("an open accordion follows its pleats when they rewrap", async () => {
  const page = await render(h(FoldAccordion, { defaultOpenId: "a", items: [{ id: "a", title: "A", pleats: ["one", "two"] }] }));
  const box = page.querySelector(".fold-accordion-pleats");
  tall([...box.children], 100);
  await resize();
  assert.equal(box.style.height, "200px");
});

/** Where each part starts along the strip. */
const starts = (page) => [...page.querySelectorAll("[data-fold-part]")].map((p) => Math.round(Number(p.style.transform.match(/translate3d\((.+?)px/)[1])));
const strip = (page) => page.querySelector('[role="progressbar"]').firstChild;

test("a progress strip is laid out again when its width changes", async () => {
  const page = await render(h(FoldProgress, { label: "Upload", value: 100, parts: 4 }));
  for (const width of [1200, 360]) {
    strip(page).dataset.testWidth = String(width);
    await resize();
    assert.deepEqual(starts(page), [0, 1, 2, 3].map((i) => (i * width) / 4));
  }
});

test("a progress strip is laid out again when the number of parts changes", async () => {
  const at = (parts) => h(FoldProgress, { label: "Upload", value: 0, parts });
  let setParts;
  const Page = () => { const [parts, set] = React.useState(4); setParts = set; return at(parts); };
  const page = await render(h(Page));
  strip(page).dataset.testWidth = "800";
  await resize();
  await flush(() => setParts(8));
  await wait(50);
  const want = await render(at(8));
  strip(want).dataset.testWidth = "800";
  await resize();
  assert.deepEqual(starts(page), starts(want));
});

const { FoldField } = await import("@/registry/fold-ui/fold-field/fold-field");
const { FoldMenu } = await import("@/registry/fold-ui/fold-menu/fold-menu");
const { FoldTooltip } = await import("@/registry/fold-ui/fold-tooltip/fold-tooltip");

const narrowTo = async (width) => {
  Object.defineProperty(window.document.documentElement, "clientWidth", { configurable: true, value: width });
  await flush(() => window.dispatchEvent(new window.Event("resize")));
  await resize();
};

test("a field's error slip grows when its words rewrap", async () => {
  const page = await render(h(FoldField, { label: "Email", error: "A long message" }, (props) => h("input", props)));
  const field = page.firstChild;
  assert.equal(field.style.getPropertyValue("--fold-leaf"), "52px");
  field.querySelectorAll(".fold-field-slip span").forEach((el) => { el.dataset.testHeight = "90"; });
  await resize();
  assert.equal(field.style.getPropertyValue("--fold-leaf"), "106px");
});

test("an open menu stays on the screen when the page narrows", async () => {
  await narrowTo(1200);
  const page = await render(h(FoldMenu, { label: "Sheet", items: [{ id: "a", label: "A" }] }));
  await flush(() => page.querySelector("button").click());
  const panel = page.querySelector('[role="menu"]').closest(".absolute");
  panel.getBoundingClientRect = () => ({ left: 300, right: 500 });
  await narrowTo(360);
  assert.equal(panel.style.transform, "translateX(-148px)");
});

test("an open tooltip stays on the screen when the page narrows", async () => {
  await narrowTo(1200);
  const page = await render(h(FoldTooltip, { content: "Words" }, h("button", { type: "button" }, "Why")));
  const root = page.querySelector('[data-fold-component="tooltip"]');
  root.getBoundingClientRect = () => ({ left: 300, width: 40, top: 500, right: 340 });
  await flush(() => root.querySelector("button").focus());
  const tag = () => page.ownerDocument.querySelector('[role="tooltip"]');
  assert.match(tag().style.transform, /\+ 0px/);
  await narrowTo(340);
  assert.match(tag().style.transform, /-42px/);
});
