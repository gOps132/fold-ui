import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, flush, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldAttachment,
  FoldAttachmentMedia,
  FoldAttachmentContent,
  FoldAttachmentTitle,
  FoldAttachmentDescription,
  FoldAttachmentActions,
  FoldAttachmentAction,
  FoldAttachmentTrigger,
  FoldAttachmentGroup,
} = await import("@/registry/fold-ui/fold-attachment/fold-attachment");

afterEach(async () => {
  await flush(() => setReducedMotion(false));
  await cleanup();
});

const h = React.createElement;

test("renders attachment anatomy, forwards refs and className, and supports orientation and size", async () => {
  const rootRef = React.createRef();
  const groupRef = React.createRef();
  const box = await render(
    h(
      FoldAttachmentGroup,
      { ref: groupRef, orientation: "horizontal", "aria-label": "Attached files", className: "custom-group" },
      h(
        FoldAttachment,
        { ref: rootRef, orientation: "vertical", size: "lg", className: "custom-card" },
        h(FoldAttachmentMedia, { variant: "image" }, h("img", { src: "/photo.png", alt: "Sample" })),
        h(
          FoldAttachmentContent,
          null,
          h(FoldAttachmentTitle, null, "invoice.pdf"),
          h(FoldAttachmentDescription, null, "420 KB"),
        ),
      ),
    ),
  );

  assert.equal(groupRef.current?.getAttribute("role"), "list");
  assert.equal(groupRef.current?.getAttribute("aria-label"), "Attached files");
  assert.ok(groupRef.current?.className.includes("custom-group"));
  assert.equal(rootRef.current?.dataset.foldComponent, "attachment");
  assert.equal(rootRef.current?.dataset.orientation, "vertical");
  assert.equal(rootRef.current?.dataset.size, "lg");
  assert.ok(rootRef.current?.className.includes("custom-card"));
  assert.equal(box.querySelector("[data-fold-attachment-media]")?.dataset.variant, "image");
  assert.equal(box.textContent?.includes("invoice.pdf"), true);
  assert.equal(box.textContent?.includes("420 KB"), true);
});

test("full-card trigger activates independently of sibling action buttons", async () => {
  let cardClicks = 0;
  let removeClicks = 0;

  const box = await render(
    h(
      FoldAttachment,
      null,
      h(FoldAttachmentTrigger, { onClick: () => { cardClicks++; }, "aria-label": "Open spec.pdf" }),
      h(FoldAttachmentMedia, { variant: "file" }, "PDF"),
      h(
        FoldAttachmentContent,
        null,
        h(FoldAttachmentTitle, null, "spec.pdf"),
        h(FoldAttachmentDescription, null, "1.2 MB"),
      ),
      h(
        FoldAttachmentActions,
        null,
        h(
          FoldAttachmentAction,
          { onClick: () => { removeClicks++; }, "aria-label": "Remove spec.pdf" },
          "Remove",
        ),
      ),
    ),
  );

  const trigger = box.querySelector('button[aria-label="Open spec.pdf"]');
  const remove = box.querySelector('button[aria-label="Remove spec.pdf"]');
  assert.ok(trigger);
  assert.ok(remove);

  await click(trigger);
  assert.equal(cardClicks, 1);
  assert.equal(removeClicks, 0);

  await click(remove);
  assert.equal(cardClicks, 1);
  assert.equal(removeClicks, 1);
});

test("disabled attachment disables trigger and actions", async () => {
  let calls = 0;
  const box = await render(
    h(
      FoldAttachment,
      { disabled: true },
      h(FoldAttachmentTrigger, { onClick: () => { calls++; }, "aria-label": "Open draft.txt" }),
      h(FoldAttachmentContent, null, h(FoldAttachmentTitle, null, "draft.txt")),
      h(
        FoldAttachmentActions,
        null,
        h(FoldAttachmentAction, { onClick: () => { calls++; }, "aria-label": "Delete" }, "Delete"),
      ),
    ),
  );

  const root = box.querySelector('[data-fold-component="attachment"]');
  assert.equal(root?.dataset.disabled, "true");
  const buttons = [...box.querySelectorAll("button")];
  assert.equal(buttons.length, 2);
  for (const btn of buttons) {
    assert.equal(btn.disabled, true);
    await click(btn);
  }
  assert.equal(calls, 0);
});

test("uploading status renders progressbar and error unfolds a hinged paper slip", async () => {
  function Harness() {
    const [state, setState] = React.useState({
      status: "uploading",
      progress: 64,
      error: undefined,
    });
    return h(
      "div",
      null,
      h(
        FoldAttachment,
        { status: state.status, progress: state.progress, error: state.error },
        h(FoldAttachmentContent, null, h(FoldAttachmentTitle, null, "archive.zip")),
      ),
      h(
        "button",
        {
          type: "button",
          onClick: () => setState({ status: "error", progress: undefined, error: "Upload timed out." }),
        },
        "Fail",
      ),
      h(
        "button",
        {
          type: "button",
          onClick: () => setState({ status: "done", progress: undefined, error: undefined }),
        },
        "Clear",
      ),
    );
  }

  const box = await render(h(Harness));
  const bar = box.querySelector('[role="progressbar"]');
  assert.ok(bar, "progressbar should render while uploading");
  assert.equal(bar.getAttribute("aria-valuenow"), "64");

  const [failBtn, clearBtn] = [...box.querySelectorAll("button")];
  await click(failBtn);
  const alert = box.querySelector('[role="alert"]');
  assert.ok(alert);
  assert.equal(alert.textContent, "Upload timed out.");
  const hinge = box.querySelector('[data-fold-mode="hinge"]');
  assert.equal(hinge?.getAttribute("data-state"), "open");
  assert.equal(hinge?.hasAttribute("inert"), false);

  await click(clearBtn);
  assert.equal(hinge?.getAttribute("data-state"), "closed");
  assert.equal(hinge?.hasAttribute("inert"), true);

  await flush(() => setReducedMotion(true));
  await click(failBtn);
  await wait(30);
  assert.equal(box.querySelector('[role="alert"]')?.textContent, "Upload timed out.");
});
