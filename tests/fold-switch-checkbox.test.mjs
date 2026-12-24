import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, render, setReducedMotion, React } from "./helpers/dom.mjs";
const { FoldSwitch } = await import("@/registry/fold-ui/fold-switch/fold-switch");
const { FoldCheckbox } = await import("@/registry/fold-ui/fold-checkbox/fold-checkbox");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

for (const [name, Piece, role] of [["switch", FoldSwitch, "switch"], ["checkbox", FoldCheckbox, null]]) {
  test(`the ${name} is a native checkbox a keyboard can reach, labelled by its text`, async () => {
    const seen = [];
    const box = await render(h(Piece, { label: "Email me", onCheckedChange: (v) => seen.push(v) }));
    const input = box.querySelector("input");
    assert.equal(input.type, "checkbox");
    assert.equal(input.getAttribute("role"), role);
    assert.equal(input.closest("label").textContent.trim(), "Email me");
    assert.equal(input.tabIndex, 0);
    await focus(input);
    assertFocus(input);
    await click(input);
    await click(input);
    assert.deepEqual(seen, [true, false]);
  });

  test(`a controlled ${name} follows its prop`, async () => {
    const box = await render(h(Piece, { label: "Email me", checked: true, onCheckedChange: () => {} }));
    const input = box.querySelector("input");
    await click(input);
    assert.equal(input.checked, true);
  });

  test(`the ${name} paper is hidden from screen readers`, async () => {
    const box = await render(h(Piece, { label: "Email me" }));
    for (const face of box.querySelectorAll("[data-fold-paper]")) assert.ok(face.closest('[aria-hidden="true"]'));
    assert.ok(box.querySelector("[data-fold-paper]"));
  });

  test(`the ${name} cross-fades without turning under reduced motion`, async () => {
    setReducedMotion(true);
    const box = await render(h(Piece, { label: "Email me" }));
    assert.doesNotMatch(box.innerHTML, /rotate/);
    assert.match(box.innerHTML, /opacity_180ms/);
  });
}
