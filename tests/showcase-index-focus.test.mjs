import test from "node:test";
import { assertFocus, blur, cleanup, key, React, render, wait } from "./helpers/dom.mjs";
import { SHOWCASE_GROUPS, flattenGroups } from "@/app/_landing/entries/index";

const { ShowcaseIndex } = await import("../app/_landing/showcase-index.tsx");

test.afterEach(cleanup);

test("index keyboard: focus comes back when the unfolding group drops it a few frames later", async () => {
  const entries = flattenGroups(SHOWCASE_GROUPS);
  function Harness() {
    const [selected, setSelected] = React.useState(0);
    return React.createElement(ShowcaseIndex, {
      groups: SHOWCASE_GROUPS, entries, selected, onPick: setSelected, onPreload() {},
    });
  }
  const box = await render(React.createElement(Harness));
  const tab = (i) => box.querySelector(`#t-${entries[i].id}`);
  await key(tab(0), "ArrowDown");
  await wait(200);
  assertFocus(tab(1));
  // A drawer turning visibility:hidden for a moment leaves focus on <body>.
  await blur(tab(1));
  await wait(120);
  assertFocus(tab(1));
});
