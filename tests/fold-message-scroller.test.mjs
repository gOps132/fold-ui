import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, flush, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldMessageScroller,
  FoldMessageScrollerProvider,
  FoldMessageScrollerViewport,
  FoldMessageScrollerContent,
  FoldMessageScrollerItem,
  FoldMessageScrollerButton,
} = await import("@/registry/fold-ui/fold-message-scroller/fold-message-scroller");

afterEach(async () => {
  await flush(() => setReducedMotion(false));
  await cleanup();
});

const h = React.createElement;

function setupScrollMetrics(el, { scrollHeight = 600, clientHeight = 200, scrollTop = 400 } = {}) {
  let _scrollHeight = scrollHeight;
  let _clientHeight = clientHeight;
  let _scrollTop = scrollTop;
  Object.defineProperty(el, "scrollHeight", {
    configurable: true,
    get: () => _scrollHeight,
    set: (v) => { _scrollHeight = v; },
  });
  Object.defineProperty(el, "clientHeight", {
    configurable: true,
    get: () => _clientHeight,
    set: (v) => { _clientHeight = v; },
  });
  Object.defineProperty(el, "scrollTop", {
    configurable: true,
    get: () => _scrollTop,
    set: (v) => { _scrollTop = Math.max(0, Math.min(v, Math.max(0, _scrollHeight - _clientHeight))); },
  });
  el.scrollTo = (opts) => {
    if (typeof opts === "object" && opts !== null && typeof opts.top === "number") {
      el.scrollTop = opts.top;
    }
  };
  return {
    setScrollHeight: (v) => { _scrollHeight = v; },
    setClientHeight: (v) => { _clientHeight = v; },
    setScrollTop: (v) => { _scrollTop = v; },
  };
}

test("stays pinned to the newest message when appending and while a message streams", async () => {
  const viewportRef = React.createRef();
  const contentRef = React.createRef();

  function Harness() {
    const [messages, setMessages] = React.useState([
      { id: "m1", text: "First message" },
      { id: "m2", text: "Streaming" },
    ]);
    return h(
      "div",
      null,
      h(
        FoldMessageScroller,
        null,
        h(
          FoldMessageScrollerViewport,
          { ref: viewportRef, "aria-label": "Thread" },
          h(
            FoldMessageScrollerContent,
            { ref: contentRef },
            ...messages.map((m) =>
              h(FoldMessageScrollerItem, { key: m.id, messageId: m.id }, h("p", null, m.text)),
            ),
          ),
        ),
        h(FoldMessageScrollerButton, null, "Latest"),
      ),
      h(
        "button",
        {
          type: "button",
          "data-action": "stream",
          onClick: () =>
            setMessages((prev) =>
              prev.map((m, i) => (i === prev.length - 1 ? { ...m, text: `${m.text} more words` } : m)),
            ),
        },
        "Stream",
      ),
      h(
        "button",
        {
          type: "button",
          "data-action": "append",
          onClick: () => setMessages((prev) => [...prev, { id: `m${prev.length + 1}`, text: "New reply" }]),
        },
        "Append",
      ),
    );
  }

  const box = await render(h(Harness));
  const viewport = viewportRef.current;
  const metrics = setupScrollMetrics(viewport, { scrollHeight: 500, clientHeight: 200, scrollTop: 300 });
  const jumpBtn = box.querySelector('[data-fold-scroller-button]');
  assert.equal(viewport.getAttribute("role"), "region");
  assert.equal(viewport.getAttribute("aria-label"), "Thread");
  assert.equal(contentRef.current.getAttribute("role"), "log");
  assert.equal(jumpBtn.dataset.visible, "false");

  // Simulate message growing while streaming
  metrics.setScrollHeight(640);
  await click(box.querySelector('[data-action="stream"]'));
  await wait(25);
  assert.equal(viewport.scrollTop, 440, "pinned scroller follows growing streaming message");

  // Simulate appending a new message
  metrics.setScrollHeight(780);
  await click(box.querySelector('[data-action="append"]'));
  await wait(25);
  assert.equal(viewport.scrollTop, 580, "pinned scroller follows newly appended message");
  assert.equal(jumpBtn.dataset.visible, "false");
});

test("scrolling up unpins, shows jump button, does not yank on stream growth, and button returns to bottom", async () => {
  const viewportRef = React.createRef();
  const pinnedEvents = [];

  function Harness() {
    const [text, setText] = React.useState("Start");
    return h(
      "div",
      null,
      h(
        FoldMessageScrollerProvider,
        { onPinnedChange: (p) => pinnedEvents.push(p) },
        h(
          FoldMessageScroller,
          null,
          h(
            FoldMessageScrollerViewport,
            { ref: viewportRef },
            h(
              FoldMessageScrollerContent,
              null,
              h(FoldMessageScrollerItem, { messageId: "m1" }, h("p", null, text)),
            ),
          ),
          h(FoldMessageScrollerButton, null, "Jump to latest"),
        ),
      ),
      h(
        "button",
        { type: "button", "data-action": "grow", onClick: () => setText((t) => `${t} + chunk`) },
        "Grow",
      ),
    );
  }

  const box = await render(h(Harness));
  const viewport = viewportRef.current;
  const metrics = setupScrollMetrics(viewport, { scrollHeight: 800, clientHeight: 200, scrollTop: 600 });
  const jumpBtn = box.querySelector('[data-fold-scroller-button]');

  // Reader scrolls up
  await flush(() => {
    metrics.setScrollTop(180);
    viewport.dispatchEvent(new window.Event("scroll"));
  });

  assert.equal(jumpBtn.dataset.visible, "true");
  assert.equal(jumpBtn.tabIndex, 0);
  assert.equal(pinnedEvents.at(-1), false);

  // Message streams and grows taller while reader is scrolled up
  metrics.setScrollHeight(960);
  await click(box.querySelector('[data-action="grow"]'));
  await wait(25);
  assert.equal(viewport.scrollTop, 180, "must not yank reader back to bottom when scrolled up");

  // Click jump-to-latest button -> scrolls back to bottom and re-pins
  await click(jumpBtn);
  await flush(() => {
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  assert.equal(viewport.scrollTop, 760);
  assert.equal(jumpBtn.dataset.visible, "false");
  assert.equal(jumpBtn.tabIndex, -1);
  assert.equal(pinnedEvents.at(-1), true);
});

test("supports disabled state, controlled pinned prop, and reduced motion", async () => {
  const viewportRef = React.createRef();
  await flush(() => setReducedMotion(true));

  const box = await render(
    h(
      FoldMessageScroller,
      { pinned: false, disabled: true, className: "custom-scroller" },
      h(
        FoldMessageScrollerViewport,
        { ref: viewportRef },
        h(
          FoldMessageScrollerContent,
          null,
          h(FoldMessageScrollerItem, { messageId: "a" }, "Note"),
        ),
      ),
      h(FoldMessageScrollerButton, null, "Latest"),
    ),
  );

  const root = box.querySelector('[data-fold-component="message-scroller"]');
  const jumpBtn = box.querySelector('[data-fold-scroller-button]');
  assert.ok(root?.className.includes("custom-scroller"));
  assert.equal(root?.dataset.disabled, "true");
  assert.equal(jumpBtn?.disabled, true);
  await wait(30);
  assert.equal(jumpBtn?.style.transform, "");
});
