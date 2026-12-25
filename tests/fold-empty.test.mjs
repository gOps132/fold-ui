import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldEmpty,
  FoldEmptyHeader,
  FoldEmptyMedia,
  FoldEmptyTitle,
  FoldEmptyDescription,
  FoldEmptyContent,
} = await import("@/registry/fold-ui/fold-empty/fold-empty");

afterEach(cleanup);
const h = React.createElement;

test("renders full empty state anatomy with slots, ref, and className", async () => {
  const rootRef = React.createRef();
  const contentRef = React.createRef();
  const box = await render(
    h(
      FoldEmpty,
      { ref: rootRef, grain: 0.4, className: "custom-empty" },
      h(
        FoldEmptyHeader,
        null,
        h(FoldEmptyMedia, { variant: "icon" }, "[]"),
        h(FoldEmptyTitle, null, "No sheets yet"),
        h(FoldEmptyDescription, null, "Start a new sheet to see it listed here."),
      ),
      h(
        FoldEmptyContent,
        { ref: contentRef },
        h("button", { type: "button" }, "New sheet"),
      ),
    ),
  );

  const root = box.querySelector('[data-slot="empty"]');
  assert.equal(rootRef.current, root);
  assert.ok(root.classList.contains("fold-empty"));
  assert.ok(root.classList.contains("custom-empty"));
  assert.equal(root.style.getPropertyValue("--fold-grain"), "0.4");

  const media = box.querySelector('[data-slot="empty-media"]');
  assert.equal(media.getAttribute("data-variant"), "icon");
  assert.equal(box.querySelector('[data-slot="empty-title"]').textContent, "No sheets yet");
  assert.equal(
    box.querySelector('[data-slot="empty-description"]').textContent,
    "Start a new sheet to see it listed here.",
  );
  const content = box.querySelector('[data-slot="empty-content"]');
  assert.equal(contentRef.current, content);
  assert.equal(content.querySelector("button").textContent, "New sheet");
});

test("supports default media variant without icon frame", async () => {
  const box = await render(
    h(
      FoldEmpty,
      null,
      h(FoldEmptyHeader, null, h(FoldEmptyMedia, null, "Art")),
    ),
  );
  const media = box.querySelector('[data-slot="empty-media"]');
  assert.equal(media.getAttribute("data-variant"), "default");
});
