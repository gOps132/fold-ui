import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, React } from "./helpers/dom.mjs";
const { FoldAccordion } = await import("@/registry/fold-ui/fold-accordion/fold-accordion");

afterEach(cleanup);
const h = React.createElement;
const items = [
  { id: "side", title: "Which side?", pleats: ["The smoother one.", "It dried against the board."] },
  { id: "print", title: "Can I print?", content: "Yes." },
];

test("a pleated answer is one labelled region with a panel per pleat, shut until asked", async () => {
  const box = await render(h(FoldAccordion, { items }));
  const head = box.querySelector("button");
  const region = box.querySelector(`#${CSS_id(head.getAttribute("aria-controls"))}`);
  assert.equal(region.getAttribute("role"), "region");
  assert.equal(region.getAttribute("aria-labelledby"), head.id);
  assert.deepEqual([...region.children].map((c) => c.textContent), ["The smoother one.", "It dried against the board."]);
  assert.ok(region.hasAttribute("inert"));
  await click(head);
  assert.ok(!region.hasAttribute("inert"));
  assert.equal(head.getAttribute("aria-expanded"), "true");
});

function CSS_id(id) {
  return id.replace(/[^\w-]/g, "\\$&");
}
