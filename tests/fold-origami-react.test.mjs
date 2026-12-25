// `<fold-origami>` as React renders it on the client: React 19 assigns a property
// when the element has one of that name, and sets the attribute otherwise.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { React, cleanup, render, window } from "./helpers/dom.mjs";

// What a browser has and jsdom does not. `scroll` is a method of every element.
const scrolls = [];
window.Element.prototype.scroll = function (...args) { scrolls.push(args); };
Object.defineProperty(window.Element.prototype, "part", { get: () => ({ add() {} }), configurable: true });
globalThis.CSSStyleSheet = class { replaceSync() {} };
globalThis.customElements = window.customElements;

const { ATTRIBUTES, STEP_ATTRIBUTES, defineFoldOrigami } = await import("../registry/fold-ui/lib/fold-ui/origami/element.ts");

const h = React.createElement;
const fold = async (props, tag = "fold-origami") => (await render(h(tag, props))).firstChild;

afterEach(cleanup);

/** Renders before the element is defined, as React does when the definition waits for an effect. */
async function early(tag) {
  const el = await fold({ scroll: "section" }, tag);
  defineFoldOrigami(tag);
  await Promise.resolve();
  return el;
}

test("an element rendered before it is defined gets the scroll attribute on definition", async () => {
  const el = await early("fold-early");
  assert.equal(el.getAttribute("scroll"), "section");
  el.scroll(0, 10);
  assert.deepEqual(scrolls.pop(), [0, 10]);
});

test("the scroll prop sets the attribute and leaves the native scroll() method", async () => {
  defineFoldOrigami();
  for (const [value, attribute] of [["section", "section"], ["", ""], [true, ""], [false, null], [undefined, null]]) {
    const el = await fold({ scroll: value });
    assert.equal(el.getAttribute("scroll"), attribute, `scroll={${JSON.stringify(value)}}`);
    el.scroll(1, 2);
    assert.deepEqual(scrolls.pop(), [1, 2]);
  }
});

test("a scroll prop taken away takes the attribute with it", async () => {
  defineFoldOrigami();
  const { createRoot } = await import("react-dom/client");
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await React.act(async () => root.render(h("fold-origami", { scroll: "section" })));
  await React.act(async () => root.render(h("fold-origami", {})));
  assert.equal(container.firstChild.hasAttribute("scroll"), false);
  assert.equal(typeof container.firstChild.scroll, "function");
  await React.act(async () => root.unmount());
});

test("plain HTML keeps scroll=\"selector\" and a callable scroll()", () => {
  defineFoldOrigami();
  document.body.innerHTML = '<fold-origami scroll="section"></fold-origami>';
  const el = document.body.firstChild;
  assert.equal(el.getAttribute("scroll"), "section");
  el.scroll(3, 4);
  assert.deepEqual(scrolls.pop(), [3, 4]);
});

test("no other attribute shares its name with something elements already have", () => {
  const plain = document.createElement("x-plain");
  assert.deepEqual([...ATTRIBUTES, ...STEP_ATTRIBUTES].filter((name) => name in plain), ["scroll"]);
});
