import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, key, render, setReducedMotion, React } from "./helpers/dom.mjs";

const {
  FoldContextMenu,
  FoldContextMenuTrigger,
  FoldContextMenuContent,
  FoldContextMenuItem,
  FoldContextMenuCheckboxItem,
  FoldContextMenuRadioGroup,
  FoldContextMenuRadioItem,
  FoldContextMenuLabel,
  FoldContextMenuSeparator,
  FoldContextMenuShortcut,
  FoldContextMenuSub,
  FoldContextMenuSubTrigger,
  FoldContextMenuSubContent,
} = await import("@/registry/fold-ui/fold-context-menu/fold-context-menu");

afterEach(cleanup);
const h = React.createElement;
const { act } = React;

function contextMenuEvent(target, init = {}) {
  return act(async () => {
    target.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: init.clientX ?? 120,
        clientY: init.clientY ?? 80,
      }),
    );
  });
}

test("opens on contextmenu, uses leaves, and executes items with focus return", async () => {
  const picked = [];
  const box = await render(
    h(
      FoldContextMenu,
      null,
      h(FoldContextMenuTrigger, null, "Right click sheet"),
      h(
        FoldContextMenuContent,
        null,
        h(FoldContextMenuLabel, null, "Sheet"),
        h(
          FoldContextMenuItem,
          { onSelect: () => picked.push("duplicate") },
          "Duplicate",
          h(FoldContextMenuShortcut, null, "Cmd+D"),
        ),
        h(FoldContextMenuItem, { disabled: true, onSelect: () => picked.push("locked") }, "Locked"),
        h(FoldContextMenuSeparator),
        h(FoldContextMenuItem, { onSelect: () => picked.push("archive") }, "Archive"),
      ),
    ),
  );

  const trigger = box.querySelector('[data-slot="context-menu-trigger"]');
  assert.ok(trigger);
  assert.equal(document.querySelector('[role="menu"]'), null, "menu closed initially");

  await contextMenuEvent(trigger, { clientX: 140, clientY: 90 });

  const menu = document.querySelector('[role="menu"]');
  assert.ok(menu, "menu opens on contextmenu");
  const items = [...menu.querySelectorAll('[role="menuitem"]')];
  assert.equal(items.length, 3);
  assert.ok(items[0].closest(".fold-leaf"), "items render inside cascading leaves");
  assert.equal(items[1].getAttribute("aria-disabled"), "true");

  await click(items[1]);
  assert.deepEqual(picked, [], "disabled item does not select");
  assert.ok(document.querySelector('[role="menu"]'), "disabled item keeps menu open");

  await click(items[0]);
  assert.deepEqual(picked, ["duplicate"]);
  assert.equal(document.querySelector('[role="menu"]')?.getAttribute("data-open"), "false");
  assertFocus(trigger);
});

test("keyboard navigation: Shift+F10 opens, arrows wrap skipping disabled, Escape closes", async () => {
  const box = await render(
    h(
      FoldContextMenu,
      null,
      h(FoldContextMenuTrigger, null, "Canvas"),
      h(
        FoldContextMenuContent,
        null,
        h(FoldContextMenuItem, null, "Cut"),
        h(FoldContextMenuItem, { disabled: true }, "Paste"),
        h(FoldContextMenuItem, null, "Delete"),
      ),
    ),
  );

  const trigger = box.querySelector('[data-slot="context-menu-trigger"]');
  await act(async () => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
  });

  const menu = document.querySelector('[role="menu"]');
  assert.ok(menu);
  const items = [...menu.querySelectorAll('[role="menuitem"]')];
  assertFocus(items[0]);

  await key(items[0], "ArrowDown");
  assertFocus(items[2], "skips disabled item");

  await key(items[2], "ArrowDown");
  assertFocus(items[0], "wraps to first enabled item");

  await key(items[0], "End");
  assertFocus(items[2]);

  await key(items[2], "Home");
  assertFocus(items[0]);

  await key(items[0], "Escape");
  assert.equal(document.querySelector('[role="menu"]')?.getAttribute("data-open"), "false");
  assertFocus(trigger);
});

test("checkbox and radio items update state and expose ARIA roles", async () => {
  let checked = false;
  let paper = "kozo";

  function Harness() {
    const [showGrid, setShowGrid] = React.useState(false);
    const [choice, setChoice] = React.useState("kozo");
    checked = showGrid;
    paper = choice;
    return h(
      FoldContextMenu,
      { defaultOpen: true },
      h(FoldContextMenuTrigger, null, "Desk"),
      h(
        FoldContextMenuContent,
        null,
        h(FoldContextMenuCheckboxItem, { checked: showGrid, onCheckedChange: setShowGrid }, "Show grid"),
        h(
          FoldContextMenuRadioGroup,
          { value: choice, onValueChange: setChoice },
          h(FoldContextMenuRadioItem, { value: "kozo" }, "Kozo"),
          h(FoldContextMenuRadioItem, { value: "gampi" }, "Gampi"),
        ),
      ),
    );
  }

  await render(h(Harness));
  const check = document.querySelector('[role="menuitemcheckbox"]');
  assert.equal(check.getAttribute("aria-checked"), "false");
  await click(check);
  assert.equal(checked, true);

  const radios = [...document.querySelectorAll('[role="menuitemradio"]')];
  assert.equal(radios[0].getAttribute("aria-checked"), "true");
  assert.equal(radios[1].getAttribute("aria-checked"), "false");
  await click(radios[1]);
  assert.equal(paper, "gampi");
});

test("submenu opens with ArrowRight and closes with ArrowLeft", async () => {
  const selected = [];
  const box = await render(
    h(
      FoldContextMenu,
      null,
      h(FoldContextMenuTrigger, null, "Workspace"),
      h(
        FoldContextMenuContent,
        null,
        h(FoldContextMenuItem, null, "Copy"),
        h(
          FoldContextMenuSub,
          null,
          h(FoldContextMenuSubTrigger, null, "Export"),
          h(
            FoldContextMenuSubContent,
            null,
            h(FoldContextMenuItem, { onSelect: () => selected.push("svg") }, "SVG"),
            h(FoldContextMenuItem, { onSelect: () => selected.push("pdf") }, "PDF"),
          ),
        ),
      ),
    ),
  );

  const trigger = box.querySelector('[data-slot="context-menu-trigger"]');
  await contextMenuEvent(trigger);
  const subTrigger = document.querySelector('[data-slot="context-menu-sub-trigger"]');
  assert.ok(subTrigger);
  await key(subTrigger, "ArrowRight");

  const menus = [...document.querySelectorAll('[role="menu"]')];
  assert.equal(menus.length, 2, "submenu opens");
  const subItems = [...menus[1].querySelectorAll('[role="menuitem"]')];
  assertFocus(subItems[0]);

  await key(subItems[0], "ArrowLeft");
  assertFocus(subTrigger);

  await key(subTrigger, "ArrowRight");
  await click(document.querySelectorAll('[role="menu"]')[1].querySelector('[role="menuitem"]'));
  assert.deepEqual(selected, ["svg"]);
});

test("controlled open, disabled root, className/ref passthrough, and reduced motion", async () => {
  setReducedMotion(true);
  const states = [];
  const triggerRef = React.createRef();
  const box = await render(
    h(
      FoldContextMenu,
      { open: false, onOpenChange: (v) => states.push(v), disabled: true, className: "custom-ctx" },
      h(FoldContextMenuTrigger, { ref: triggerRef, className: "custom-trigger" }, "Locked area"),
      h(FoldContextMenuContent, null, h(FoldContextMenuItem, null, "Action")),
    ),
  );

  assert.ok(box.querySelector(".custom-ctx"));
  assert.ok(triggerRef.current?.classList.contains("custom-trigger"));
  await contextMenuEvent(triggerRef.current);
  assert.deepEqual(states, [], "disabled context menu ignores contextmenu");
});
