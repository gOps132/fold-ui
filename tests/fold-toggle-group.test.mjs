import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldToggleGroup, FoldToggleGroupItem } = await import(
  "@/registry/fold-ui/fold-toggle-group/fold-toggle-group"
);

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("single toggle group toggles one active item, supports deselection and form submission", async () => {
  const seen = [];
  const box = await render(
    h(
      "form",
      null,
      h(
        FoldToggleGroup,
        { type: "single", name: "align", defaultValue: "left", "aria-label": "Alignment", onValueChange: (v) => seen.push(v) },
        h(FoldToggleGroupItem, { value: "left" }, "Left"),
        h(FoldToggleGroupItem, { value: "center" }, "Center"),
        h(FoldToggleGroupItem, { value: "right", disabled: true }, "Right"),
      ),
    ),
  );
  const group = box.querySelector('[role="group"]');
  assert.ok(group);
  const [left, center, right] = box.querySelectorAll("button");
  assert.equal(left.getAttribute("aria-pressed"), "true");
  assert.equal(center.getAttribute("aria-pressed"), "false");
  assert.equal(right.disabled, true);
  assert.equal(new window.FormData(box.querySelector("form")).get("align"), "left");

  await click(center);
  assert.equal(left.getAttribute("aria-pressed"), "false");
  assert.equal(center.getAttribute("aria-pressed"), "true");
  assert.equal(new window.FormData(box.querySelector("form")).get("align"), "center");

  // Clicking active item deselects it
  await click(center);
  assert.equal(center.getAttribute("aria-pressed"), "false");
  assert.deepEqual(seen, ["center", ""]);

  // Disabled item cannot toggle
  await click(right);
  assert.equal(right.getAttribute("aria-pressed"), "false");
});

test("multiple toggle group allows several pressed items and controlled value", async () => {
  const seen = [];
  function Demo() {
    const [vals, setVals] = React.useState(["bold"]);
    return h(
      "form",
      null,
      h(
        FoldToggleGroup,
        {
          type: "multiple",
          name: "marks",
          value: vals,
          onValueChange: (next) => {
            seen.push(next);
            setVals(next);
          },
          "aria-label": "Marks",
        },
        h(FoldToggleGroupItem, { value: "bold" }, "Bold"),
        h(FoldToggleGroupItem, { value: "italic" }, "Italic"),
      ),
    );
  }
  const box = await render(h(Demo));
  const [bold, italic] = box.querySelectorAll("button");
  assert.equal(bold.getAttribute("aria-pressed"), "true");
  await click(italic);
  assert.equal(bold.getAttribute("aria-pressed"), "true");
  assert.equal(italic.getAttribute("aria-pressed"), "true");
  assert.deepEqual(new window.FormData(box.querySelector("form")).getAll("marks"), ["bold", "italic"]);
  await click(bold);
  assert.equal(bold.getAttribute("aria-pressed"), "false");
  assert.deepEqual(seen, [["bold", "italic"], ["italic"]]);
});

test("roving keyboard navigation moves focus with arrows, Home and End, skipping disabled", async () => {
  const groupRef = React.createRef();
  const itemRef = React.createRef();
  const box = await render(
    h(
      FoldToggleGroup,
      { ref: groupRef, type: "single", defaultValue: "a", className: "my-tg", "aria-label": "Tools" },
      h(FoldToggleGroupItem, { ref: itemRef, value: "a" }, "A"),
      h(FoldToggleGroupItem, { value: "b", disabled: true }, "B"),
      h(FoldToggleGroupItem, { value: "c" }, "C"),
    ),
  );
  assert.equal(groupRef.current, box.querySelector('[role="group"]'));
  assert.ok(groupRef.current.className.includes("my-tg"));
  const [a, , c] = box.querySelectorAll("button");
  assert.equal(itemRef.current, a);
  await focus(a);
  assertFocus(a);
  await key(a, "ArrowRight");
  assertFocus(c);
  await key(c, "Home");
  assertFocus(a);
  await key(a, "End");
  assertFocus(c);
});

test("toggle paper flap turns on press and cross-fades under reduced motion", async () => {
  const box = await render(
    h(
      FoldToggleGroup,
      { type: "single", "aria-label": "Style" },
      h(FoldToggleGroupItem, { value: "a" }, "A"),
    ),
  );
  const btn = box.querySelector("button");
  const flap = box.querySelector("[data-fold-paper]");
  assert.ok(flap.closest('[aria-hidden="true"]'));
  await click(btn);
  await wait(400);
  assert.match(flap.style.transform, /rotateX\(/);
  await cleanup();

  setReducedMotion(true);
  const reduced = await render(
    h(
      FoldToggleGroup,
      { type: "single", defaultValue: "a", "aria-label": "Style" },
      h(FoldToggleGroupItem, { value: "a" }, "A"),
    ),
  );
  assert.doesNotMatch(reduced.innerHTML, /rotate/);
});
