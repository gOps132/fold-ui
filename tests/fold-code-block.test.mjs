import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldCodeBlock,
  FoldCodeBlockHeader,
  FoldCodeBlockTitle,
  FoldCodeBlockActions,
  FoldCodeBlockCopyButton,
  FoldCodeBlockContent,
  FoldCodeBlockLine,
  FoldCodeBlockFooter,
} = await import("@/registry/fold-ui/fold-code-block/fold-code-block");

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});
const h = React.createElement;

test("renders full code block anatomy with semantic pre/code, line numbers, diff variants, ref, and className", async () => {
  const rootRef = React.createRef();
  const box = await render(
    h(
      FoldCodeBlock,
      { ref: rootRef, className: "custom-code" },
      h(
        FoldCodeBlockHeader,
        null,
        h(FoldCodeBlockTitle, null, "paper.ts"),
        h(FoldCodeBlockActions, null, h(FoldCodeBlockCopyButton, { value: "const x = 1;" })),
      ),
      h(
        FoldCodeBlockContent,
        { showLineNumbers: true },
        h(FoldCodeBlockLine, { lineNumber: 1, variant: "removed" }, "const x = 0;"),
        h(FoldCodeBlockLine, { lineNumber: 2, variant: "added" }, "const x = 1;"),
      ),
      h(FoldCodeBlockFooter, null, "TypeScript"),
    ),
  );

  const root = box.querySelector('[data-slot="code-block"]');
  assert.equal(rootRef.current, root);
  assert.ok(root.classList.contains("fold-code-block"));
  assert.ok(root.classList.contains("custom-code"));
  assert.equal(box.querySelector('[data-slot="code-block-title"]').textContent, "paper.ts");
  assert.equal(box.querySelector('[data-slot="code-block-footer"]').textContent, "TypeScript");

  const pre = box.querySelector("pre");
  const code = box.querySelector("pre > code");
  assert.ok(pre && code);
  assert.equal(box.querySelector('[data-slot="code-block-content"]').getAttribute("dir"), "ltr");

  const lines = box.querySelectorAll('[data-slot="code-block-line"]');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].getAttribute("data-variant"), "removed");
  assert.equal(lines[1].getAttribute("data-variant"), "added");
  const gutter = lines[0].querySelector('[data-slot="code-block-line-number"]');
  assert.equal(gutter.getAttribute("aria-hidden"), "true");
  assert.equal(gutter.textContent, "1");
});

test("copy button copies text, turns to copied face, announces status, and turns back after timeout", async () => {
  const written = [];
  const prevClipboard = navigator.clipboard;
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text) => written.push(text) },
    configurable: true,
  });

  try {
    const copiedEvents = [];
    const box = await render(
      h(
        FoldCodeBlock,
        null,
        h(
          FoldCodeBlockHeader,
          null,
          h(FoldCodeBlockTitle, null, "Terminal"),
          h(
            FoldCodeBlockActions,
            null,
            h(FoldCodeBlockCopyButton, {
              value: "pnpm build",
              timeout: 45,
              onCopy: (v) => copiedEvents.push(v),
            }),
          ),
        ),
        h(FoldCodeBlockContent, null, "pnpm build"),
      ),
    );

    const btn = box.querySelector('button[data-slot="code-block-copy"]');
    assert.equal(btn.getAttribute("data-copied"), "false");

    await click(btn);
    assert.deepEqual(written, ["pnpm build"]);
    assert.deepEqual(copiedEvents, ["pnpm build"]);
    assert.equal(btn.getAttribute("data-copied"), "true");
    const status = box.querySelector('[role="status"]');
    assert.ok(status.textContent.includes("Copied"));

    await wait(70);
    assert.equal(btn.getAttribute("data-copied"), "false");
  } finally {
    Object.defineProperty(navigator, "clipboard", {
      value: prevClipboard,
      configurable: true,
    });
  }
});

test("copy button supports controlled mode, disabled state, and reduced motion", async () => {
  setReducedMotion(true);
  const changes = [];
  const box = await render(
    h(
      FoldCodeBlock,
      null,
      h(
        FoldCodeBlockHeader,
        null,
        h(
          FoldCodeBlockActions,
          null,
          h(FoldCodeBlockCopyButton, {
            value: "abc",
            copied: false,
            onCopiedChange: (v) => changes.push(v),
          }),
          h(FoldCodeBlockCopyButton, {
            value: "def",
            disabled: true,
            onCopiedChange: (v) => changes.push(v),
          }),
        ),
      ),
      h(FoldCodeBlockContent, { showLineNumbers: true }, "line 1\nline 2"),
    ),
  );

  const [activeBtn, disabledBtn] = box.querySelectorAll('button[data-slot="code-block-copy"]');
  assert.equal(disabledBtn.disabled, true);
  await click(disabledBtn);
  assert.deepEqual(changes, []);

  await click(activeBtn);
  assert.deepEqual(changes, [true]);

  const autoLines = box.querySelectorAll('[data-slot="code-block-line"]');
  assert.equal(autoLines.length, 2);
});
