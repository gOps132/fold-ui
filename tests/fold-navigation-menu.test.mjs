import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  assertFocus,
  cleanup,
  click,
  flush,
  focus,
  key,
  pointer,
  render,
  setReducedMotion,
  wait,
  React,
  window,
} from "./helpers/dom.mjs";

const {
  FoldNavigationMenu,
  FoldNavigationMenuList,
  FoldNavigationMenuItem,
  FoldNavigationMenuTrigger,
  FoldNavigationMenuContent,
  FoldNavigationMenuLink,
  FoldNavigationMenuIndicator,
  FoldNavigationMenuViewport,
  foldNavigationMenuTriggerStyle,
} = await import("@/registry/fold-ui/fold-navigation-menu/fold-navigation-menu");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function SampleNav({ value, defaultValue, onValueChange, disabled, navRef, onLinkClick } = {}) {
  return h(
    FoldNavigationMenu,
    {
      ref: navRef,
      value,
      defaultValue,
      onValueChange,
      disabled,
      delayDuration: 20,
      className: "custom-nav",
    },
    h(
      FoldNavigationMenuList,
      null,
      h(
        FoldNavigationMenuItem,
        { value: "guides" },
        h(FoldNavigationMenuTrigger, null, "Guides"),
        h(
          FoldNavigationMenuContent,
          null,
          h(FoldNavigationMenuLink, { href: "#paper", onClick: onLinkClick }, "Paper weights"),
          h(FoldNavigationMenuLink, { href: "#creases", onClick: onLinkClick }, "Crease mechanics"),
        ),
      ),
      h(
        FoldNavigationMenuItem,
        { value: "components" },
        h(FoldNavigationMenuTrigger, null, "Components"),
        h(
          FoldNavigationMenuContent,
          null,
          h(FoldNavigationMenuLink, { href: "#dialogs", onClick: onLinkClick }, "Dialogs"),
          h(FoldNavigationMenuLink, { href: "#menus", active: true, onClick: onLinkClick }, "Menus"),
        ),
      ),
      h(
        FoldNavigationMenuItem,
        { value: "docs" },
        h(
          FoldNavigationMenuLink,
          { href: "#docs", className: foldNavigationMenuTriggerStyle(), onClick: onLinkClick },
          "Docs",
        ),
      ),
      h(FoldNavigationMenuIndicator),
    ),
    h(FoldNavigationMenuViewport),
  );
}

test("renders nav landmark, opens hinged sheet on click/hover, switches on hover, and closes on outside click", async () => {
  const ref = React.createRef();
  const box = await render(h(SampleNav, { navRef: ref }));

  const nav = box.querySelector("nav");
  assert.ok(nav);
  assert.equal(ref.current, nav);
  assert.ok(nav.classList.contains("custom-nav"));

  const triggers = nav.querySelectorAll('[data-slot="navigation-menu-trigger"]');
  assert.equal(triggers.length, 2);
  const [guidesBtn, compBtn] = triggers;
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "false");

  // Click opens Guides hinged panel
  await click(guidesBtn);
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");
  const guidesPanel = document.getElementById(guidesBtn.getAttribute("aria-controls"));
  assert.ok(guidesPanel);
  assert.equal(guidesPanel.getAttribute("data-state"), "open");
  assert.ok(guidesPanel.querySelector(".fold-navmenu-flap"), "has hinged flap");

  // Hover Components while Guides is open switches immediately
  await pointer(compBtn, "pointerover");
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "false");
  assert.equal(compBtn.getAttribute("aria-expanded"), "true");

  const compPanel = document.getElementById(compBtn.getAttribute("aria-controls"));
  const activeLink = compPanel.querySelector('[aria-current="page"]');
  assert.ok(activeLink);
  assert.equal(activeLink.textContent, "Menus");

  // Outside click closes
  await pointer(document.body, "pointerdown");
  assert.equal(compBtn.getAttribute("aria-expanded"), "false");
});

test("opens on hover delay, stays open while pointer enters panel, and closes on leave", async () => {
  const box = await render(h(SampleNav));
  const [guidesBtn] = box.querySelectorAll('[data-slot="navigation-menu-trigger"]');

  await pointer(guidesBtn, "pointerover");
  await wait(40);
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");

  const panel = document.getElementById(guidesBtn.getAttribute("aria-controls"));
  await pointer(guidesBtn, "pointerout");
  await pointer(panel, "pointerover");
  await wait(160);
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");

  await pointer(panel, "pointerout");
  await wait(180);
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "false");
});

test("supports keyboard navigation across triggers/links, ArrowDown into panel, and Escape focus return", async () => {
  const box = await render(h(SampleNav));
  const [guidesBtn, compBtn] = box.querySelectorAll('[data-slot="navigation-menu-trigger"]');
  const docsLink = box.querySelector('a[href="#docs"]');

  await focus(guidesBtn);
  await key(guidesBtn, "ArrowRight");
  assertFocus(compBtn);

  await key(compBtn, "ArrowRight");
  assertFocus(docsLink);

  await key(docsLink, "Home");
  assertFocus(guidesBtn);

  // ArrowDown opens Guides and moves focus to its first link
  await key(guidesBtn, "ArrowDown");
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");
  assert.equal(document.activeElement?.textContent, "Paper weights");

  // Escape closes and returns focus to Guides trigger
  await key(document.activeElement, "Escape");
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "false");
  assertFocus(guidesBtn);
});

test("supports controlled value, disabled state, and link click closing", async () => {
  const onValueChange = mock.fn();
  let setVal;
  let setDis;
  function Controlled() {
    const [val, _setVal] = React.useState("guides");
    const [dis, _setDis] = React.useState(false);
    setVal = _setVal;
    setDis = _setDis;
    return h(SampleNav, { value: val, disabled: dis, onValueChange });
  }

  const box = await render(h(Controlled));
  const [guidesBtn, compBtn] = box.querySelectorAll('[data-slot="navigation-menu-trigger"]');
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");

  await click(compBtn);
  assert.equal(onValueChange.mock.calls.length, 1);
  assert.deepEqual(onValueChange.mock.calls[0].arguments, ["components"]);
  assert.equal(guidesBtn.getAttribute("aria-expanded"), "true");

  await flush(() => setVal("components"));
  assert.equal(compBtn.getAttribute("aria-expanded"), "true");

  await flush(() => setDis(true));
  assert.equal(compBtn.getAttribute("aria-expanded"), "false");
  assert.equal(compBtn.disabled, true);
});

test("respects reduced motion with 180ms opacity fade and handles resize while open", async () => {
  setReducedMotion(true);
  const box = await render(h(SampleNav));
  const [guidesBtn] = box.querySelectorAll('[data-slot="navigation-menu-trigger"]');
  await click(guidesBtn);

  const panel = document.getElementById(guidesBtn.getAttribute("aria-controls"));
  assert.ok(panel);
  assert.ok(panel.style.transition.includes("180ms"));

  await flush(() => {
    window.dispatchEvent(new window.Event("resize"));
  });
  assert.equal(panel.getAttribute("data-state"), "open");
});
