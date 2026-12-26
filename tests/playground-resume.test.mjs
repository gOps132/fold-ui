import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { cleanup, click, render, setReducedMotion, wait, window, React } from "./helpers/dom.mjs";

// jsdom draws nothing: a context that takes any call, so the engines run as they do in a browser.
const gradient = { addColorStop() {}, setTransform() {} };
const context = new Proxy({}, {
  get: (made, name) => name in made ? made[name]
    : name === "measureText" ? () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
    : name === "getImageData" ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : () => gradient,
  set: (made, name, value) => ((made[name] = value), true),
});
window.HTMLCanvasElement.prototype.getContext = () => context;
globalThis.devicePixelRatio = 1;
globalThis.DOMMatrix = window.DOMMatrix = function () {
  const made = new Proxy({}, { get: () => () => made });
  return made;
};
globalThis.Path2D = window.Path2D = class { moveTo() {} lineTo() {} closePath() {} addPath() {} rect() {} };

const { Playground } = await import("@/app/playground/editor/playground");

afterEach(cleanup);
const h = React.createElement;

const shown = (box) => box.querySelector("output").value;
const source = (box, name) => [...box.querySelectorAll("button[aria-pressed]")].find((el) => el.firstChild.firstChild.textContent === name);
async function until(read, want) {
  for (let i = 0; i < 300 && read() !== want; i++) await wait(10);
  assert.equal(read(), want);
}

test("folded text does not hand its progress to the chain, nor a flat chain to the text", async () => {
  setReducedMotion(true);
  const box = await render(h(Playground));
  await until(() => shown(box), "100%");

  await click(source(box, "Sequence"));
  await wait(50);
  assert.equal(shown(box), "0.00 / 4");

  const scrub = box.querySelector('input[type="range"][max="4"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(scrub, "0");
    scrub.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  await click(source(box, "Text"));
  await wait(50);
  assert.equal(shown(box), "100%");
});

test("a fold still under way when One piece is left goes on from there, not from flat", async () => {
  setReducedMotion(false);
  let show;
  function Tabs() {
    const [active, setActive] = React.useState(true);
    show = setActive;
    return h(Playground, { active });
  }
  for (const name of ["Text", "Sequence"]) {
    const box = await render(h(Tabs));
    if (name === "Sequence") await click(source(box, name));
    const at = () => parseFloat(shown(box));
    for (let i = 0; i < 100 && !(at() > 0); i++) await wait(5);
    await act(async () => show(false));
    const left = at();
    assert.ok(left > 0, `${name} is under way`);
    await act(async () => show(true));
    assert.ok(at() >= left, `${name} went back from ${left} to ${at()}`);
    await cleanup();
  }
});

test("a fold left mid-way in One piece still arrives after the tab comes back", async () => {
  setReducedMotion(false);
  let show;
  function Tabs() {
    const [active, setActive] = React.useState(true);
    show = setActive;
    return h(Playground, { active });
  }
  for (const [name, full, flat] of [["Text", "100%", "0%"], ["Sequence", "4.00 / 4", "0.00 / 4"]]) {
    const box = await render(h(Tabs));
    if (name === "Sequence") await click(source(box, name));
    await until(() => shown(box), full);
    await click([...box.querySelectorAll("button")].find((el) => el.textContent === "Reverse"));
    for (let i = 0; i < 200 && shown(box) === full; i++) await wait(5);
    await act(async () => show(false));
    assert.ok(shown(box) !== flat, `${name} is under way`);
    await wait(50);
    await act(async () => show(true));
    await until(() => shown(box), flat);
    await cleanup();
  }
});
