import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, setReducedMotion, React } from "./helpers/dom.mjs";

const { FoldCollapsible, FoldCollapsibleTrigger, FoldCollapsibleContent } = await import(
  "@/registry/fold-ui/fold-collapsible/fold-collapsible"
);

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});
const h = React.createElement;

function cssEscape(id) {
  return id.replace(/[^\w-]/g, "\\$&");
}

test("uncontrolled collapsible starts closed, links aria-controls, and hinges open on click", async () => {
  const rootRef = React.createRef();
  const triggerRef = React.createRef();
  const contentRef = React.createRef();

  const box = await render(
    h(
      FoldCollapsible,
      { ref: rootRef, className: "my-coll" },
      h(FoldCollapsibleTrigger, { ref: triggerRef }, "Paper specs"),
      h(FoldCollapsibleContent, { ref: contentRef }, "120 gsm natural kozo"),
    ),
  );

  const root = box.querySelector('[data-slot="collapsible"]');
  const trigger = box.querySelector('[data-slot="collapsible-trigger"]');
  const content = box.querySelector('[data-slot="collapsible-content"]');
  const crease = box.querySelector('[data-fold-primitive="crease"]');

  assert.equal(rootRef.current, root);
  assert.equal(triggerRef.current, trigger);
  assert.equal(contentRef.current, content);
  assert.ok(root.classList.contains("my-coll"));
  assert.equal(root.getAttribute("data-state"), "closed");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(box.querySelector(`#${cssEscape(trigger.getAttribute("aria-controls"))}`), content);
  assert.ok(crease.hasAttribute("inert"));

  await click(trigger);
  assert.equal(root.getAttribute("data-state"), "open");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.ok(!crease.hasAttribute("inert"));

  await click(trigger);
  assert.equal(root.getAttribute("data-state"), "closed");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.ok(crease.hasAttribute("inert"));
});

test("supports defaultOpen and controlled open with onOpenChange", async () => {
  const calls = [];
  function Controlled() {
    const [open, setOpen] = React.useState(true);
    return h(
      FoldCollapsible,
      {
        open,
        onOpenChange: (next) => {
          calls.push(next);
          setOpen(next);
        },
      },
      h(FoldCollapsibleTrigger, null, "Toggle"),
      h(FoldCollapsibleContent, null, "Details"),
    );
  }

  const box = await render(h(Controlled));
  const trigger = box.querySelector('[data-slot="collapsible-trigger"]');
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(calls, [false]);
});

test("disabled prevents toggling", async () => {
  const calls = [];
  const box = await render(
    h(
      FoldCollapsible,
      { disabled: true, onOpenChange: (v) => calls.push(v) },
      h(FoldCollapsibleTrigger, null, "Locked"),
      h(FoldCollapsibleContent, null, "Hidden"),
    ),
  );
  const root = box.querySelector('[data-slot="collapsible"]');
  const trigger = box.querySelector('[data-slot="collapsible-trigger"]');
  assert.equal(root.getAttribute("data-disabled"), "");
  assert.equal(trigger.disabled, true);
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(calls, []);
});

test("asChild trigger merges aria attributes, click handler, and works in reduced motion", async () => {
  setReducedMotion(true);
  let childClicks = 0;
  const box = await render(
    h(
      FoldCollapsible,
      null,
      h(
        FoldCollapsibleTrigger,
        { asChild: true },
        h(
          "button",
          {
            type: "button",
            className: "custom-btn",
            onClick: () => {
              childClicks += 1;
            },
          },
          "Show notes",
        ),
      ),
      h(FoldCollapsibleContent, null, "Dry flat."),
    ),
  );

  const btn = box.querySelector("button.custom-btn");
  assert.ok(btn);
  assert.equal(btn.getAttribute("aria-expanded"), "false");
  await click(btn);
  assert.equal(childClicks, 1);
  assert.equal(btn.getAttribute("aria-expanded"), "true");
  const crease = box.querySelector('[data-fold-primitive="crease"]');
  assert.ok(!crease.hasAttribute("inert"));
});
