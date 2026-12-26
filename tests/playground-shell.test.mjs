import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React, window } from "./helpers/dom.mjs";

const gradient = { addColorStop() {}, setTransform() {} };
const context = new Proxy({}, {
  get: (made, name) => name in made ? made[name]
    : name === "measureText" ? () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
    : name === "getImageData" || name === "createImageData" ? (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : () => gradient,
  set: (made, name, value) => ((made[name] = value), true),
});
window.HTMLCanvasElement.prototype.getContext = () => context;
globalThis.innerWidth = window.innerWidth;
globalThis.innerHeight = window.innerHeight;
globalThis.localStorage = window.localStorage;
globalThis.matchMedia = window.matchMedia;
globalThis.devicePixelRatio = 1;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { default: PlaygroundPage } = await import("@/app/playground/page");

afterEach(() => {
  window.localStorage.clear();
  cleanup();
});

const h = React.createElement;

test("/playground renders the canvas directly with no editor tabs", async () => {
  const box = await render(h(PlaygroundPage));

  // Single screen-reader h1, SiteHeader on playground, canvas board mounted directly.
  assert.equal(box.querySelectorAll("h1").length, 1);
  assert.equal(box.querySelector("h1").textContent, "Playground");
  assert.equal(box.querySelector('[role="tab"]'), null);
  assert.equal(box.querySelector('[role="tablist"]'), null);
  assert.ok(!box.textContent.includes("One piece"));
  assert.ok(box.querySelector(".c-board"), "canvas board renders directly");
  assert.equal(box.querySelectorAll(".c-fold").length, 3, "starter sheet shows three pieces");
});
