import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { assertFocus, cleanup, click, key, render, React, window } from "./helpers/dom.mjs";

const { PlaygroundShellView, tabFromPath, pathForTab } = await import("@/app/playground/playground-shell");

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const h = React.createElement;

function makeView(name, mounts, activeLog) {
  return function View({ active }) {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      mounts.push(name);
    }, []);
    React.useEffect(() => {
      activeLog.push([name, active]);
    }, [active]);
    return h(
      "div",
      { "data-testid": `${name}-view`, "data-active": String(active) },
      h("span", { "data-testid": `${name}-count` }, String(count)),
      h("button", { type: "button", "data-testid": `${name}-inc`, onClick: () => setCount((c) => c + 1) }, "+1"),
    );
  };
}

test("tabFromPath and pathForTab map playground routes cleanly", () => {
  assert.equal(tabFromPath("/playground"), "canvas");
  assert.equal(tabFromPath("/playground/editor"), "editor");
  assert.equal(tabFromPath("/playground/editor/"), "editor");
  assert.equal(pathForTab("canvas"), "/playground");
  assert.equal(pathForTab("editor"), "/playground/editor");
});

test("/playground loads only Canvas initially, preserves state and syncs URL and Back/Forward", async () => {
  window.history.replaceState(null, "", "/playground?keep=1#sec");
  const mounts = [];
  const activeLog = [];
  const Canvas = makeView("canvas", mounts, activeLog);
  const Editor = makeView("editor", mounts, activeLog);

  const box = await render(h(PlaygroundShellView, {
    pathname: "/playground",
    CanvasComponent: Canvas,
    EditorComponent: Editor,
  }));

  // Single h1 for screen readers, FoldTabs tablist with Canvas + Single fold.
  assert.equal(box.querySelectorAll("h1").length, 1);
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  assert.deepEqual(tabs.map((t) => t.textContent), ["Canvas", "Single fold"]);
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");

  // Initial URL query and hash preserved; Editor has NOT mounted yet.
  assert.equal(window.location.pathname, "/playground");
  assert.equal(window.location.search, "?keep=1");
  assert.equal(window.location.hash, "#sec");
  assert.deepEqual(mounts, ["canvas"]);
  assert.equal(box.querySelector('[data-testid="editor-view"]'), null);

  // Clicking the already-active tab keeps query/hash intact.
  await click(tabs[0]);
  assert.equal(window.location.search, "?keep=1");
  assert.equal(window.location.hash, "#sec");

  // Mutate Canvas state, then switch to Single fold by keyboard.
  await click(box.querySelector('[data-testid="canvas-inc"]'));
  assert.equal(box.querySelector('[data-testid="canvas-count"]').textContent, "1");

  await key(tabs[0], "ArrowRight");
  assertFocus(tabs[1]);
  assert.equal(window.location.pathname, "/playground/editor");
  assert.deepEqual(mounts, ["canvas", "editor"]);

  const canvasPanel = box.querySelector("#playground-tabs-panel-canvas");
  const editorPanel = box.querySelector("#playground-tabs-panel-editor");
  assert.equal(canvasPanel.hidden, true);
  assert.equal(canvasPanel.hasAttribute("inert"), true);
  assert.equal(canvasPanel.getAttribute("aria-hidden"), "true");
  assert.equal(box.querySelector('[data-testid="canvas-view"]').getAttribute("data-active"), "false");
  assert.equal(editorPanel.hidden, false);
  assert.equal(box.querySelector('[data-testid="editor-view"]').getAttribute("data-active"), "true");

  // Mutate Editor state, then simulate Back via popstate.
  await click(box.querySelector('[data-testid="editor-inc"]'));
  assert.equal(box.querySelector('[data-testid="editor-count"]').textContent, "1");

  await act(async () => {
    window.history.replaceState(null, "", "/playground?keep=1#sec");
    window.dispatchEvent(new window.Event("popstate"));
  });

  // Back returns to Canvas with both views keeping state and never remounting.
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  assert.equal(canvasPanel.hidden, false);
  assert.equal(editorPanel.hidden, true);
  assert.equal(editorPanel.hasAttribute("inert"), true);
  assert.equal(box.querySelector('[data-testid="canvas-count"]').textContent, "1");
  assert.equal(box.querySelector('[data-testid="editor-count"]').textContent, "1");
  assert.equal(box.querySelector('[data-testid="editor-view"]').getAttribute("data-active"), "false");
  assert.deepEqual(mounts, ["canvas", "editor"]);
});

test("/playground/editor loads only Single fold initially until Canvas tab is opened", async () => {
  window.history.replaceState(null, "", "/playground/editor?mode=svg#config");
  const mounts = [];
  const activeLog = [];
  const Canvas = makeView("canvas", mounts, activeLog);
  const Editor = makeView("editor", mounts, activeLog);

  const box = await render(h(PlaygroundShellView, {
    pathname: "/playground/editor",
    CanvasComponent: Canvas,
    EditorComponent: Editor,
  }));

  const tabs = [...box.querySelectorAll('[role="tab"]')];
  assert.equal(tabs[1].getAttribute("aria-selected"), "true");
  assert.equal(window.location.search, "?mode=svg");
  assert.equal(window.location.hash, "#config");
  assert.deepEqual(mounts, ["editor"]);
  assert.equal(box.querySelector('[data-testid="canvas-view"]'), null);

  await click(tabs[0]);
  assert.equal(window.location.pathname, "/playground");
  assert.deepEqual(mounts, ["editor", "canvas"]);
});
