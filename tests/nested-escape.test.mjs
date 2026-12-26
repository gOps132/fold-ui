// One Escape closes only the topmost layer. Same scenes as /fixtures/nesting.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, focus, key, render, wait, React, window } from "./helpers/dom.mjs";
const { flushSync } = await import("react-dom");
const { Nesting } = await import("@/app/fixtures/nesting/nesting");

// A browser runs React's updates between two listeners of a real key press; a
// scripted event does not. Flushing from a document listener added after the
// inner layer's gives the window listeners the same view of the overlay stack.
const checkpoint = () => flushSync(() => {});
const matchMedia = window.matchMedia;
afterEach(async () => {
  document.removeEventListener("keydown", checkpoint);
  window.matchMedia = globalThis.matchMedia = matchMedia;
  await cleanup();
});

const $ = (selector) => document.querySelector(selector);
const expanded = () => $('[data-inner] [aria-expanded="true"]') !== null;
const tipOpen = () => $('[data-state="open"] > [role="tooltip"], [role="tooltip"][data-state="open"]') !== null;

const INNERS = {
  popover: { trigger: "[data-inner-trigger]", open: click },
  "date-picker": { trigger: '[data-inner] [data-slot="date-picker-trigger"]', open: click },
  menu: { trigger: "[data-inner] button[aria-expanded]", open: click },
  "context-menu": { trigger: "[data-inner-trigger]", open: (el) => key(el, "F10", { shiftKey: true }) },
  menubar: { trigger: '[data-inner] [data-slot="menubar-trigger"]', open: (el) => key(el, "Enter") },
  "navigation-menu": { trigger: '[data-inner] [data-slot="navigation-menu-trigger"]', open: (el) => key(el, "ArrowDown") },
  select: { trigger: "[data-inner] button[aria-expanded]", open: (el) => key(el, "ArrowDown") },
  combobox: { trigger: '[data-inner] input[role="combobox"]', open: (el) => key(el, "ArrowDown") },
  "hover-card": { trigger: "[data-inner-trigger]", open: () => {} },
  tooltip: { trigger: "[data-inner-trigger]", open: () => {}, isOpen: tipOpen },
};

const OUTERS = ["dialog", "controlled-dialog", "sheet", "alert-dialog", "command-dialog", "sidebar"];
const outerOpen = () =>
  [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.closest("[data-state]")?.dataset.state === "open");

for (const outer of OUTERS) {
  for (const [inner, spec] of Object.entries(INNERS)) {
    test(`${inner} inside ${outer}: the first Escape closes the inner layer, the second the outer`, async () => {
      if (outer === "sidebar") {
        window.matchMedia = globalThis.matchMedia = (query) => ({ ...matchMedia(query), matches: /max-width/.test(query) });
      }
      await render(React.createElement(Nesting, { outer, inner }));
      await focus($("[data-outer-trigger]"));
      await click($("[data-outer-trigger]"));
      await wait(30);
      await focus($(spec.trigger));
      await spec.open($(spec.trigger));
      await wait(60);
      const isOpen = spec.isOpen ?? expanded;
      assert.ok(isOpen(), "the inner layer opened");
      document.addEventListener("keydown", checkpoint);

      await key(document.activeElement, "Escape");
      await wait(30);
      assert.ok(!isOpen(), "the first Escape closes the inner layer");
      assert.ok(outerOpen(), "the first Escape leaves the outer layer open");
      assertFocus($(spec.trigger));

      await key(document.activeElement, "Escape");
      await wait(30);
      assert.ok(!outerOpen(), "the second Escape closes the outer layer");
    });
  }
}

test("select inside popover inside dialog: three Escapes close one layer each", async () => {
  await render(React.createElement(Nesting, { outer: "dialog", inner: "select-in-popover" }));
  await click($("[data-outer-trigger]"));
  await wait(30);
  await click($("[data-inner-trigger]"));
  await wait(60);
  const select = () => $('[data-slot="popover-panel"] button[aria-haspopup="listbox"]');
  const popover = () => $("[data-inner-trigger]").getAttribute("aria-expanded") === "true";
  await focus(select());
  await key(select(), "ArrowDown");
  await wait(60);
  assert.equal(select().getAttribute("aria-expanded"), "true");
  document.addEventListener("keydown", checkpoint);

  await key(document.activeElement, "Escape");
  await wait(30);
  assert.equal(select().getAttribute("aria-expanded"), "false");
  assert.ok(popover(), "the popover stays open");
  await key(document.activeElement, "Escape");
  await wait(30);
  assert.ok(!popover(), "the popover closes second");
  assert.ok(outerOpen(), "the dialog stays open");
  assertFocus($("[data-inner-trigger]"));
  await key(document.activeElement, "Escape");
  await wait(30);
  assert.ok(!outerOpen(), "the dialog closes third");
});

test("popover inside a navigation menu panel: the first Escape closes the popover, the second the menu", async () => {
  const nav = await import("@/registry/fold-ui/fold-navigation-menu/fold-navigation-menu");
  const pop = await import("@/registry/fold-ui/fold-popover/fold-popover");
  const h = React.createElement;
  await render(
    h(nav.FoldNavigationMenu, null,
      h(nav.FoldNavigationMenuList, null,
        h(nav.FoldNavigationMenuItem, { value: "docs" },
          h(nav.FoldNavigationMenuTrigger, null, "Docs"),
          h(nav.FoldNavigationMenuContent, null,
            h(pop.FoldPopover, null,
              h(pop.FoldPopoverTrigger, null, "More"),
              h(pop.FoldPopoverContent, null, h("input", { "aria-label": "Note" })),
            ),
          ),
        ),
      ),
    ),
  );
  const menuTrigger = $('[data-slot="navigation-menu-trigger"]');
  const menuOpen = () => menuTrigger.getAttribute("aria-expanded") === "true";
  await focus(menuTrigger);
  await key(menuTrigger, "ArrowDown");
  await wait(60);
  const more = [...document.querySelectorAll('[data-slot="navigation-menu-content"] button')].find((b) => b.textContent === "More");
  const popoverOpen = () => more.getAttribute("aria-expanded") === "true";
  await focus(more);
  await click(more);
  await wait(60);
  await focus($('[data-slot="popover-content"] input'));
  assert.ok(menuOpen() && popoverOpen());
  document.addEventListener("keydown", checkpoint);

  await key(document.activeElement, "Escape");
  await wait(30);
  assert.ok(!popoverOpen(), "the first Escape closes the popover");
  assert.ok(menuOpen(), "the menu stays open");
  assertFocus(more);
  await key(document.activeElement, "Escape");
  await wait(30);
  assert.ok(!menuOpen(), "the second Escape closes the menu");
  assertFocus(menuTrigger);
});
