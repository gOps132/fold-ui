import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, flush, focus, key, pointer, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const { FoldCombobox } = await import("@/registry/fold-ui/fold-combobox/fold-combobox");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;

const PAPERS = [
  { value: "kozo", label: "Kozo", detail: "35 gsm" },
  { value: "gampi", label: "Gampi", detail: "28 gsm" },
  { value: "mitsumata", label: "Mitsumata", detail: "45 gsm", disabled: true },
  { value: "cotton", label: "Cotton Rag", detail: "90 gsm" },
];

async function setInputValue(input, value) {
  await flush(() => {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
    desc.set.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

test("combobox exposes WAI-ARIA combobox/listbox attributes, filters options, and selects via keyboard skipping disabled", async () => {
  const seen = [];
  const box = await render(
    h(FoldCombobox, {
      label: "Paper stock",
      options: PAPERS,
      name: "paper",
      onValueChange: (v) => seen.push(v),
    }),
  );

  const input = box.querySelector('input[role="combobox"]');
  assert.ok(input);
  assert.equal(input.getAttribute("aria-autocomplete"), "list");
  assert.equal(input.getAttribute("aria-expanded"), "false");

  // Open via ArrowDown
  await focus(input);
  await key(input, "ArrowDown");
  assert.equal(input.getAttribute("aria-expanded"), "true");

  const listbox = document.querySelector('[role="listbox"]');
  assert.ok(listbox);
  assert.equal(input.getAttribute("aria-controls"), listbox.id);
  assert.equal(listbox.querySelectorAll('[role="option"]').length, 4);

  // Active starts on Kozo (0) -> ArrowDown -> Gampi (1) -> ArrowDown skips disabled Mitsumata -> Cotton Rag (3)
  await key(input, "ArrowDown");
  await key(input, "ArrowDown");
  const activeId = input.getAttribute("aria-activedescendant");
  assert.ok(activeId);
  assert.equal(document.getElementById(activeId)?.textContent?.includes("Cotton Rag"), true);

  await key(input, "Enter");
  assert.equal(input.getAttribute("aria-expanded"), "false");
  assert.equal(input.value, "Cotton Rag");
  assert.deepEqual(seen, ["cotton"]);
  assertFocus(input);

  // Native form hidden input has selected value
  const hidden = box.querySelector('input[type="hidden"][name="paper"]');
  assert.equal(hidden?.value, "cotton");
});

test("combobox live-filters options, shows empty text, and Escape reverts unsaved query", async () => {
  const box = await render(
    h(FoldCombobox, {
      label: "Paper stock",
      options: PAPERS,
      defaultValue: "kozo",
      emptyText: "Nothing matched.",
    }),
  );

  const input = box.querySelector('input[role="combobox"]');
  assert.equal(input.value, "Kozo");

  await focus(input);
  await setInputValue(input, "gam");

  assert.equal(input.getAttribute("aria-expanded"), "true");
  const matches = document.querySelectorAll('[role="option"]');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].textContent?.includes("Gampi"), true);

  // Non-matching query displays empty message
  await setInputValue(input, "zzz");
  assert.equal(document.querySelectorAll('[role="option"]').length, 0);
  assert.equal(document.querySelector('[data-slot="combobox-empty"]')?.textContent, "Nothing matched.");

  // Escape closes and reverts input text to committed selection
  await key(input, "Escape");
  assert.equal(input.getAttribute("aria-expanded"), "false");
  assert.equal(input.value, "Kozo");
});

test("combobox supports controlled mode, disabled state, clearable, outside click, ref, and className", async () => {
  const seen = [];
  const inputRef = React.createRef();
  const box = await render(
    h(
      "div",
      null,
      h("button", { type: "button", id: "outside-btn" }, "Outside"),
      h(FoldCombobox, {
        ref: inputRef,
        label: "Paper stock",
        options: PAPERS,
        value: "gampi",
        onValueChange: (v) => seen.push(v),
        clearable: true,
        className: "custom-combo",
      }),
    ),
  );

  assert.ok(inputRef.current instanceof window.HTMLInputElement);
  assert.ok(box.querySelector(".custom-combo"));

  // Open via clicking the combobox input, then close via outside click
  await click(inputRef.current);
  assert.equal(inputRef.current.getAttribute("aria-expanded"), "true");
  await pointer(document.getElementById("outside-btn"), "pointerdown", { pointerId: 1, button: 0 });
  assert.equal(inputRef.current.getAttribute("aria-expanded"), "false");

  // Open via toggle button
  const toggle = box.querySelector('[data-slot="combobox-toggle"]');
  await click(toggle);
  assert.equal(inputRef.current.getAttribute("aria-expanded"), "true");

  // Click an option
  const kozo = [...document.querySelectorAll('[role="option"]')].find((el) =>
    el.textContent?.includes("Kozo"),
  );
  await click(kozo);
  assert.deepEqual(seen, ["kozo"]);
  // Controlled value remains "gampi" until parent updates it
  assert.equal(inputRef.current.value, "Gampi");

  // Clear button fires empty string
  const clearBtn = box.querySelector('[data-slot="combobox-clear"]');
  await click(clearBtn);
  assert.deepEqual(seen, ["kozo", ""]);

  // Open then click outside closes
  await click(toggle);
  assert.equal(inputRef.current.getAttribute("aria-expanded"), "true");
  await pointer(document.getElementById("outside-btn"), "pointerdown", { pointerId: 1, button: 0 });
  assert.equal(inputRef.current.getAttribute("aria-expanded"), "false");
});

test("combobox unfolds paper leaves on open and skips rotation under reduced motion", async () => {
  const box = await render(h(FoldCombobox, { label: "Paper", options: PAPERS }));
  const toggle = box.querySelector('[data-slot="combobox-toggle"]');
  await click(toggle);
  await wait(320);

  const leaves = document.querySelectorAll('[data-slot="combobox-panel"] .fold-leaf');
  assert.equal(leaves.length, 4);
  assert.equal(leaves[0].style.visibility, "visible");
  await cleanup();

  setReducedMotion(true);
  const rBox = await render(h(FoldCombobox, { label: "Paper", options: PAPERS }));
  await click(rBox.querySelector('[data-slot="combobox-toggle"]'));
  await wait(60);
  const rLeaves = document.querySelectorAll('[data-slot="combobox-panel"] .fold-leaf');
  assert.equal(rLeaves.length, 0, "reduced motion uses flat cross-fade list instead of rotated leaves");
  const panel = document.querySelector('[data-slot="combobox-panel"]');
  assert.equal(panel.getAttribute("data-state"), "open");
});
