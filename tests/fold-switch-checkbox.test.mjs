import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, pointer, render, setReducedMotion, React } from "./helpers/dom.mjs";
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

for (const [name, Piece] of [["switch", FoldSwitch], ["checkbox", FoldCheckbox]]) {
  test(`a ${name} can carry a line of detail under its label`, async () => {
    const box = await render(h(Piece, { label: "Kozo", detail: "Long fibre, strong" }));
    const small = box.querySelector("label small");
    assert.equal(small.textContent, "Long fibre, strong");
    assert.equal(small.closest('[aria-hidden="true"]'), null);
  });
}

async function drag(track, from, to) {
  await pointer(track, "pointerdown", { clientX: from, pointerId: 1, button: 0 });
  await pointer(track, "pointermove", { clientX: to, pointerId: 1 });
  await pointer(track, "pointerup", { clientX: to, pointerId: 1 });
  await click(track); // the browser clicks after a drag too
}

test("the switch can be dragged over, and dragging short of halfway leaves it", async () => {
  const seen = [];
  const box = await render(h(FoldSwitch, { label: "Gift wrap", onCheckedChange: (v) => seen.push(v) }));
  const input = box.querySelector("input"), track = box.querySelector("[data-fold-track]");
  await drag(track, 0, 30);
  assert.equal(input.checked, false);
  await drag(track, 0, 120);
  assert.equal(input.checked, true);
  await drag(track, 120, 160); // further the same way
  assert.equal(input.checked, true);
  await drag(track, 120, 0);
  assert.equal(input.checked, false);
  assert.deepEqual(seen, [true, false]);
});

test("a plain click on the switch track flips it, and a disabled one stays", async () => {
  const box = await render(h("div", null, h(FoldSwitch, { label: "A" }), h(FoldSwitch, { label: "B", disabled: true })));
  const [a, b] = box.querySelectorAll("input"), [ta, tb] = box.querySelectorAll("[data-fold-track]");
  await click(ta);
  await drag(tb, 0, 120);
  assert.deepEqual([a.checked, b.checked], [true, false]);
});
