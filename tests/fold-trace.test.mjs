import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, flush, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldTrace,
  FoldTraceLine,
  FoldTraceIcon,
  FoldTraceTitle,
  FoldTraceCollapsible,
  FoldTraceCollapsibleTrigger,
  FoldTraceCollapsibleContent,
} = await import("@/registry/fold-ui/fold-trace/fold-trace");

afterEach(async () => {
  await flush(() => setReducedMotion(false));
  await cleanup();
});

const h = React.createElement;

test("renders trace lines with statuses and forwards refs and className", async () => {
  const rootRef = React.createRef();
  const box = await render(
    h(
      FoldTrace,
      { ref: rootRef, "aria-label": "Run steps", className: "my-trace" },
      h(
        FoldTraceLine,
        { status: "done" },
        h(FoldTraceIcon),
        h(FoldTraceTitle, null, "Read spec"),
      ),
      h(
        FoldTraceLine,
        { status: "running" },
        h(FoldTraceIcon),
        h(FoldTraceTitle, null, "Run checks"),
      ),
      h(
        FoldTraceLine,
        { status: "error" },
        h(FoldTraceIcon),
        h(FoldTraceTitle, null, "Lint failed"),
      ),
    ),
  );

  assert.equal(rootRef.current?.tagName, "OL");
  assert.equal(rootRef.current?.dataset.foldComponent, "trace");
  assert.equal(rootRef.current?.getAttribute("aria-label"), "Run steps");
  assert.ok(rootRef.current?.className.includes("my-trace"));

  const lines = [...box.querySelectorAll("[data-fold-trace-line]")];
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map((l) => l.dataset.status), ["done", "running", "error"]);
});

test("collapsible trace content hinges open and closed, toggles inert, and supports controlled mode", async () => {
  const events = [];

  function Harness() {
    const [open, setOpen] = React.useState(false);
    return h(
      FoldTrace,
      null,
      h(
        FoldTraceCollapsible,
        {
          open,
          onOpenChange: (next) => {
            events.push(next);
            setOpen(next);
          },
        },
        h(
          FoldTraceCollapsibleTrigger,
          null,
          h(FoldTraceIcon, { status: "done" }),
          h(FoldTraceTitle, null, "Inspect 2 tool calls"),
        ),
        h(
          FoldTraceCollapsibleContent,
          null,
          h(
            FoldTrace,
            null,
            h(
              FoldTraceLine,
              { status: "done" },
              h(FoldTraceIcon),
              h(FoldTraceTitle, null, "grep registry.json"),
            ),
            h(
              FoldTraceLine,
              { status: "done" },
              h(FoldTraceIcon),
              h(FoldTraceTitle, null, "node --test"),
            ),
          ),
        ),
      ),
    );
  }

  const box = await render(h(Harness));
  const trigger = box.querySelector("[data-fold-trace-trigger]");
  const panelId = trigger?.getAttribute("aria-controls");
  assert.ok(panelId);
  const panel = box.querySelector(`#${panelId.replace(/[^\w-]/g, "\\$&")}`);
  const hinge = box.querySelector('[data-fold-mode="hinge"]');

  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(panel?.getAttribute("role"), "region");
  assert.equal(hinge?.getAttribute("data-state"), "closed");
  assert.equal(hinge?.hasAttribute("inert"), true);

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(hinge?.getAttribute("data-state"), "open");
  assert.equal(hinge?.hasAttribute("inert"), false);
  assert.deepEqual(events, [true]);

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(hinge?.getAttribute("data-state"), "closed");
  assert.equal(hinge?.hasAttribute("inert"), true);
  assert.deepEqual(events, [true, false]);
});

test("supports disabled state and reduced motion", async () => {
  await flush(() => setReducedMotion(true));
  let toggled = false;

  const box = await render(
    h(
      FoldTrace,
      { disabled: true },
      h(
        FoldTraceCollapsible,
        { defaultOpen: false, onOpenChange: () => { toggled = true; } },
        h(
          FoldTraceCollapsibleTrigger,
          null,
          h(FoldTraceIcon),
          h(FoldTraceTitle, null, "Locked trace"),
        ),
        h(FoldTraceCollapsibleContent, null, h("p", null, "Hidden body")),
      ),
    ),
  );

  const trigger = box.querySelector("[data-fold-trace-trigger]");
  assert.equal(trigger?.disabled, true);
  await click(trigger);
  await wait(20);
  assert.equal(toggled, false);
  assert.equal(trigger?.getAttribute("aria-expanded"), "false");
});
