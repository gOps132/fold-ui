import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, flush, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldCommand,
  FoldCommandDialog,
  FoldCommandInput,
  FoldCommandList,
  FoldCommandEmpty,
  FoldCommandGroup,
  FoldCommandItem,
  FoldCommandSeparator,
  FoldCommandShortcut,
} = await import("@/registry/fold-ui/fold-command/fold-command");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});
const h = React.createElement;

async function setInputValue(input, value) {
  await flush(() => {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
    desc.set.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

function samplePalette({ onSelect, ref } = {}) {
  return h(
    FoldCommand,
    { ref, className: "custom-cmd", "aria-label": "Command menu" },
    h(FoldCommandInput, { placeholder: "Type a command..." }),
    h(
      FoldCommandList,
      null,
      h(FoldCommandEmpty, null, "No commands found."),
      h(
        FoldCommandGroup,
        { heading: "Sheets" },
        h(
          FoldCommandItem,
          { value: "new-sheet", onSelect },
          "New sheet",
          h(FoldCommandShortcut, null, "N"),
        ),
        h(FoldCommandItem, { value: "trim-edge", disabled: true, onSelect }, "Trim edge"),
      ),
      h(FoldCommandSeparator),
      h(
        FoldCommandGroup,
        { heading: "Tools" },
        h(
          FoldCommandItem,
          { value: "bone-folder", keywords: ["crease"], onSelect },
          "Bone folder",
          h(FoldCommandShortcut, null, "B"),
        ),
      ),
    ),
  );
}

test("command filters items and groups, shows empty state when none match, and runs onSelect via keyboard skipping disabled", async () => {
  const picked = [];
  const cmdRef = React.createRef();
  const box = await render(samplePalette({ onSelect: (v) => picked.push(v), ref: cmdRef }));

  assert.ok(cmdRef.current instanceof HTMLElement);
  assert.ok(cmdRef.current.className.includes("custom-cmd"));

  const input = box.querySelector('input[role="combobox"]');
  const listbox = box.querySelector('[role="listbox"]');
  assert.ok(input);
  assert.ok(listbox);
  assert.equal(input.getAttribute("aria-controls"), listbox.id);
  assert.equal(box.querySelectorAll('[role="option"]').length, 3);
  assert.equal(box.querySelector('[data-slot="command-empty"]'), null);

  // Active starts on first enabled item (new-sheet). ArrowDown skips disabled trim-edge -> bone-folder
  input.focus();
  await key(input, "ArrowDown");
  const activeId = input.getAttribute("aria-activedescendant");
  assert.ok(activeId);
  assert.equal(document.getElementById(activeId)?.getAttribute("data-value"), "bone-folder");

  await key(input, "Enter");
  assert.deepEqual(picked, ["bone-folder"]);

  // Filter by keyword ("crease") hides "Sheets" group and keeps "Tools" group
  await setInputValue(input, "crease");
  assert.equal(box.querySelectorAll('[role="option"]').length, 1);
  assert.equal(box.querySelectorAll('[role="group"]').length, 1);

  // Non-matching search shows FoldCommandEmpty
  await setInputValue(input, "zzzz");
  assert.equal(box.querySelectorAll('[role="option"]').length, 0);
  assert.equal(box.querySelector('[data-slot="command-empty"]')?.textContent, "No commands found.");
});

test("command clicking enabled item calls onSelect; disabled item does not", async () => {
  const picked = [];
  const box = await render(samplePalette({ onSelect: (v) => picked.push(v) }));
  const items = [...box.querySelectorAll('[role="option"]')];
  const disabled = items.find((el) => el.getAttribute("data-value") === "trim-edge");
  const enabled = items.find((el) => el.getAttribute("data-value") === "new-sheet");

  assert.equal(disabled.getAttribute("aria-disabled"), "true");
  await click(disabled);
  assert.deepEqual(picked, []);

  await click(enabled);
  assert.deepEqual(picked, ["new-sheet"]);
});

test("command dialog unfolds as modal overlay, focuses search input, and Escape closes returning focus", async () => {
  let openState = false;
  function Harness() {
    const [open, setOpen] = React.useState(false);
    openState = open;
    return h(
      "div",
      null,
      h("button", { type: "button", id: "open-cmd", onClick: () => setOpen(true) }, "Open palette"),
      h(
        FoldCommandDialog,
        { open, onOpenChange: setOpen, title: "Command palette" },
        h(FoldCommandInput, { placeholder: "Search..." }),
        h(
          FoldCommandList,
          null,
          h(FoldCommandEmpty, null, "None"),
          h(
            FoldCommandGroup,
            { heading: "Actions" },
            h(FoldCommandItem, { value: "fold", onSelect: () => setOpen(false) }, "Fold sheet"),
          ),
        ),
      ),
    );
  }

  const box = await render(h(Harness));
  const btn = box.querySelector("#open-cmd");
  btn.focus();
  await click(btn);
  await wait(300);

  assert.equal(openState, true);
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute("aria-modal"), "true");
  const input = dialog.querySelector('input[role="combobox"]');
  assertFocus(input);

  const leaves = document.querySelectorAll('[data-slot="command-dialog-overlay"] .fold-leaf');
  assert.equal(leaves.length, 2);

  await key(input, "Escape");
  assert.equal(openState, false);
  assertFocus(btn);

  // Reduced motion skips leaf rotation
  await cleanup();
  setReducedMotion(true);
  await render(
    h(
      FoldCommandDialog,
      { defaultOpen: true, title: "Command palette" },
      h(FoldCommandInput, { placeholder: "Search..." }),
      h(FoldCommandList, null, h(FoldCommandItem, { value: "a" }, "Alpha")),
    ),
  );
  await wait(60);
  const rLeaves = document.querySelectorAll('[data-slot="command-dialog-overlay"] .fold-leaf');
  for (const leaf of rLeaves) {
    assert.equal(leaf.style.transform, "");
  }
});
