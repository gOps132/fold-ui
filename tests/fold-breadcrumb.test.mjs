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
  React,
  window,
} from "./helpers/dom.mjs";

const {
  FoldBreadcrumb,
  FoldBreadcrumbList,
  FoldBreadcrumbItem,
  FoldBreadcrumbLink,
  FoldBreadcrumbPage,
  FoldBreadcrumbSeparator,
  FoldBreadcrumbEllipsis,
} = await import("@/registry/fold-ui/fold-breadcrumb/fold-breadcrumb");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

test("renders accessible breadcrumb landmark, ordered list, links, separators, and current page", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldBreadcrumb,
      { ref, className: "custom-crumb" },
      h(
        FoldBreadcrumbList,
        null,
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbLink, { href: "#home" }, "Home")),
        h(FoldBreadcrumbSeparator),
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbEllipsis)),
        h(FoldBreadcrumbSeparator, null, "/"),
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbLink, { href: "#disabled", disabled: true }, "Archive")),
        h(FoldBreadcrumbSeparator),
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbPage, null, "Menus")),
      ),
    ),
  );

  const nav = box.querySelector('nav[aria-label="Breadcrumb"]');
  assert.ok(nav);
  assert.equal(ref.current, nav);
  assert.ok(nav.classList.contains("custom-crumb"));

  const list = nav.querySelector("ol");
  assert.ok(list);

  const seps = nav.querySelectorAll('[data-slot="breadcrumb-separator"]');
  assert.equal(seps.length, 3);
  assert.equal(seps[0].getAttribute("aria-hidden"), "true");
  assert.equal(seps[1].textContent, "/");

  const disabledLink = nav.querySelector('a[href="#disabled"]');
  assert.equal(disabledLink?.getAttribute("aria-disabled"), "true");
  assert.equal(disabledLink?.tabIndex, -1);

  const page = nav.querySelector('[aria-current="page"]');
  assert.ok(page);
  assert.equal(page.textContent, "Menus");
});

test("interactive FoldBreadcrumbEllipsis unfolds collapsed ancestor leaves with keyboard and pointer", async () => {
  const onSelect = mock.fn();
  const items = [
    { label: "Documentation", href: "#docs", onSelect: () => onSelect("docs") },
    { label: "Components", href: "#components", onSelect: () => onSelect("components") },
    { label: "Archived", disabled: true, onSelect: () => onSelect("archived") },
  ];

  const box = await render(
    h(
      FoldBreadcrumb,
      null,
      h(
        FoldBreadcrumbList,
        null,
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbLink, { href: "#home" }, "Home")),
        h(FoldBreadcrumbSeparator),
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbEllipsis, { items })),
        h(FoldBreadcrumbSeparator),
        h(FoldBreadcrumbItem, null, h(FoldBreadcrumbPage, null, "Breadcrumb")),
      ),
    ),
  );

  const btn = box.querySelector('button[data-slot="breadcrumb-ellipsis"]');
  assert.ok(btn);
  assert.equal(btn.getAttribute("aria-haspopup"), "menu");
  assert.equal(btn.getAttribute("aria-expanded"), "false");

  // Keyboard ArrowDown opens and focuses first item
  await focus(btn);
  await key(btn, "ArrowDown");
  assert.equal(btn.getAttribute("aria-expanded"), "true");
  assert.ok(document.activeElement?.textContent?.includes("Documentation"));

  // ArrowDown moves to Components (skips disabled Archived on next press)
  await key(document.activeElement, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Components"));

  await key(document.activeElement, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Documentation"));

  // Escape closes and returns focus to ellipsis button
  await key(document.activeElement, "Escape");
  assert.equal(btn.getAttribute("aria-expanded"), "false");
  assertFocus(btn);

  // Enter opens and focuses first item; ArrowDown moves to second item; Enter activates it
  await key(btn, "Enter");
  assert.equal(btn.getAttribute("aria-expanded"), "true");
  assert.ok(document.activeElement?.textContent?.includes("Documentation"));
  await key(document.activeElement, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Components"));
  await key(document.activeElement, "Enter");
  assert.equal(onSelect.mock.calls.length, 1);
  assert.deepEqual(onSelect.mock.calls[0].arguments, ["components"]);
  assert.equal(btn.getAttribute("aria-expanded"), "false");
  assertFocus(btn);

  // Pointer click opens, ArrowDown from button moves focus into menu, Escape closes
  await click(btn);
  assert.equal(btn.getAttribute("aria-expanded"), "true");
  await key(btn, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Documentation"));
  await key(document.activeElement, "Escape");
  assert.equal(btn.getAttribute("aria-expanded"), "false");

  // Pointer click opens, clicking item triggers onSelect and closes
  await click(btn);
  const menu = document.getElementById(btn.getAttribute("aria-controls"));
  assert.ok(menu);
  const menuItems = menu.querySelectorAll('[role="menuitem"]');
  await click(menuItems[1]);
  assert.equal(onSelect.mock.calls.length, 2);
  assert.deepEqual(onSelect.mock.calls[1].arguments, ["components"]);
  assert.equal(btn.getAttribute("aria-expanded"), "false");
});

test("interactive ellipsis supports controlled open, outside click, disabled state, and reduced motion", async () => {
  setReducedMotion(true);
  const onOpenChange = mock.fn();
  let setOpen;
  function Controlled() {
    const [open, _setOpen] = React.useState(false);
    setOpen = _setOpen;
    return h(
      FoldBreadcrumb,
      null,
      h(
        FoldBreadcrumbList,
        null,
        h(
          FoldBreadcrumbItem,
          null,
          h(FoldBreadcrumbEllipsis, {
            open,
            onOpenChange,
            items: [{ label: "Docs", href: "#docs" }],
          }),
        ),
      ),
    );
  }

  const box = await render(h(Controlled));
  const btn = box.querySelector('button[data-slot="breadcrumb-ellipsis"]');
  await click(btn);
  assert.equal(onOpenChange.mock.calls.length, 1);
  assert.deepEqual(onOpenChange.mock.calls[0].arguments, [true]);

  await flush(() => setOpen(true));
  const menu = document.getElementById(btn.getAttribute("aria-controls"));
  assert.ok(menu?.style.transition.includes("180ms"));

  await flush(() => window.dispatchEvent(new window.Event("resize")));
  await pointer(document.body, "pointerdown");
  assert.equal(onOpenChange.mock.calls.length, 2);
  assert.deepEqual(onOpenChange.mock.calls[1].arguments, [false]);
});
