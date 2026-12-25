import assert from "node:assert/strict";
import { test } from "node:test";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { lanesOf, wordBoxes } from "../registry/fold-ui/lib/fold-ui/origami/letters.ts";
import { standardTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";

const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Letters are plain bars; the emoji is a red square with a white bar in it. */
const drawText = (text) =>
  /\p{Extended_Pictographic}/u.test(text)
    ? {
        layers: [
          { rings: [box(0, 0, 100, 100)], color: "#d12a2a" },
          { rings: [box(20, 40, 80, 60)], color: "#ffffff" },
        ],
        width: 100,
        coloured: true,
      }
    : { layers: [{ rings: [box(0, 0, 40, 100)] }], width: 40, coloured: false };

const word = (text) => [standardTarget("square"), textTarget(text, undefined, { font: { family: "Test" }, perLetter: true })];

/** The runs of paper along the page, left to right, with empty page between them. */
const runs = (chain, t) => {
  const across = chain.evaluate(t).panels
    .filter((panel) => panel.visible !== false && panel.opacity !== 0)
    .map(({ poly, pose }) => poly.map(([x, y]) => map(pose, [x, y, 0])[0]))
    .map((xs) => [Math.min(...xs), Math.max(...xs)])
    .sort((a, b) => a[0] - b[0]);
  const found = [];
  for (const [from, to] of across) {
    const last = found.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else found.push([from, to]);
  }
  return found;
};

test("a word gets one sheet of paper for each letter, spaces none", () => {
  assert.equal(lanesOf(word("AB C"))?.length, 3);
  assert.equal(lanesOf(word("I❤️U"))?.length, 3);
});

test("words of different lengths, and text not asked for, stay one sheet", () => {
  const of = (text) => textTarget(text, undefined, { perLetter: true });
  assert.equal(lanesOf([of("AB"), of("ABC")]), undefined);
  assert.equal(lanesOf([standardTarget("square"), textTarget("AB")]), undefined);
});

const compile = (text, morphMode) => compileChain(word(text), { startShape: "square", morphMode, drawText });

for (const mode of ["fold", "cut"])
  test(`letters that ${mode} end where the word has them`, () => {
    const boxes = wordBoxes(word("A❤️B")[1], drawText);
    const chain = compile("A❤️B", mode);
    assert.equal(chain.maxProgress, 1);
    const ended = runs(chain, 1);
    assert.equal(ended.length, 3, JSON.stringify(ended));
    const wide = ended.map(([from, to]) => to - from);
    // The emoji is 100 wide and the letters 40.
    assert.ok(Math.abs(wide[1] / wide[0] - 2.5) < 0.25 && Math.abs(wide[0] / wide[2] - 1) < 0.1, JSON.stringify(wide));
    assert.equal(boxes.length, 3);
  });

test("letters folding side by side never touch", () => {
  const chain = compile("A❤️B", "fold");
  for (let t = 0; t <= 1.0001; t += 0.05) assert.ok(runs(chain, Math.min(1, t)).length >= 3, `apart at ${t.toFixed(2)}`);
});

test("an emoji that is cut out keeps all its colours", () => {
  const colours = JSON.stringify(compile("❤️A", "cut").evaluate(1).panels.map((panel) => panel.sheet ?? null));
  for (const colour of ["#d12a2a", "#ffffff"]) assert.ok(colours.includes(colour), colour);
});
