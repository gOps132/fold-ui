import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, blur, key, pointer, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const { FoldHoverCard, FoldHoverCardTrigger, FoldHoverCardContent } = await import(
  "@/registry/fold-ui/fold-hover-card/fold-hover-card"
);

afterEach(cleanup);
const h = React.createElement;

test("opens after hover delay, stays open while pointer enters card, and closes after leave delay", async () => {
  const box = await render(
    h(
      FoldHoverCard,
      { openDelay: 30, closeDelay: 30 },
      h(FoldHoverCardTrigger, { href: "#kozo" }, "Kozo paper"),
      h(FoldHoverCardContent, null, h("p", null, "Mulberry fibre, 30 gsm.")),
    ),
  );

  const trigger = box.querySelector('[data-slot="hover-card-trigger"]');
  assert.ok(trigger);
  assert.equal(document.querySelector('[data-slot="hover-card-content"]'), null);

  await pointer(trigger, "pointerover", { pointerType: "mouse" });
  await wait(50);

  const card = document.querySelector('[data-slot="hover-card-content"]');
  assert.ok(card, "card mounts and opens after openDelay");
  assert.equal(card.getAttribute("data-state"), "open");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.ok(card.querySelector(".fold-hovercard-flap"), "uses hinged flap");

  await pointer(trigger, "pointerout", { pointerType: "mouse" });
  await pointer(card, "pointerover", { pointerType: "mouse" });
  await wait(50);
  assert.equal(card.getAttribute("data-state"), "open", "stays open while hovered");

  await pointer(card, "pointerout", { pointerType: "mouse" });
  await wait(50);
  assert.equal(card.getAttribute("data-state"), "closed");
});

test("opens on focus, supports interactive controls inside, and Escape dismisses returning focus", async () => {
  const box = await render(
    h(
      FoldHoverCard,
      { openDelay: 10, closeDelay: 30 },
      h(FoldHoverCardTrigger, null, "Sample sheet"),
      h(FoldHoverCardContent, null, h("a", { href: "#spec" }, "Read spec")),
    ),
  );

  const trigger = box.querySelector('[data-slot="hover-card-trigger"]');
  await focus(trigger);
  await wait(30);

  const card = document.querySelector('[data-slot="hover-card-content"]');
  assert.ok(card);
  assert.equal(card.getAttribute("data-state"), "open");

  const link = card.querySelector("a");
  assert.ok(link);
  await focus(link);
  await key(link, "Escape");

  assert.equal(card.getAttribute("data-state"), "closed");
  assertFocus(trigger);
});

test("touch tap toggles open and outside click closes", async () => {
  const box = await render(
    h(
      FoldHoverCard,
      { openDelay: 20, closeDelay: 20 },
      h(FoldHoverCardTrigger, null, "Tap info"),
      h(FoldHoverCardContent, null, "Foldable sample card"),
    ),
  );

  const trigger = box.querySelector('[data-slot="hover-card-trigger"]');
  await click(trigger, { pointerType: "touch" });
  const card = document.querySelector('[data-slot="hover-card-content"]');
  assert.ok(card);
  assert.equal(card.getAttribute("data-state"), "open");

  await pointer(document.body, "pointerdown", { pointerType: "touch" });
  assert.equal(card.getAttribute("data-state"), "closed");
});

test("controlled open, disabled state, ref/className passthrough, and reduced motion", async () => {
  setReducedMotion(true);
  const triggerRef = React.createRef();
  const contentRef = React.createRef();
  const changes = [];
  const box = await render(
    h(
      FoldHoverCard,
      { open: true, onOpenChange: (v) => changes.push(v), className: "custom-hc" },
      h(FoldHoverCardTrigger, { ref: triggerRef, className: "hc-trig" }, "Trigger"),
      h(FoldHoverCardContent, { ref: contentRef, side: "top", align: "start", className: "hc-body" }, "Preview"),
    ),
  );

  assert.ok(box.querySelector(".custom-hc"));
  assert.ok(triggerRef.current?.classList.contains("hc-trig"));
  assert.ok(contentRef.current?.classList.contains("hc-body"));
  assert.equal(contentRef.current?.getAttribute("data-state"), "open");

  await key(triggerRef.current, "Escape");
  assert.deepEqual(changes, [false]);
  await blur(triggerRef.current);
});

test("disabled hover card does not open", async () => {
  const box = await render(
    h(
      FoldHoverCard,
      { openDelay: 10, disabled: true },
      h(FoldHoverCardTrigger, null, "Disabled"),
      h(FoldHoverCardContent, null, "Hidden"),
    ),
  );
  const trigger = box.querySelector('[data-slot="hover-card-trigger"]');
  await pointer(trigger, "pointerover", { pointerType: "mouse" });
  await wait(30);
  assert.equal(document.querySelector('[data-slot="hover-card-content"]'), null);
});
