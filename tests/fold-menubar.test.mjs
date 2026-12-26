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
  FoldMenubar,
  FoldMenubarMenu,
  FoldMenubarTrigger,
  FoldMenubarContent,
  FoldMenubarGroup,
  FoldMenubarLabel,
  FoldMenubarItem,
  FoldMenubarCheckboxItem,
  FoldMenubarRadioGroup,
  FoldMenubarRadioItem,
  FoldMenubarSeparator,
  FoldMenubarShortcut,
  FoldMenubarSub,
  FoldMenubarSubTrigger,
  FoldMenubarSubContent,
} = await import("@/registry/fold-ui/fold-menubar/fold-menubar");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function SampleMenubar({ onSelect = () => {}, onValueChange, value, defaultValue, disabled, menubarRef } = {}) {
  const [bookmarks, setBookmarks] = React.useState(true);
  const [profile, setProfile] = React.useState("lin");

  return h(
    FoldMenubar,
    { ref: menubarRef, value, defaultValue, onValueChange, disabled, className: "custom-bar" },
    h(
      FoldMenubarMenu,
      { value: "file" },
      h(FoldMenubarTrigger, null, "File"),
      h(
        FoldMenubarContent,
        null,
        h(FoldMenubarItem, { onSelect: () => onSelect("new-tab") }, "New Tab", h(FoldMenubarShortcut, null, "⌘T")),
        h(FoldMenubarItem, { disabled: true, onSelect: () => onSelect("disabled") }, "New Window"),
        h(FoldMenubarSeparator),
        h(
          FoldMenubarSub,
          null,
          h(FoldMenubarSubTrigger, null, "Share"),
          h(
            FoldMenubarSubContent,
            null,
            h(FoldMenubarItem, { onSelect: () => onSelect("email") }, "Email link"),
            h(FoldMenubarItem, { onSelect: () => onSelect("notes") }, "Notes"),
          ),
        ),
        h(FoldMenubarSeparator),
        h(FoldMenubarItem, { onSelect: () => onSelect("print") }, "Print"),
      ),
    ),
    h(
      FoldMenubarMenu,
      { value: "view" },
      h(FoldMenubarTrigger, null, "View"),
      h(
        FoldMenubarContent,
        null,
        h(FoldMenubarLabel, null, "Panels"),
        h(
          FoldMenubarCheckboxItem,
          { checked: bookmarks, onCheckedChange: setBookmarks },
          "Always Show Bookmarks",
        ),
        h(FoldMenubarSeparator),
        h(
          FoldMenubarGroup,
          null,
          h(
            FoldMenubarRadioGroup,
            { value: profile, onValueChange: setProfile },
            h(FoldMenubarRadioItem, { value: "lin" }, "Lin"),
            h(FoldMenubarRadioItem, { value: "soren" }, "Soren"),
          ),
        ),
      ),
    ),
    h(
      FoldMenubarMenu,
      { value: "help" },
      h(FoldMenubarTrigger, { disabled: true }, "Help"),
      h(FoldMenubarContent, null, h(FoldMenubarItem, { onSelect: () => onSelect("docs") }, "Docs")),
    ),
  );
}

test("exposes menubar semantics, roving tabIndex, hover-switch while open, and outside click close", async () => {
  const onSelect = mock.fn();
  const ref = React.createRef();
  const box = await render(h(SampleMenubar, { onSelect, menubarRef: ref }));

  const bar = box.querySelector('[role="menubar"]');
  assert.ok(bar);
  assert.equal(ref.current, bar);
  assert.ok(bar.classList.contains("custom-bar"));

  const [fileBtn, viewBtn, helpBtn] = bar.querySelectorAll('[data-slot="menubar-trigger"]');
  assert.equal(fileBtn.getAttribute("role"), "menuitem");
  assert.equal(fileBtn.getAttribute("aria-haspopup"), "menu");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "false");
  assert.equal(fileBtn.tabIndex, 0);
  assert.equal(viewBtn.tabIndex, -1);
  assert.equal(helpBtn.disabled, true);

  await click(fileBtn);
  assert.equal(fileBtn.getAttribute("aria-expanded"), "true");
  assert.equal(viewBtn.getAttribute("aria-expanded"), "false");

  const fileMenu = document.getElementById(fileBtn.getAttribute("aria-controls"));
  assert.ok(fileMenu);
  assert.equal(fileMenu.getAttribute("role"), "menu");
  assert.equal(fileMenu.getAttribute("data-open"), "true");

  // Hover View while File is open switches immediately to View
  await pointer(viewBtn, "pointerover");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "false");
  assert.equal(viewBtn.getAttribute("aria-expanded"), "true");

  // Hover disabled Help does not switch away from View
  await pointer(helpBtn, "pointerover");
  assert.equal(viewBtn.getAttribute("aria-expanded"), "true");

  // Outside pointerdown closes active menu
  await pointer(document.body, "pointerdown");
  assert.equal(viewBtn.getAttribute("aria-expanded"), "false");
});

test("navigates triggers and items with keyboard, switches adjacent menus with ArrowLeft/Right, and restores focus on Escape", async () => {
  const onSelect = mock.fn();
  const box = await render(h(SampleMenubar, { onSelect }));
  const [fileBtn, viewBtn] = box.querySelectorAll('[data-slot="menubar-trigger"]');

  await focus(fileBtn);
  // Closed: ArrowRight moves roving focus to View without opening
  await key(fileBtn, "ArrowRight");
  assertFocus(viewBtn);
  assert.equal(viewBtn.getAttribute("aria-expanded"), "false");

  // ArrowLeft loops back to File (skipping disabled Help)
  await key(viewBtn, "ArrowLeft");
  assertFocus(fileBtn);

  // ArrowDown opens File and focuses first enabled item ("New Tab")
  await key(fileBtn, "ArrowDown");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "true");
  assert.ok(document.activeElement?.textContent?.includes("New Tab"));

  // ArrowDown skips disabled "New Window" and focuses "Share"
  await key(document.activeElement, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Share"));

  // ArrowDown moves to "Print"
  await key(document.activeElement, "ArrowDown");
  assert.ok(document.activeElement?.textContent?.includes("Print"));

  // ArrowRight on normal item switches to next top-level menu ("View") and focuses its first item
  await key(document.activeElement, "ArrowRight");
  assert.equal(viewBtn.getAttribute("aria-expanded"), "true");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "false");
  assert.ok(document.activeElement?.textContent?.includes("Always Show Bookmarks"));

  // ArrowLeft switches back to File
  await key(document.activeElement, "ArrowLeft");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "true");
  assert.ok(document.activeElement?.textContent?.includes("New Tab"));

  // Escape closes and returns focus to File trigger
  await key(document.activeElement, "Escape");
  assert.equal(fileBtn.getAttribute("aria-expanded"), "false");
  assertFocus(fileBtn);
});

test("supports checkbox items, radio groups, and nested submenus", async () => {
  const onSelect = mock.fn();
  const box = await render(h(SampleMenubar, { onSelect }));
  const [fileBtn, viewBtn] = box.querySelectorAll('[data-slot="menubar-trigger"]');

  await click(fileBtn);
  const fileMenu = document.getElementById(fileBtn.getAttribute("aria-controls"));
  const shareTrigger = Array.from(fileMenu.querySelectorAll('[role="menuitem"]')).find((el) =>
    el.textContent?.includes("Share"),
  );
  assert.ok(shareTrigger);
  await focus(shareTrigger);
  await key(shareTrigger, "ArrowRight");
  assert.equal(shareTrigger.getAttribute("aria-expanded"), "true");
  assert.ok(document.activeElement?.textContent?.includes("Email link"));

  // ArrowLeft closes submenu and returns focus to Share
  await key(document.activeElement, "ArrowLeft");
  assert.equal(shareTrigger.getAttribute("aria-expanded"), "false");
  assertFocus(shareTrigger);

  // Re-open submenu and click Email link
  await key(shareTrigger, "ArrowRight");
  const emailItem = document.activeElement;
  await click(emailItem);
  assert.equal(onSelect.mock.calls.length, 1);
  assert.deepEqual(onSelect.mock.calls[0].arguments, ["email"]);
  assert.equal(fileBtn.getAttribute("aria-expanded"), "false");

  // Open View -> toggle checkbox and radio items
  await click(viewBtn);
  const viewMenu = document.getElementById(viewBtn.getAttribute("aria-controls"));
  const checkbox = viewMenu.querySelector('[role="menuitemcheckbox"]');
  assert.equal(checkbox.getAttribute("aria-checked"), "true");
  await click(checkbox);
  assert.equal(checkbox.getAttribute("aria-checked"), "false");

  if (viewBtn.getAttribute("aria-expanded") !== "true") await click(viewBtn);
  const radios = viewMenu.querySelectorAll('[role="menuitemradio"]');
  assert.equal(radios[0].getAttribute("aria-checked"), "true");
  assert.equal(radios[1].getAttribute("aria-checked"), "false");
  await click(radios[1]);
  assert.equal(radios[1].getAttribute("aria-checked"), "true");
  assert.equal(radios[0].getAttribute("aria-checked"), "false");
});

test("supports controlled value and disabled menubar", async () => {
  const onValueChange = mock.fn();
  let setVal;
  let setDis;
  function Controlled() {
    const [val, _setVal] = React.useState("file");
    const [dis, _setDis] = React.useState(false);
    setVal = _setVal;
    setDis = _setDis;
    return h(SampleMenubar, {
      value: val,
      disabled: dis,
      onValueChange: (next) => {
        onValueChange(next);
      },
    });
  }

  const box = await render(h(Controlled));
  const [fileBtn, viewBtn] = box.querySelectorAll('[data-slot="menubar-trigger"]');
  assert.equal(fileBtn.getAttribute("aria-expanded"), "true");

  await click(viewBtn);
  assert.equal(onValueChange.mock.calls.length, 1);
  assert.deepEqual(onValueChange.mock.calls[0].arguments, ["view"]);
  // Still controlled on "file"
  assert.equal(fileBtn.getAttribute("aria-expanded"), "true");

  await flush(() => setVal("view"));
  assert.equal(viewBtn.getAttribute("aria-expanded"), "true");

  await flush(() => setDis(true));
  assert.equal(viewBtn.getAttribute("aria-expanded"), "false");
  assert.equal(viewBtn.disabled, true);
});

test("respects reduced motion with 180ms opacity fade and repositions on window resize", async () => {
  setReducedMotion(true);
  const box = await render(h(SampleMenubar));
  const [fileBtn] = box.querySelectorAll('[data-slot="menubar-trigger"]');
  await click(fileBtn);

  const menuEl = document.getElementById(fileBtn.getAttribute("aria-controls"));
  assert.ok(menuEl);
  assert.ok(menuEl.style.transition.includes("180ms"));

  await flush(() => {
    window.dispatchEvent(new window.Event("resize"));
  });
  assert.equal(menuEl.getAttribute("data-open"), "true");
});
