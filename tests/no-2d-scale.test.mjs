import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Every rule whose selector matches `pattern`, with its declarations. */
function rules(pattern) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (pattern.test(m[1])) out.push({ selector: m[1].trim(), body: m[2] });
  }
  return out;
}

const SCALE = /\bscale(?:3d|X|Y|Z)?\s*\(/i;

test("press, corner and paper-button styles never use 2D scale", () => {
  const hits = rules(/\.(press|fold-corner|paper-button)\b/);
  assert.ok(hits.length >= 6, "expected to find the press and corner rules");
  for (const { selector, body } of hits) {
    assert.ok(!SCALE.test(body), `${selector} uses scale()`);
  }
});

test("the stylesheet has no scale() or scale property anywhere", () => {
  assert.ok(!SCALE.test(css), "scale() found in globals.css");
  assert.ok(!/^\s*scale\s*:/m.test(css), "scale property found");
});

test("corner and button folds turn in 3D", () => {
  const hover = rules(/\.fold-corner:is\(:hover, :focus-within\)::(before|after)/);
  assert.ok(hover.length >= 1);
  for (const { body } of hover) assert.match(body, /rotate[XY3d]*\(/i);
});
