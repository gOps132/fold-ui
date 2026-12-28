import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, blur, cleanup, click, flush, focus, key, pointer, render, setReducedMotion, wait, React, window } from "./helpers/dom.mjs";
const {
  FoldPopover,
  FoldPopoverTrigger,
  FoldPopoverAnchor,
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

test("closing via FoldPopoverClose returns focus to trigger", async () => {
  const box = await render(
    h(
      FoldPopover,
      null,
      h(FoldPopoverTrigger, null, "Open"),
      h(FoldPopoverContent, { "aria-label": "Panel" }, h(FoldPopoverClose, null, "Close")),
    ),
  );
  const trigger = box.querySelector("button");
  await focus(trigger);
  await click(trigger);
  const closeBtn = document.querySelector('[data-slot="popover-close"]');
  assertFocus(closeBtn);

  await click(closeBtn);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(trigger);
});

test("without a trigger, closing via Escape or FoldPopoverClose returns focus to the element focused before opening", async () => {
  function Harness() {
    const [open, setOpen] = React.useState(false);
    return h(
      "div",
      null,
      h("button", { type: "button", id: "opener", onClick: () => setOpen(true) }, "External open"),
      h(
        FoldPopover,
        { open, onOpenChange: setOpen },
        h(FoldPopoverAnchor, null, "Anchor"),
        h(
          FoldPopoverContent,
          { "aria-label": "Detached panel" },
          h("input", { "aria-label": "Note" }),
          h(FoldPopoverClose, null, "Close"),
        ),
      ),
    );
  }

  const box = await render(h(Harness));
  const opener = box.querySelector("#opener");
  await focus(opener);
  await click(opener);
  const input = document.querySelector('[data-slot="popover-content"] input');
  assertFocus(input);

  await key(input, "Escape");
  assert.equal(document.querySelector('[data-slot="popover-panel"]').dataset.state, "closed");
  assertFocus(opener);

  // Reopen and close via FoldPopoverClose
  await click(opener);
  assertFocus(input);
  const closeBtn = document.querySelector('[data-slot="popover-close"]');
  await click(closeBtn);
  assert.equal(document.querySelector('[data-slot="popover-panel"]').dataset.state, "closed");
  assertFocus(opener);

  // Reopen and tab out to another element: closes without pulling focus back to opener
  const after = document.createElement("button");
  after.type = "button";
  after.textContent = "After";
  box.append(after);
  await focus(opener);
  await click(opener);
  assertFocus(input);
  await focus(after);
  assert.equal(document.querySelector('[data-slot="popover-panel"]').dataset.state, "closed");
  assertFocus(after);
});

test("tabbing out closes the popover without pulling focus back, while moving focus or clicking inside keeps it open", async () => {
  const box = await render(
    h(
      "div",
      null,
      h("button", { type: "button", id: "before" }, "Before"),
      h(
        FoldPopover,
        null,
        h(FoldPopoverTrigger, null, "Open"),
        h(
          FoldPopoverContent,
          { "aria-label": "Form" },
          h("p", { id: "copy" }, "Plain text inside"),
          h("input", { "aria-label": "First" }),
          h("button", { type: "button", id: "inner-btn" }, "Inner action"),
        ),
      ),
      h("button", { type: "button", id: "after" }, "After"),
    ),
  );

  const trigger = box.querySelector('[data-slot="popover-trigger"]');
  const afterBtn = box.querySelector("#after");
  await focus(trigger);
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const input = document.querySelector('[data-slot="popover-content"] input');
  const innerBtn = document.querySelector("#inner-btn");
  const copy = document.querySelector("#copy");
  assertFocus(input);

  // Moving focus between controls inside keeps it open
  await focus(innerBtn);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assertFocus(innerBtn);

  // Clicking non-focusable content inside (even if the active element blurs) keeps it open
  await pointer(copy, "pointerdown", { pointerId: 1, button: 0 });
  await blur(innerBtn);
  await pointer(copy, "pointerup", { pointerId: 1, button: 0 });
  await click(copy);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  // Re-focus inside, then tab out to an element outside: closes without pulling focus back
  await focus(innerBtn);
  await focus(afterBtn);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(afterBtn);

  // Reopen, then blur out to document.body (tabbing past end of page): closes without pulling focus back
  await focus(trigger);
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assertFocus(input);
  await blur(input);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assertFocus(document.body);

  // Clicking trigger while open (pointerdown -> focus trigger -> click) closes cleanly without reopening
  await focus(trigger);
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await pointer(trigger, "pointerdown", { pointerId: 1, button: 0 });
  await focus(trigger);
  await pointer(trigger, "pointerup", { pointerId: 1, button: 0 });
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});

test("clicking trigger while inner control blurs with relatedTarget null closes once and stays closed", async () => {
  const changes = [];
  const box = await render(
    h(
      FoldPopover,
      { onOpenChange: (next) => changes.push(next) },
      h(FoldPopoverTrigger, null, "Open"),
      h(
        FoldPopoverContent,
        { "aria-label": "Form" },
        h("input", { "aria-label": "Inner" }),
      ),
    ),
  );

  const trigger = box.querySelector('[data-slot="popover-trigger"]');
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const input = document.querySelector('[data-slot="popover-content"] input');
  assertFocus(input);

  // macOS Safari/Firefox or non-focusable asChild trigger: blur fires with relatedTarget: null
  await pointer(trigger, "pointerdown", { pointerId: 1, button: 0 });
  await blur(input);
  await pointer(trigger, "pointerup", { pointerId: 1, button: 0 });
  await click(trigger);

  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(changes, [true, false]);
});

test("touch tap order (pointerdown -> pointerup -> blur -> click) keeps inside taps open and closes trigger taps once", async () => {
  const changes = [];
  const box = await render(
    h(
      FoldPopover,
      { onOpenChange: (next) => changes.push(next) },
      h(FoldPopoverTrigger, null, "Open"),
      h(
        FoldPopoverContent,
        { "aria-label": "Form" },
        h("p", { id: "touch-copy" }, "Plain text inside"),
        h("input", { "aria-label": "Inner" }),
      ),
    ),
  );

  const trigger = box.querySelector('[data-slot="popover-trigger"]');
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const copy = document.querySelector("#touch-copy");
  const input = document.querySelector('[data-slot="popover-content"] input');
  assertFocus(input);

  const dispatchTouchUp = (target) => {
    const ev = new window.Event("pointerup", { bubbles: true });
    Object.defineProperty(ev, "pointerId", { value: 1 });
    Object.defineProperty(ev, "pointerType", { value: "touch" });
    Object.defineProperty(ev, "button", { value: 0 });
    target.dispatchEvent(ev);
  };

  // (b) Tapping non-focusable content inside while input is focused keeps the popover open
  await pointer(copy, "pointerdown", { pointerId: 1, pointerType: "touch", button: 0 });
  await flush(() => {
    dispatchTouchUp(copy);
    input.blur();
  });
  await click(copy);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.deepEqual(changes, [true]);

  // After the deferred pointer-flag clear runs, refocusing and tapping the trigger closes once
  await wait(10);
  await focus(input);
  assertFocus(input);

  // (a) Tapping the trigger while input is focused closes once and stays closed
  await pointer(trigger, "pointerdown", { pointerId: 1, pointerType: "touch", button: 0 });
  await flush(() => {
    dispatchTouchUp(trigger);
    input.blur();
  });
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(changes, [true, false]);
});

test("all four sides position on the requested side and fold from the edge nearest the trigger", async () => {
  const anchorRect = { left: 460, top: 360, right: 560, bottom: 390, width: 100, height: 30, x: 460, y: 360, toJSON() {} };
  const cases = [
    {
      side: "bottom",
      dir: "down",
      checkPos: (left, top) => assert.ok(top >= anchorRect.bottom, `bottom top=${top}`),
      checkFold: (t) => assert.match(t, /^rotateX\(-/),
    },
    {
      side: "top",
      dir: "up",
      checkPos: (left, top) => assert.ok(top + 30 <= anchorRect.top, `top top=${top}`),
      checkFold: (t) => assert.match(t, /^rotateX\([^-\s]/),
    },
    {
      side: "right",
      dir: "right",
      checkPos: (left) => assert.ok(left >= anchorRect.right, `right left=${left}`),
      checkFold: (t) => assert.match(t, /^rotateY\([^-\s]/),
    },
    {
      side: "left",
      dir: "left",
      checkPos: (left) => assert.ok(left + 100 <= anchorRect.left, `left left=${left}`),
      checkFold: (t) => assert.match(t, /^rotateY\(-/),
    },
  ];

  for (const c of cases) {
    const box = await render(
      h(
        FoldPopover,
        null,
        h(FoldPopoverTrigger, null, "Open"),
        h(FoldPopoverContent, { side: c.side, "aria-label": c.side }, "Body"),
      ),
    );
    const trigger = box.querySelector('[data-slot="popover-trigger"]');
    trigger.getBoundingClientRect = () => anchorRect;
    await click(trigger);

    const panel = document.querySelector('[data-slot="popover-panel"]');
    const leaf = panel.querySelector(".fold-leaf");
    assert.equal(panel.dataset.side, c.side);
    assert.equal(leaf.dataset.dir, c.dir);
    c.checkPos(Number.parseFloat(panel.style.left), Number.parseFloat(panel.style.top));

    await wait(24);
    c.checkFold(leaf.style.transform);
    await cleanup();
  }
});

test("each of the four sides flips to the opposite side when space is short", async () => {
  const cases = [
    {
      side: "bottom",
      expectedSide: "top",
      expectedDir: "up",
      rect: { left: 460, top: 730, right: 560, bottom: 760, width: 100, height: 30, x: 460, y: 730, toJSON() {} },
      checkPos: (left, top, r) => assert.ok(top + 30 <= r.top, `flipped to top: top=${top}`),
    },
    {
      side: "top",
      expectedSide: "bottom",
      expectedDir: "down",
      rect: { left: 460, top: 8, right: 560, bottom: 38, width: 100, height: 30, x: 460, y: 8, toJSON() {} },
      checkPos: (left, top, r) => assert.ok(top >= r.bottom, `flipped to bottom: top=${top}`),
    },
    {
      side: "right",
      expectedSide: "left",
      expectedDir: "left",
      rect: { left: 915, top: 360, right: 1015, bottom: 390, width: 100, height: 30, x: 915, y: 360, toJSON() {} },
      checkPos: (left, top, r) => assert.ok(left + 100 <= r.left, `flipped to left: left=${left}`),
    },
    {
      side: "left",
      expectedSide: "right",
      expectedDir: "right",
      rect: { left: 8, top: 360, right: 108, bottom: 390, width: 100, height: 30, x: 8, y: 360, toJSON() {} },
      checkPos: (left, top, r) => assert.ok(left >= r.right, `flipped to right: left=${left}`),
    },
  ];

  for (const c of cases) {
    const box = await render(
      h(
        FoldPopover,
        null,
        h(FoldPopoverTrigger, null, "Open"),
        h(FoldPopoverContent, { side: c.side, "aria-label": c.side }, "Body"),
      ),
    );
    const trigger = box.querySelector('[data-slot="popover-trigger"]');
    trigger.getBoundingClientRect = () => c.rect;
    await click(trigger);

    const panel = document.querySelector('[data-slot="popover-panel"]');
    const leaf = panel.querySelector(".fold-leaf");
    assert.equal(panel.dataset.side, c.expectedSide);
    assert.equal(leaf.dataset.dir, c.expectedDir);
    c.checkPos(Number.parseFloat(panel.style.left), Number.parseFloat(panel.style.top), c.rect);
    await cleanup();
  }
});
