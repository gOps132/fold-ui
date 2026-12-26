import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, render, React } from "./helpers/dom.mjs";

const {
  FoldInputGroup,
  FoldInputGroupAddon,
  FoldInputGroupButton,
  FoldInputGroupText,
  FoldInputGroupInput,
  FoldInputGroupTextarea,
} = await import("@/registry/fold-ui/fold-input-group/fold-input-group");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

test("renders a unified role=group with inline addons, input, and action button", async () => {
  let clicked = 0;
  const box = await render(
    h(
      FoldInputGroup,
      null,
      h(
        FoldInputGroupAddon,
        { align: "inline-start" },
        h(FoldInputGroupText, null, "https://"),
      ),
      h(FoldInputGroupInput, { name: "site", placeholder: "mill.example", "aria-label": "Website" }),
      h(
        FoldInputGroupAddon,
        { align: "inline-end" },
        h(FoldInputGroupButton, { onClick: () => { clicked += 1; } }, "Copy"),
      ),
    ),
  );
  const group = box.querySelector('[role="group"]');
  const input = box.querySelector("input");
  const startAddon = box.querySelector('[data-align="inline-start"]');
  const button = box.querySelector("button");
  assert.ok(group);
  assert.equal(group.getAttribute("data-slot"), "input-group");
  assert.equal(input.getAttribute("data-slot"), "input-group-control");

  // Clicking non-button addon focuses the input
  await click(startAddon);
  assertFocus(input);

  // Clicking the addon button fires onClick without stealing/breaking button action
  await click(button);
  assert.equal(clicked, 1);
});

test("supports textarea with block-start and block-end addons and native form submission", async () => {
  const textareaRef = React.createRef();
  const box = await render(
    h(
      "form",
      null,
      h(
        FoldInputGroup,
        null,
        h(
          FoldInputGroupAddon,
          { align: "block-start" },
          h(FoldInputGroupText, null, "Cutting note"),
        ),
        h(FoldInputGroupTextarea, {
          ref: textareaRef,
          name: "note",
          defaultValue: "Leave two deckle edges.",
          "aria-label": "Cutting note",
        }),
        h(
          FoldInputGroupAddon,
          { align: "block-end" },
          h(FoldInputGroupText, null, "23 chars"),
        ),
      ),
    ),
  );
  const textarea = box.querySelector("textarea");
  assert.equal(textareaRef.current, textarea);
  assert.equal(box.querySelector('[data-align="block-start"]').textContent, "Cutting note");
  assert.equal(box.querySelector('[data-align="block-end"]').textContent, "23 chars");

  const data = new box.ownerDocument.defaultView.FormData(box.querySelector("form"));
  assert.equal(data.get("note"), "Leave two deckle edges.");
});

test("supports controlled input, disabled state, and className/ref forwarding", async () => {
  const groupRef = React.createRef();
  const inputRef = React.createRef();
  const box = await render(
    h(
      FoldInputGroup,
      { ref: groupRef, className: "custom-group", disabled: true },
      h(FoldInputGroupInput, {
        ref: inputRef,
        className: "custom-input",
        disabled: true,
        defaultValue: "30",
        "aria-label": "Weight",
      }),
      h(
        FoldInputGroupAddon,
        { align: "inline-end" },
        h(FoldInputGroupText, null, "gsm"),
      ),
    ),
  );
  const group = box.querySelector('[role="group"]');
  const input = box.querySelector("input");
  assert.equal(groupRef.current, group);
  assert.equal(inputRef.current, input);
  assert.equal(group.getAttribute("data-disabled"), "true");
  assert.ok(group.className.includes("custom-group"));
  assert.ok(input.className.includes("custom-input"));
  assert.equal(input.disabled, true);
});
