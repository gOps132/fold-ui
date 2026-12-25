import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";

const type = await import("../registry/fold-ui/fold-typography/fold-typography.tsx");

test.afterEach(cleanup);
const h = React.createElement;

// The element each style must render, from the shadcn typography page.
const TAGS = {
  FoldH1: "H1", FoldH2: "H2", FoldH3: "H3", FoldH4: "H4",
  FoldP: "P", FoldLead: "P", FoldLarge: "DIV", FoldSmall: "SMALL", FoldMuted: "P",
  FoldBlockquote: "BLOCKQUOTE", FoldList: "UL", FoldInlineCode: "CODE",
};

for (const [name, tag] of Object.entries(TAGS)) {
  test(`${name} renders a <${tag.toLowerCase()}> that keeps the caller's props, class and ref`, async () => {
    const ref = React.createRef();
    const box = await render(h(type[name], { ref, id: "x", className: "mine" }, "Fold"));
    const el = box.firstElementChild;
    assert.equal(el.tagName, tag);
    assert.equal(el.textContent, "Fold");
    assert.equal(el.id, "x");
    assert.ok(el.classList.contains("mine"));
    assert.equal(ref.current, el);
  });
}
