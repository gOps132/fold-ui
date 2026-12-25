import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { FoldKbd, FoldKbdGroup } = await import("@/registry/fold-ui/fold-kbd/fold-kbd");

afterEach(cleanup);
const h = React.createElement;

test("renders native kbd element with ref, className, and grain variable", async () => {
  const ref = React.createRef();
  const box = await render(
    h(FoldKbd, { ref, grain: 0.5, className: "custom-key" }, "K"),
  );
  const el = box.querySelector('kbd[data-slot="kbd"]');
  assert.ok(el);
  assert.equal(ref.current, el);
  assert.ok(el.classList.contains("fold-kbd"));
  assert.ok(el.classList.contains("custom-key"));
  assert.equal(el.style.getPropertyValue("--fold-grain"), "0.5");
  assert.equal(el.textContent, "K");
});

test("renders FoldKbdGroup wrapping multiple keys with ref and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldKbdGroup,
      { ref, className: "shortcut-row" },
      h(FoldKbd, null, "Cmd"),
      h("span", { "aria-hidden": "true" }, "+"),
      h(FoldKbd, null, "K"),
    ),
  );
  const group = box.querySelector('[data-slot="kbd-group"]');
  assert.ok(group);
  assert.equal(group.tagName, "KBD");
  assert.equal(ref.current, group);
  assert.ok(group.classList.contains("fold-kbd-group"));
  assert.ok(group.classList.contains("shortcut-row"));
  const keys = group.querySelectorAll('kbd[data-slot="kbd"]');
  assert.equal(keys.length, 2);
  assert.deepEqual([...keys].map((k) => k.textContent), ["Cmd", "K"]);
});
