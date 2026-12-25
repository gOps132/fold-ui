import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldRadioGroup, FoldRadioGroupItem } = await import(
  "@/registry/fold-ui/fold-radio-group/fold-radio-group"
);

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("a radio group uses native radio inputs inside role radiogroup and submits in a form", async () => {
  const seen = [];
  const box = await render(
    h(
      "form",
      null,
      h(
        FoldRadioGroup,
        { name: "fibre", defaultValue: "kozo", "aria-label": "Fibre", onValueChange: (v) => seen.push(v) },
        h(FoldRadioGroupItem, { value: "kozo", label: "Kozo", detail: "Long mulberry fibre" }),
        h(FoldRadioGroupItem, { value: "gampi", label: "Gampi" }),
        h(FoldRadioGroupItem, { value: "mitsumata", label: "Mitsumata", disabled: true }),
      ),
    ),
  );
  const group = box.querySelector('[role="radiogroup"]');
  assert.ok(group);
  const inputs = [...box.querySelectorAll('input[type="radio"]')];
  assert.equal(inputs.length, 3);
  assert.equal(inputs[0].checked, true);
  assert.equal(inputs[2].disabled, true);
  assert.equal(new window.FormData(box.querySelector("form")).get("fibre"), "kozo");

  await click(inputs[1]);
  assert.equal(inputs[1].checked, true);
  assert.equal(inputs[0].checked, false);
  assert.deepEqual(seen, ["gampi"]);
  assert.equal(new window.FormData(box.querySelector("form")).get("fibre"), "gampi");

  // Disabled item cannot be chosen
  await click(inputs[2]);
  assert.equal(inputs[1].checked, true);
});

test("arrow keys move focus and selection, skipping disabled items and wrapping", async () => {
  const box = await render(
    h(
      FoldRadioGroup,
      { defaultValue: "a", "aria-label": "Sheet" },
      h(FoldRadioGroupItem, { value: "a", label: "A" }),
      h(FoldRadioGroupItem, { value: "b", label: "B", disabled: true }),
      h(FoldRadioGroupItem, { value: "c", label: "C" }),
    ),
  );
  const [a, , c] = box.querySelectorAll('input[type="radio"]');
  await focus(a);
  assertFocus(a);
  await key(a, "ArrowDown");
  assertFocus(c);
  assert.equal(c.checked, true);
  await key(c, "ArrowDown");
  assertFocus(a);
  assert.equal(a.checked, true);
  await key(a, "ArrowUp");
  assertFocus(c);
  assert.equal(c.checked, true);
});

test("controlled radio group follows value prop, and supports external labels + ref + className", async () => {
  const groupRef = React.createRef();
  const itemRef = React.createRef();
  const seen = [];
  const box = await render(
    h(
      FoldRadioGroup,
      { ref: groupRef, value: "one", onValueChange: (v) => seen.push(v), className: "my-rg", "aria-label": "Pick" },
      h("div", null, h(FoldRadioGroupItem, { ref: itemRef, value: "one", id: "r-one" }), h("label", { htmlFor: "r-one" }, "One")),
      h("div", null, h(FoldRadioGroupItem, { value: "two", id: "r-two" }), h("label", { htmlFor: "r-two" }, "Two")),
    ),
  );
  assert.equal(groupRef.current, box.querySelector('[role="radiogroup"]'));
  assert.ok(groupRef.current.className.includes("my-rg"));
  const [one, two] = box.querySelectorAll('input[type="radio"]');
  assert.equal(itemRef.current, one);
  await click(two);
  assert.deepEqual(seen, ["two"]);
  // Controlled prop stayed "one"
  assert.equal(one.checked, true);
});

test("radio paper flap is hidden from screen readers, turns when checked, and cross-fades under reduced motion", async () => {
  const box = await render(
    h(
      FoldRadioGroup,
      { defaultValue: "a", "aria-label": "Paper" },
      h(FoldRadioGroupItem, { value: "a", label: "A" }),
      h(FoldRadioGroupItem, { value: "b", label: "B" }),
    ),
  );
  const flaps = box.querySelectorAll("[data-fold-paper]");
  assert.equal(flaps.length, 2);
  for (const f of flaps) assert.ok(f.closest('[aria-hidden="true"]'));
  const [, b] = box.querySelectorAll('input[type="radio"]');
  await click(b);
  await wait(400);
  assert.match(flaps[1].style.transform, /rotateY\(/);
  await cleanup();

  setReducedMotion(true);
  const reduced = await render(
    h(
      FoldRadioGroup,
      { defaultValue: "a", "aria-label": "Paper" },
      h(FoldRadioGroupItem, { value: "a", label: "A" }),
      h(FoldRadioGroupItem, { value: "b", label: "B" }),
    ),
  );
  assert.doesNotMatch(reduced.innerHTML, /rotate/);
});
