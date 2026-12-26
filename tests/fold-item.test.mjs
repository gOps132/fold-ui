import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldItem,
  FoldItemGroup,
  FoldItemSeparator,
  FoldItemMedia,
  FoldItemContent,
  FoldItemTitle,
  FoldItemDescription,
  FoldItemActions,
  FoldItemHeader,
  FoldItemFooter,
} = await import("@/registry/fold-ui/fold-item/fold-item");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

test("renders a structured item group with media, content, actions, header, footer, and separator", async () => {
  const box = await render(
    h(
      FoldItemGroup,
      { "aria-label": "Paper samples" },
      h(
        FoldItem,
        { variant: "outline" },
        h(FoldItemHeader, null, "Mill dispatch"),
        h(FoldItemMedia, { variant: "icon" }, "K"),
        h(
          FoldItemContent,
          null,
          h(FoldItemTitle, null, "Kozo 30 gsm"),
          h(FoldItemDescription, null, "Undyed mulberry sheets, 50 by 70 cm."),
        ),
        h(FoldItemActions, null, h("button", { type: "button" }, "Select")),
        h(FoldItemFooter, null, "In stock"),
      ),
      h(FoldItemSeparator),
      h(
        FoldItem,
        { variant: "muted", size: "sm" },
        h(
          FoldItemContent,
          null,
          h(FoldItemTitle, null, "Gampi 24 gsm"),
        ),
      ),
    ),
  );
  const list = box.querySelector('[role="list"]');
  assert.ok(list);
  const items = box.querySelectorAll('[data-slot="item"]');
  assert.equal(items.length, 2);
  assert.equal(items[0].getAttribute("role"), "listitem");
  assert.equal(items[0].getAttribute("data-variant"), "outline");
  assert.equal(items[1].getAttribute("data-variant"), "muted");
  assert.equal(items[1].getAttribute("data-size"), "sm");
  assert.ok(box.querySelector('[role="separator"]'));
  assert.equal(box.querySelector('[data-slot="item-media"]').getAttribute("data-variant"), "icon");
  assert.equal(box.querySelector('[data-slot="item-title"]').textContent, "Kozo 30 gsm");
  assert.equal(box.querySelector('[data-slot="item-header"]').textContent, "Mill dispatch");
  assert.equal(box.querySelector('[data-slot="item-footer"]').textContent, "In stock");
});

test("supports asChild for link items without clobbering link semantics, and forwards ref and className", async () => {
  const itemRef = React.createRef();
  const anchorRef = React.createRef();
  const box = await render(
    h(
      FoldItemGroup,
      null,
      h(
        FoldItem,
        { asChild: true, ref: itemRef, variant: "outline", className: "custom-item" },
        h(
          "a",
          { ref: anchorRef, href: "#kozo" },
          h(
            FoldItemContent,
            null,
            h(FoldItemTitle, null, "Inspect swatch"),
          ),
        ),
      ),
    ),
  );
  const link = box.querySelector("a");
  assert.ok(link);
  assert.equal(itemRef.current, link);
  assert.equal(anchorRef.current, link);
  assert.equal(link.getAttribute("href"), "#kozo");
  assert.equal(link.getAttribute("role"), null);
  assert.ok(link.className.includes("fold-item"));
  assert.ok(link.className.includes("custom-item"));
});
