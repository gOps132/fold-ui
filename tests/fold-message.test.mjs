import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldMessage,
  FoldMessageAvatar,
  FoldMessageContent,
  FoldMessageHeader,
  FoldMessageFooter,
  FoldMessageActions,
} = await import("@/registry/fold-ui/fold-message/fold-message");

afterEach(cleanup);
const h = React.createElement;

test("renders message anatomy, alignment, avatar fallback, and forwards refs and className", async () => {
  const rootRef = React.createRef();
  const avatarRef = React.createRef();
  const actionsRef = React.createRef();

  const box = await render(
    h(
      FoldMessage,
      { ref: rootRef, align: "end", className: "turn-row" },
      h(FoldMessageAvatar, { ref: avatarRef, fallback: "AK", alt: "Aki" }),
      h(
        FoldMessageContent,
        null,
        h(FoldMessageHeader, null, h("span", null, "Aki"), h("time", null, "14:02")),
        h("p", null, "Send the updated binding notes."),
        h(FoldMessageFooter, null, "Delivered"),
        h(
          FoldMessageActions,
          { ref: actionsRef },
          h("button", { type: "button" }, "Copy"),
        ),
      ),
    ),
  );

  assert.equal(rootRef.current?.tagName, "ARTICLE");
  assert.equal(rootRef.current?.dataset.foldComponent, "message");
  assert.equal(rootRef.current?.dataset.align, "end");
  assert.ok(rootRef.current?.className.includes("turn-row"));
  assert.equal(avatarRef.current?.textContent, "AK");
  assert.equal(actionsRef.current?.getAttribute("role"), "toolbar");
  assert.equal(actionsRef.current?.getAttribute("aria-label"), "Message actions");
  assert.equal(actionsRef.current?.dataset.align, "end");
  assert.ok(box.textContent?.includes("Send the updated binding notes."));
  assert.ok(box.textContent?.includes("Delivered"));
});

test("renders avatar image when src is provided and handles disabled state", async () => {
  const box = await render(
    h(
      FoldMessage,
      { align: "start", disabled: true },
      h(FoldMessageAvatar, { src: "/avatar.png", alt: "Editorial bot", fallback: "EB" }),
      h(FoldMessageContent, null, h("p", null, "Draft queued.")),
    ),
  );

  const root = box.querySelector('[data-fold-component="message"]');
  assert.equal(root?.dataset.align, "start");
  assert.equal(root?.dataset.disabled, "true");
  assert.equal(root?.getAttribute("aria-disabled"), "true");

  const img = box.querySelector("img");
  assert.ok(img);
  assert.equal(img.getAttribute("src"), "/avatar.png");
  assert.equal(img.getAttribute("alt"), "Editorial bot");
});
