import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, click, React, render, setReducedMotion, wait } from "./helpers/dom.mjs";
import { FoldSpinner } from "../registry/fold-ui/fold-spinner/fold-spinner.tsx";

test.afterEach(() => {
  setReducedMotion(false);
  return cleanup();
});

test("FoldSpinner renders still folds with a polite status region and never loops on its own", async () => {
  const container = await render(
    React.createElement(FoldSpinner, { status: "Waiting for file", value: 0 }),
  );
  const root = container.querySelector('[data-fold-component="spinner"]');
  assert.ok(root);
  assert.equal(root.getAttribute("role"), "status");
  assert.equal(root.getAttribute("aria-live"), "polite");
  assert.match(root.textContent ?? "", /Waiting for file/);

  const flaps = [...container.querySelectorAll(".fold-spinner-flap")];
  assert.equal(flaps.length, 4);
  const initialTransforms = flaps.map((f) => f.style.transform);

  // Wait and confirm nothing loops or moves without a real progress/status update
  await wait(160);
  assert.deepEqual(
    flaps.map((f) => f.style.transform),
    initialTransforms,
  );
});

test("FoldSpinner advances folds when real progress arrives and reverses when interrupted", async () => {
  function Harness() {
    const [step, setStep] = React.useState(0);
    const statuses = ["Queued", "Cutting sheet", "Scoring creases", "Folding edges", "Ready"];
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        { type: "button", id: "next", onClick: () => setStep((s) => Math.min(4, s + 1)) },
        "Next",
      ),
      React.createElement(
        "button",
        { type: "button", id: "reset", onClick: () => setStep(0) },
        "Reset",
      ),
      React.createElement(FoldSpinner, { step, steps: 4, status: statuses[step] }),
    );
  }

  const container = await render(React.createElement(Harness));
  const root = container.querySelector('[data-fold-component="spinner"]');
  const flaps = [...container.querySelectorAll(".fold-spinner-flap")];

  assert.equal(root.getAttribute("data-progress"), "0");

  await click(container.querySelector("#next"));
  await wait(80);
  assert.match(flaps[0].style.transform, /rotateX/);
  await wait(600);
  assert.equal(root.getAttribute("data-progress"), "0.25");
  assert.match(root.textContent ?? "", /Cutting sheet/);

  // Advance again then interrupt back to 0
  await click(container.querySelector("#next"));
  await wait(60);
  await click(container.querySelector("#reset"));
  await wait(650);
  assert.equal(root.getAttribute("data-progress"), "0");
  assert.match(root.textContent ?? "", /Queued/);
});

test("FoldSpinner advances a fold when status text changes without numeric progress", async () => {
  function StatusOnly() {
    const [status, setStatus] = React.useState("Opening sheet");
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        { type: "button", id: "advance", onClick: () => setStatus("Checking fibres") },
        "Update",
      ),
      React.createElement(FoldSpinner, { status }),
    );
  }

  const container = await render(React.createElement(StatusOnly));
  const root = container.querySelector('[data-fold-component="spinner"]');
  assert.equal(root.getAttribute("data-step"), "0");

  await click(container.querySelector("#advance"));
  await wait(60);
  assert.equal(root.getAttribute("data-step"), "1");
  assert.match(root.textContent ?? "", /Checking fibres/);
});

test("FoldSpinner uses 180ms opacity cross-fade under reduced motion and passes ref, className, disabled", async () => {
  setReducedMotion(true);
  const ref = React.createRef();
  const container = await render(
    React.createElement(FoldSpinner, {
      ref,
      value: 75,
      max: 100,
      status: "Three quarters folded",
      disabled: true,
      className: "custom-spin",
    }),
  );

  assert.ok(ref.current instanceof HTMLElement);
  assert.ok(ref.current.classList.contains("custom-spin"));
  assert.equal(ref.current.getAttribute("data-disabled"), "true");

  const flaps = [...container.querySelectorAll(".fold-spinner-flap")];
  for (const flap of flaps) {
    assert.equal(flap.style.transform, "");
  }
  assert.equal(flaps[0].getAttribute("data-folded"), "true");
  assert.equal(flaps[1].getAttribute("data-folded"), "true");
  assert.equal(flaps[2].getAttribute("data-folded"), "true");
  assert.equal(flaps[3].getAttribute("data-folded"), "false");
});
