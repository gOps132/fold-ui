import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldBubble,
  FoldBubbleContent,
  FoldBubbleReactions,
  FoldBubbleGroup,
} = await import("@/registry/fold-ui/fold-bubble/fold-bubble");

afterEach(cleanup);
const h = React.createElement;

test("renders bubble anatomy, variants, and forwards ref and className", async () => {
  const bubbleRef = React.createRef();
  const contentRef = React.createRef();
  const reactionsRef = React.createRef();

  const box = await render(
    h(
      FoldBubble,
      { ref: bubbleRef, variant: "primary", side: "end", className: "my-bubble" },
      h(FoldBubbleContent, { ref: contentRef, className: "my-content" }, "Ship the fix today."),
      h(
        FoldBubbleReactions,
        { ref: reactionsRef, className: "my-reactions" },
        h("span", null, "+1"),
      ),
    ),
  );

  assert.equal(bubbleRef.current?.dataset.foldComponent, "bubble");
  assert.equal(bubbleRef.current?.dataset.variant, "primary");
  assert.equal(bubbleRef.current?.dataset.side, "end");
  assert.ok(bubbleRef.current?.className.includes("my-bubble"));
  assert.ok(contentRef.current?.className.includes("my-content"));
  assert.equal(contentRef.current?.textContent, "Ship the fix today.");
  assert.equal(reactionsRef.current?.getAttribute("role"), "group");
  assert.equal(reactionsRef.current?.getAttribute("aria-label"), "Reactions");
  assert.ok(reactionsRef.current?.className.includes("my-reactions"));
  assert.ok(box.textContent?.includes("+1"));
});

test("bubble group shares side alignment across consecutive bubbles", async () => {
  const groupRef = React.createRef();
  const box = await render(
    h(
      FoldBubbleGroup,
      { ref: groupRef, side: "end", className: "stack" },
      h(FoldBubble, { variant: "default" }, h(FoldBubbleContent, null, "First note")),
      h(FoldBubble, { variant: "muted" }, h(FoldBubbleContent, null, "Second note")),
      h(FoldBubble, { side: "start", variant: "outline" }, h(FoldBubbleContent, null, "Override")),
    ),
  );

  assert.equal(groupRef.current?.dataset.foldComponent, "bubble-group");
  assert.equal(groupRef.current?.dataset.side, "end");
  assert.ok(groupRef.current?.className.includes("stack"));

  const bubbles = [...box.querySelectorAll('[data-fold-component="bubble"]')];
  assert.equal(bubbles.length, 3);
  assert.equal(bubbles[0].dataset.side, "end");
  assert.equal(bubbles[1].dataset.side, "end");
  assert.equal(bubbles[2].dataset.side, "start");
});

test("supports disabled state and all variants cleanly", async () => {
  const variants = ["default", "primary", "secondary", "muted", "outline", "destructive", "ghost"];
  const box = await render(
    h(
      "div",
      null,
      ...variants.map((variant) =>
        h(
          FoldBubble,
          { key: variant, variant, disabled: variant === "ghost" },
          h(FoldBubbleContent, null, variant),
        ),
      ),
    ),
  );

  const bubbles = [...box.querySelectorAll('[data-fold-component="bubble"]')];
  assert.equal(bubbles.length, variants.length);
  variants.forEach((variant, idx) => {
    assert.equal(bubbles[idx].dataset.variant, variant);
  });
  const disabled = bubbles[variants.length - 1];
  assert.equal(disabled.dataset.disabled, "true");
  assert.equal(disabled.getAttribute("aria-disabled"), "true");
});
