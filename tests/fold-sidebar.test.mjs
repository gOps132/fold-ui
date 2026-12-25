import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  assertFocus,
  cleanup,
  click,
  flush,
  focus,
  key,
  render,
  setReducedMotion,
  wait,
  React,
  window,
} from "./helpers/dom.mjs";

const {
  FoldSidebarProvider,
  useFoldSidebar,
  FoldSidebar,
  FoldSidebarTrigger,
  FoldSidebarRail,
  FoldSidebarInset,
  FoldSidebarHeader,
  FoldSidebarFooter,
  FoldSidebarContent,
  FoldSidebarSeparator,
  FoldSidebarGroup,
  FoldSidebarGroupLabel,
  FoldSidebarGroupAction,
  FoldSidebarGroupContent,
  FoldSidebarMenu,
  FoldSidebarMenuItem,
  FoldSidebarMenuButton,
  FoldSidebarMenuAction,
  FoldSidebarMenuBadge,
  FoldSidebarMenuSub,
  FoldSidebarMenuSubItem,
  FoldSidebarMenuSubButton,
} = await import("@/registry/fold-ui/fold-sidebar/fold-sidebar");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function StateProbe() {
  const { state, open, isMobile } = useFoldSidebar();
  return h("output", { "data-testid": "probe" }, `${state}:${open}:${isMobile}`);
}

function SampleSidebar({
  open,
  defaultOpen = true,
  onOpenChange,
  disabled,
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  sidebarRef,
  onNavSelect = () => {},
} = {}) {
  return h(
    FoldSidebarProvider,
    { open, defaultOpen, onOpenChange, disabled, className: "custom-provider" },
    h(
      FoldSidebar,
      { ref: sidebarRef, side, variant, collapsible, className: "custom-sidebar" },
      h(FoldSidebarHeader, null, h("strong", null, "Studio")),
      h(
        FoldSidebarContent,
        null,
        h(
          FoldSidebarGroup,
          null,
          h(FoldSidebarGroupLabel, null, "Workspace"),
          h(FoldSidebarGroupAction, { "aria-label": "Add section", onClick: () => onNavSelect("add") }, "+"),
          h(
            FoldSidebarGroupContent,
            null,
            h(
              FoldSidebarMenu,
              null,
              h(
                FoldSidebarMenuItem,
                null,
                h(
                  FoldSidebarMenuButton,
                  { isActive: true, onClick: () => onNavSelect("sheets") },
                  h("span", null, "Sheets"),
                ),
                h(FoldSidebarMenuBadge, null, "4"),
                h(FoldSidebarMenuAction, { "aria-label": "More options", onClick: () => onNavSelect("more") }, "..."),
              ),
              h(
                FoldSidebarMenuItem,
                null,
                h(
                  FoldSidebarMenuButton,
                  { onClick: () => onNavSelect("patterns") },
                  h("span", null, "Patterns"),
                ),
                h(
                  FoldSidebarMenuSub,
                  null,
                  h(
                    FoldSidebarMenuSubItem,
                    null,
                    h(FoldSidebarMenuSubButton, { href: "#valley", isActive: true }, "Valley fold"),
                  ),
                ),
              ),
            ),
          ),
        ),
        h(FoldSidebarSeparator),
      ),
      h(FoldSidebarFooter, null, h("span", null, "v1.0")),
      h(FoldSidebarRail),
    ),
    h(
      FoldSidebarInset,
      null,
      h(FoldSidebarTrigger),
      h(StateProbe),
    ),
  );
}

test("renders sidebar with landmarks, toggles via trigger and rail, and exposes hook state", async () => {
  const onNavSelect = mock.fn();
  const ref = React.createRef();
  const box = await render(h(SampleSidebar, { onNavSelect, sidebarRef: ref }));

  const aside = box.querySelector('[data-slot="sidebar"]');
  assert.ok(aside);
  assert.equal(ref.current, aside);
  assert.ok(aside.classList.contains("custom-sidebar"));
  assert.equal(aside.getAttribute("data-state"), "expanded");

  const probe = box.querySelector('[data-testid="probe"]');
  assert.equal(probe.textContent, "expanded:true:false");

  const trigger = box.querySelector('[data-slot="sidebar-trigger"]');
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  await click(trigger);
  assert.equal(aside.getAttribute("data-state"), "collapsed");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(probe.textContent, "collapsed:false:false");

  // Rail also toggles
  const rail = box.querySelector('[data-slot="sidebar-rail"]');
  await click(rail);
  assert.equal(aside.getAttribute("data-state"), "expanded");

  // Active button marks aria-current="page"
  const activeBtn = box.querySelector('[data-slot="sidebar-menu-button"][data-active="true"]');
  assert.equal(activeBtn?.getAttribute("aria-current"), "page");
  await click(activeBtn);
  assert.equal(onNavSelect.mock.calls.length, 1);
  assert.deepEqual(onNavSelect.mock.calls[0].arguments, ["sheets"]);
});

test("toggles on Cmd/Ctrl+B keyboard shortcut and ignores shortcut when disabled", async () => {
  const box = await render(h(SampleSidebar, { defaultOpen: true }));
  const aside = box.querySelector('[data-slot="sidebar"]');
  assert.equal(aside.getAttribute("data-state"), "expanded");

  await key(window, "b", { ctrlKey: true });
  assert.equal(aside.getAttribute("data-state"), "collapsed");

  await key(window, "b", { metaKey: true });
  assert.equal(aside.getAttribute("data-state"), "expanded");

  await cleanup();
  const box2 = await render(h(SampleSidebar, { defaultOpen: true, disabled: true }));
  const trigger2 = box2.querySelector('[data-slot="sidebar-trigger"]');
  assert.equal(trigger2.disabled, true);
  await key(window, "b", { ctrlKey: true });
  assert.equal(box2.querySelector('[data-slot="sidebar"]').getAttribute("data-state"), "expanded");
});

test("supports controlled open, icon collapsible mode, right side, and non-collapsible mode", async () => {
  const onOpenChange = mock.fn();
  let setOpen;
  function Controlled() {
    const [open, _setOpen] = React.useState(true);
    setOpen = _setOpen;
    return h(SampleSidebar, { open, onOpenChange, collapsible: "icon", side: "right", variant: "floating" });
  }

  const box = await render(h(Controlled));
  const aside = box.querySelector('[data-slot="sidebar"]');
  assert.equal(aside.getAttribute("data-side"), "right");
  assert.equal(aside.getAttribute("data-variant"), "floating");
  assert.equal(aside.getAttribute("data-collapsible"), "");

  const trigger = box.querySelector('[data-slot="sidebar-trigger"]');
  await click(trigger);
  assert.equal(onOpenChange.mock.calls.length, 1);
  assert.deepEqual(onOpenChange.mock.calls[0].arguments, [false]);
  assert.equal(aside.getAttribute("data-state"), "expanded");

  await flush(() => setOpen(false));
  assert.equal(aside.getAttribute("data-state"), "collapsed");
  assert.equal(aside.getAttribute("data-collapsible"), "icon");

  await cleanup();
  const boxNone = await render(h(SampleSidebar, { collapsible: "none" }));
  assert.equal(boxNone.querySelector('[data-slot="sidebar"]').getAttribute("data-collapsible"), "none");
});

test("opens as modal sheet on mobile viewports and restores focus on Escape", async () => {
  const origMatchMedia = window.matchMedia;
  window.matchMedia = (q) => ({
    matches: /max-width:\s*767px/.test(q),
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
  });
  globalThis.matchMedia = window.matchMedia;

  try {
    const box = await render(h(SampleSidebar, { defaultOpen: false }));
    const trigger = box.querySelector('[data-slot="sidebar-trigger"]');
    await focus(trigger);
    await click(trigger);
    await wait(24);

    const dialog = document.querySelector('[data-slot="sidebar-mobile"][role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog.getAttribute("aria-modal"), "true");
    assert.equal(dialog.getAttribute("data-state"), "open");

    await key(dialog, "Escape");
    assert.equal(dialog.getAttribute("data-state"), "closed");
    assertFocus(trigger);
  } finally {
    window.matchMedia = origMatchMedia;
    globalThis.matchMedia = origMatchMedia;
  }
});

test("respects reduced motion without 3D transform", async () => {
  setReducedMotion(true);
  const box = await render(h(SampleSidebar, { defaultOpen: true }));
  const trigger = box.querySelector('[data-slot="sidebar-trigger"]');
  await click(trigger);

  const flap = box.querySelector('[data-slot="sidebar-flap"]');
  assert.ok(flap);
  assert.equal(flap.style.transform, "");
});
