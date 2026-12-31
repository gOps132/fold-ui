// A small DOM for component tests: jsdom, React's act, and the helpers the
// tests share. Import this before any component.
import { after } from "node:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
const { window } = dom;
for (const key of [
  "window", "document", "navigator", "HTMLElement", "Element", "Node", "Event", "KeyboardEvent", "MouseEvent",
  "PointerEvent", "FocusEvent", "CustomEvent", "MutationObserver", "getComputedStyle",
  "HTMLInputElement", "HTMLButtonElement", "SVGElement", "DOMRect",
]) {
  if (window[key] !== undefined) Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true });
}
// jsdom's frame timer would keep the test process alive.
after(() => window.close());
// Frames on Node's clock: jsdom stamps its own with a different time origin, and the springs compare the two.
globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 8);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame = clearTimeout;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.HTMLElement.prototype.scrollIntoView ??= () => {};
// jsdom has no layout; give everything a plausible box so placement code runs.
window.HTMLElement.prototype.getBoundingClientRect = function () {
  const w = Number(this.dataset?.testWidth ?? 100), h = Number(this.dataset?.testHeight ?? 30);
  return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h, toJSON() {} };
};
Object.defineProperty(window.HTMLElement.prototype, "offsetWidth", { get() { return Number(this.dataset?.testWidth ?? 100); } });
Object.defineProperty(window.HTMLElement.prototype, "offsetHeight", { get() { return Number(this.dataset?.testHeight ?? 30); } });

/** Make `(prefers-reduced-motion: reduce)` match or not. */
let reduced = false;
const listeners = new Set();
window.matchMedia = (query) => ({
  matches: /reduce/.test(query) ? reduced : false,
  media: query,
  addEventListener: (_, fn) => listeners.add(fn),
  removeEventListener: (_, fn) => listeners.delete(fn),
  addListener() {}, removeListener() {}, dispatchEvent() { return false; },
});
globalThis.matchMedia = window.matchMedia;
export function setReducedMotion(value) {
  reduced = value;
  listeners.forEach((fn) => fn());
}

const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { act } = React;

const mounted = [];
/** Render an element into the document; returns the container. */
export async function render(element) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  mounted.push({ root, container });
  return container;
}
/** Render again into a container that `render` gave. */
export async function rerender(container, element) {
  const { root } = mounted.find((entry) => entry.container === container);
  await act(async () => root.render(element));
}
export async function cleanup() {
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  document.body.innerHTML = "";
}
export const flush = (fn) => act(async () => { await fn?.(); });
export const key = (target, k, init = {}) =>
  act(async () => {
    target.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));
  });
export const click = (target) => act(async () => { target.click(); });
export const focus = (target) => act(async () => { target.focus(); });
export const blur = (target) => act(async () => { target.blur(); });
export const pointer = (target, type, init = {}) =>
  act(async () => {
    const event = new window.Event(type, { bubbles: true });
    for (const [key, value] of Object.entries({ pointerType: "mouse", ...init })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
  });
export const wait = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
export { React, window };
/** Identity check: `assert.equal` on two elements spends minutes printing the difference. */
export const assertFocus = (target) => {
  const now = document.activeElement;
  if (now !== target) throw new Error(`focus is on ${now?.tagName} "${now?.getAttribute("aria-label") ?? now?.textContent?.slice(0, 40)}"`);
};
