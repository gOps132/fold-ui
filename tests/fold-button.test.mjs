import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, React } from "./helpers/dom.mjs";
const { FoldButton } = await import("@/registry/fold-ui/fold-button/fold-button");

afterEach(cleanup);
const h = React.createElement;

test("the other side of a button is drawn but not part of its name", async () => {
  let pressed = 0;
  const box = await render(h(FoldButton, { turned: "Ordered", onClick: () => pressed++ }, "Order samples"));
  const button = box.querySelector("button");
  const under = button.querySelector("[aria-hidden='true'].fold-btn-under");
  assert.equal(under.textContent, "Ordered");
  assert.equal(button.textContent.replace(under.textContent, ""), "Order samples");
  await click(button);
  assert.equal(pressed, 1, "under jsdom there is no layout to sweep across, so the press lands at once or after the sweep");
});
