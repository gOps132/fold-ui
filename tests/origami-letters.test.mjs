import assert from "node:assert/strict";
import { test } from "node:test";
import { compileChain, magnify } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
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

/** The runs of paper along the page as the eye sees them, left to right, with empty page between them. */
const runs = (chain, t, scene) => {
  const across = chain.evaluate(t, scene).panels
    .filter((panel) => panel.visible !== false && panel.opacity !== 0)
    .map(({ poly, pose, sheet }) =>
      poly.map(([x, y]) => {
        const [px, , z] = map(pose, [x, y, 0]);
        return sheet.eye[0] + (px - sheet.eye[0]) * magnify(z, sheet.perspective);
      }),
    )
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

test("a word next to a sheet the chain does not start from stays one sheet", () => {
  const [square, letters] = word("AB");
  const strip = standardTarget("strip");
  assert.equal(lanesOf([square, letters, square])?.length, 2);
  assert.equal(lanesOf([strip, letters, strip], "strip")?.length, 2);
  assert.equal(lanesOf([square, letters, strip]), undefined);
  assert.equal(lanesOf([strip, letters, square], "strip"), undefined);
  const chain = compileChain([square, letters, strip], { startShape: "square", morphMode: "cut", drawText });
  assert.ok(chain.evaluate(1.3).panels.every((panel) => !panel.sheet?.eye), "no letter has an eye of its own");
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

/** What each letter covers on the page as the eye sees it. Every letter has the eye right above it. */
const covers = (chain, t, scene) => {
  const boxes = new Map();
  for (const { poly, pose, sheet, opacity } of chain.evaluate(t, scene).panels) {
    if (opacity === 0) continue;
    const key = String(sheet.eye);
    const box = boxes.get(key) ?? [Infinity, Infinity, -Infinity, -Infinity];
    for (const point of poly) {
      const at = map(pose, point);
      const seen = [0, 1].map((a) => sheet.eye[a] + (at[a] - sheet.eye[a]) * magnify(at[2], sheet.perspective));
      for (const a of [0, 1]) {
        box[a] = Math.min(box[a], seen[a]);
        box[a + 2] = Math.max(box[a + 2], seen[a]);
      }
    }
    boxes.set(key, box);
  }
  return [...boxes.values()];
};
const apart = (a, b) => [0, 1].some((k) => a[k + 2] <= b[k] + 1e-6 || b[k + 2] <= a[k] + 1e-6);

for (const startShape of ["square", "strip"])
  for (const mode of ["fold", "cut"])
    for (const stagger of [0, 0.6])
      test(`letters that ${mode} from a ${startShape} never touch with stagger ${stagger}`, () => {
        const options = { startShape, morphMode: mode, drawText };
        const [, one] = word("A❤️B");
        const [, two] = word("❤️AB");
        const chains = [[standardTarget(startShape), one], [one, two]].map((targets) => compileChain(targets, options));
        for (const order of ["left-to-right", "right-to-left"])
          for (const [i, chain] of chains.entries())
            for (let k = 0; k <= 40; k++) {
              const all = covers(chain, k / 40, { angle: 180, panelStagger: 0, order, stagger, seed: 0, custom: [] });
              const where = `chain ${i}, ${order}, at ${k / 40}`;
              assert.equal(all.length, 3, where);
              all.forEach((a, m) => all.slice(m + 1).forEach((b) => assert.ok(apart(a, b), `${where}: ${a} / ${b}`)));
            }
      });

test("an emoji that is cut out keeps all its colours", () => {
  const colours = JSON.stringify(compile("❤️A", "cut").evaluate(1).panels.map((panel) => panel.sheet ?? null));
  for (const colour of ["#d12a2a", "#ffffff"]) assert.ok(colours.includes(colour), colour);
});

test("a letter that comes twice folds in its own time", () => {
  const chain = compile("AAA", "fold");
  const lanes = (stagger) => {
    const { panels } = chain.evaluate(0.5, { angle: 180, panelStagger: 0, stagger, order: "left-to-right" });
    const size = panels.length / 3;
    return [0, 1, 2].map((i) => panels.slice(i * size, (i + 1) * size).map((panel) => panel.foldAmount));
  };
  const together = lanes(0);
  assert.deepEqual(together[0], together[2]);
  const [early, , late] = lanes(0.3);
  assert.notDeepEqual(early, late);
});

test("letters lose small bumps in a long word, never in a short one", () => {
  // A bar with a step in its side, too small to see once twenty letters share the page.
  const bumpy = () => ({
    layers: [{ rings: [[[0, 0], [40, 0], [40, 50], [40.6, 50], [40.6, 100], [0, 100]]] }],
    width: 40,
    coloured: false,
  });
  const facesPerLetter = (text) => {
    const chain = compileChain(word(text), { startShape: "square", morphMode: "cut", drawText: bumpy });
    const { panels } = chain.evaluate(1, undefined, true);
    return panels.length / text.length;
  };
  const [short, long] = [facesPerLetter("ABC"), facesPerLetter("ABCDEFGHIJKLMNOPQRST")];
  assert.ok(long < short, `${long} faces for a letter, ${short} in a short word`);
});
