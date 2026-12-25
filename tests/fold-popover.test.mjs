import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, key, pointer, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const {
  FoldPopover,
  FoldPopoverTrigger,
  FoldPopoverContent,
  FoldPopoverClose,
} = await import("@/registry/fold-ui/fold-popover/fold-popover");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("popover opens on trigger click, exposes ARIA attributes, focuses inside, and Escape closes returning focus", async () => {
  const box = await render(
    h(
      FoldPopover,
      null,
      h(FoldPopoverTrigger, null, "Dimensions"),
      h(
        FoldPopoverContent,
        { "aria-label": "Sheet dimensions" },
        h("input", { "aria-label": "Width", defaultValue: "35" }),
        h(FoldPopoverClose, null, "Done"),
      ),
    ),
  );
  const trigger = box.querySelector("button");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(trigger.getAttribute("aria-controls"), dialog.id);
  const input = dialog.querySelector("input");
  assertFocus(input);

  await key(input, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(trigger);
});

test("clicking outside or FoldPopoverClose closes the popover", async () => {
  const box = await render(
    h(
      "div",
      null,
      h("button", { type: "button", id: "outside" }, "Outside"),
      h(
        FoldPopover,
        { defaultOpen: true },
        h(FoldPopoverTrigger, null, "Open"),
        h(FoldPopoverContent, { "aria-label": "Note" }, h(FoldPopoverClose, null, "Close")),
      ),
    ),
  );
  const trigger = [...box.querySelectorAll("button")].find((b) => b.textContent === "Open");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await pointer(document.getElementById("outside"), "pointerdown", { pointerId: 1, button: 0 });
  assert.equal(trigger.getAttribute("aria-expanded"), "false");

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  const closeBtn = document.querySelector('[role="dialog"] button');
  await click(closeBtn);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});

test("controlled popover, asChild trigger, ref and className work", async () => {
  const seen = [];
  const contentRef = React.createRef();
  const box = await render(
    h(
      FoldPopover,
      { open: true, onOpenChange: (o) => seen.push(o) },
      h(FoldPopoverTrigger, { asChild: true }, h("button", { type: "button", className: "custom-trig" }, "Custom")),
      h(FoldPopoverContent, { ref: contentRef, className: "my-pop", "aria-label": "Info" }, "Body"),
    ),
  );
  const trigger = box.querySelector(".custom-trig");
  assert.ok(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.ok(contentRef.current);
  assert.ok(contentRef.current.className.includes("my-pop"));
  await click(trigger);
  assert.deepEqual(seen, [false]);
  // Still open because controlled
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
});

test("popover leaf unfolds on open and skips rotation under reduced motion", async () => {
  const box = await render(
    h(
      FoldPopover,
      null,
      h(FoldPopoverTrigger, null, "Open"),
      h(FoldPopoverContent, { "aria-label": "Panel" }, "Hello"),
    ),
  );
  const trigger = box.querySelector("button");
  await click(trigger);
  await wait(450);
  const leaf = document.querySelector(".fold-popover-panel .fold-leaf");
  assert.ok(leaf);
  assert.equal(leaf.style.visibility, "visible");
  await cleanup();

  setReducedMotion(true);
  const rBox = await render(
    h(
      FoldPopover,
      { defaultOpen: true },
      h(FoldPopoverTrigger, null, "Open"),
      h(FoldPopoverContent, { "aria-label": "Panel" }, "Hello"),
    ),
  );
  await wait(50);
  const rLeaf = document.querySelector(".fold-popover-panel .fold-leaf");
  assert.equal(rLeaf.style.transform, "");
  assert.ok(rBox.querySelector("button"));
});
