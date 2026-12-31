import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { drawingKey } from "../registry/fold-ui/lib/fold-ui/origami/glyph.ts";
import { textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { saveFold } from "../registry/fold-ui/lib/fold-ui/origami/save.ts";
import { chainOfSaved } from "../registry/fold-ui/lib/fold-ui/origami/saved.ts";
import { targetsOf } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";

/** What a file holds. */
const stored = (value) => JSON.parse(JSON.stringify(value));

/** A word as the save command recorded it from a real browser and font. */
function recorded(name) {
  const { text, weight, style, drawing } = JSON.parse(
    readFileSync(new URL(`./fixtures/drawn/${name}.drawing.json`, import.meta.url), "utf8"),
  );
  const font = { family: "recorded", weight, style };
  return { target: textTarget(text, undefined, { font }), key: drawingKey(text, font), drawing };
}

for (const name of ["hi-geist", "hi-zen"]) {
  test(`${name} plays from a saved fold as the live engine folds the same drawing`, () => {
    const { target, key, drawing } = recorded(name);
    const fold = stored(saveFold(target, { drawings: [[key, drawing]] }));
    assert.deepEqual(fold.labels, ["Square sheet", "Hi"]);
    const drawText = (text, font) => (drawingKey(text, font) === key ? drawing : undefined);
    for (const surface of ["none", "table"]) {
      const live = compileChain(targetsOf({ targets: target }), { drawText, surface });
      const saved = chainOfSaved(fold, { surface });
      assert.equal(saved.maxProgress, live.maxProgress);
      assert.deepEqual(stored(saved.report), stored(live.report));
      assert.deepEqual(stored(saved.bounds), stored(live.bounds));
      assert.deepEqual(stored(saved.moments), stored(live.moments));
      assert.deepEqual(stored(saved.folds(saved.maxProgress)), stored(live.folds(live.maxProgress)));
      for (let i = 0; i < 7; i++) {
        const at = (i / 6) * live.maxProgress;
        for (const shownOnly of [false, true])
          assert.deepEqual(
            stored(saved.evaluate(at, undefined, shownOnly)),
            stored(live.evaluate(at, undefined, shownOnly)),
            `${surface}, progress ${at}, shownOnly ${shownOnly}`,
          );
      }
    }
  });
}

test("a drawing that brought its own colours is refused, as emoji are", () => {
  const { target, key, drawing } = recorded("hi-geist");
  assert.throws(
    () => saveFold(target, { drawings: [[key, { ...drawing, coloured: true }]] }),
    /emoji cannot be saved/i,
  );
});

test("a drawing of another word does not stand in for the one asked for", () => {
  const { key, drawing } = recorded("hi-geist");
  assert.throws(
    () => saveFold(textTarget("Ho", undefined, { font: { family: "recorded" } }), { drawings: [[key, drawing]] }),
    /"Ho" has none/,
  );
});

test("text that folds letter by letter cannot be saved", () => {
  const { target, key, drawing } = recorded("hi-geist");
  assert.throws(() => saveFold({ ...target, perLetter: true }, { drawings: [[key, drawing]] }), /letter by letter/);
});

for (const [what, layers] of [["no layers", []], ["a layer with no rings", [{ rings: [] }]]]) {
  test(`a drawing with ${what} is no drawing, not a reason to fold other letters`, () => {
    const { target, key, drawing } = recorded("hi-geist");
    assert.throws(() => saveFold(target, { drawings: [[key, { ...drawing, layers }]] }), /"Hi" has none/);
  });
}
