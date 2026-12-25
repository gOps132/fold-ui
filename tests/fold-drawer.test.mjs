import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { cleanup, pointer, render, wait, React } from "./helpers/dom.mjs";
const { FoldDrawer } = await import("@/registry/fold-ui/fold-drawer/fold-drawer");

afterEach(cleanup);
const h = React.createElement;

const pleated = (props) =>
  h(FoldDrawer, { pleats: true, pull: true, ...props }, h("p", { key: "a" }, "Monday"), h("p", { key: "b" }, "Tuesday"));
const sheet = () => document.querySelector('[data-slot="fold-drawer"]');
const panels = () => [...document.querySelectorAll(".fold-drawer-panel")];
const grip = () => document.querySelector(".fold-drawer-pull");

test("each child is its own pleat and a shut drawer is inert", async () => {
  await render(pleated({ open: false }));
  assert.equal(panels().length, 2);
  assert.ok(sheet().hasAttribute("inert"));
  assert.equal(sheet().style.visibility, "hidden");
});

test("a tap on the grip opens and then shuts the drawer and reports it", async () => {
  const said = [];
  await render(pleated({ onOpenChange: (v) => said.push(v) }));
  const tap = async () => {
    await pointer(grip(), "pointerdown", { clientY: 10, button: 0 });
    await pointer(grip(), "pointerup", { clientY: 10 });
    await wait(900);
  };
  await tap();
  assert.equal(sheet().dataset.state, "open");
  assert.equal(said.at(-1), true);
  await tap();
  assert.equal(sheet().dataset.state, "closed");
  assert.equal(said.at(-1), false);
});
