import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, click, React, render, setReducedMotion, wait } from "./helpers/dom.mjs";
import { FoldSkeleton } from "../registry/fold-ui/fold-skeleton/fold-skeleton.tsx";

test.afterEach(() => {
  setReducedMotion(false);
  return cleanup();
});

test("FoldSkeleton renders as a still creased placeholder when standalone", async () => {
  const container = await render(
    React.createElement(FoldSkeleton, { className: "h-10 w-48" }),
  );
  const el = container.querySelector('[data-fold-component="skeleton"]');
  assert.ok(el);
  assert.ok(el.classList.contains("fold-skeleton"));
  assert.ok(el.classList.contains("h-10"));
  assert.equal(el.getAttribute("aria-hidden"), "true");
  assert.equal(el.getAttribute("data-state"), "loading");
  assert.equal(el.style.animation, "");
});

test("FoldSkeleton unfolds once from creased sheet into content when loading becomes false", async () => {
  function Harness({ initial = true }) {
    const [loading, setLoading] = React.useState(initial);
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        { type: "button", id: "toggle", onClick: () => setLoading((v) => !v) },
        "Toggle",
      ),
      React.createElement(
        FoldSkeleton,
        { loading, label: "Loading specification" },
        React.createElement("p", { id: "real-content" }, "Kozo 30 gsm sheet"),
      ),
    );
  }

  const container = await render(React.createElement(Harness));
  const root = container.querySelector('[data-fold-component="skeleton"]');
  const contentWrap = container.querySelector(".fold-skeleton-content");
  const cover = container.querySelector(".fold-skeleton-cover");

  assert.equal(root.getAttribute("aria-busy"), "true");
  assert.equal(root.getAttribute("data-state"), "loading");
  assert.equal(contentWrap.hasAttribute("inert"), true);
  assert.equal(cover.style.visibility, "visible");

  // Trigger unfold
  await click(container.querySelector("#toggle"));
  await wait(80);
  // Mid-flight: cover is turning in 3D via rotateX
  assert.match(cover.style.transform, /rotateX/);

  // Wait for spring to settle
  await wait(700);
  assert.equal(root.getAttribute("aria-busy"), "false");
  assert.equal(root.getAttribute("data-state"), "loaded");
  assert.equal(contentWrap.hasAttribute("inert"), false);
  assert.equal(contentWrap.style.transform, "");
  assert.equal(cover.style.visibility, "hidden");
});

test("FoldSkeleton is interruptible mid-unfold and reverses back to loading", async () => {
  function Harness() {
    const [loading, setLoading] = React.useState(true);
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        { type: "button", id: "toggle", onClick: () => setLoading((v) => !v) },
        "Toggle",
      ),
      React.createElement(
        FoldSkeleton,
        { loading },
        React.createElement("p", null, "Loaded text"),
      ),
    );
  }

  const container = await render(React.createElement(Harness));
  const btn = container.querySelector("#toggle");
  const root = container.querySelector('[data-fold-component="skeleton"]');
  const cover = container.querySelector(".fold-skeleton-cover");

  await click(btn);
  await wait(80);
  // Reverse mid-flight
  await click(btn);
  await wait(700);
  assert.equal(root.getAttribute("data-state"), "loading");
  assert.equal(root.getAttribute("aria-busy"), "true");
  assert.equal(cover.style.visibility, "visible");
});

test("FoldSkeleton uses cross-fade without 3D turn under reduced motion and forwards ref", async () => {
  setReducedMotion(true);
  const ref = React.createRef();
  function Harness() {
    const [loading, setLoading] = React.useState(true);
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        { type: "button", id: "load", onClick: () => setLoading(false) },
        "Load",
      ),
      React.createElement(
        FoldSkeleton,
        { ref, loading, disabled: true, className: "custom-skel" },
        React.createElement("p", null, "Ready"),
      ),
    );
  }

  const container = await render(React.createElement(Harness));
  assert.ok(ref.current instanceof HTMLElement);
  assert.ok(ref.current.classList.contains("custom-skel"));
  assert.equal(ref.current.getAttribute("data-disabled"), "true");

  await click(container.querySelector("#load"));
  await wait(40);
  const cover = container.querySelector(".fold-skeleton-cover");
  const content = container.querySelector(".fold-skeleton-content");
  assert.equal(cover.style.transform, "");
  assert.equal(content.style.transform, "");
  assert.equal(ref.current.getAttribute("data-state"), "loaded");
});
