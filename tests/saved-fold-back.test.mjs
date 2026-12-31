import assert from "node:assert/strict";
import { test } from "node:test";
import { FRONT_TRIALS, PLEAT_SHARE, hideBack, solveBand } from "../registry/fold-ui/lib/fold-ui/origami/band.ts";
import { normalizeRegionsToBox, resolveTarget, svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { saveFold } from "../registry/fold-ui/lib/fold-ui/origami/save.ts";
import { createSavedOrigami } from "../registry/fold-ui/lib/fold-ui/origami/saved-origami.ts";
import { createOrigami } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";
import { paintedCanvas, uppermost } from "./fixtures/painted.mjs";
import { HEART, LOGO, STAR } from "./fixtures/saved-drawings.mjs";

globalThis.devicePixelRatio ??= 1;

const solid = (d, fill = "#56687a") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${fill}" d="${d}"/></svg>`;

const DRAWINGS = {
  mountain: solid("M2 80 L28 38 L38 52 L60 16 L98 80 Z"),
  storm: solid(
    "M10 46 L18 32 L32 30 L42 16 L62 16 L72 30 L86 34 L92 48 L82 58 L58 58 L66 62 L48 92 L52 68 L38 68 L46 58 L20 58 Z",
    "#4b4f63",
  ),
  triangle: solid("M50 8 L94 88 L6 88 Z"),
  "bento box": solid("M8 24 H92 V76 H8 Z"),
  star: STAR,
  heart: HEART,
  "site logo": LOGO,
};

/** A back no drawing here has in it. */
const BACK = "#28c828";
const isGreen = ([r, g, b]) => g > r + 60 && g > b + 60;

/** In its own colours a drawing's back is a pale tint of them, so there the back is what is in none of its fills. */
function backOf(markup, preserveColors) {
  const fills = [...markup.matchAll(/fill="#([0-9a-f]{6})"/g)].map(([, hex]) => hex.match(/../g).map((h) => parseInt(h, 16)));
  if (!preserveColors || !fills.length) return isGreen;
  return (rgb) => fills.every((fill) => fill.some((c, k) => Math.abs(c - rgb[k]) > 24));
}

/** How much of the figure shows the back, at `progress` of the saved fold. */
function backShown(markup, preserveColors, progress = 1) {
  const page = paintedCanvas();
  const fold = JSON.parse(JSON.stringify(saveFold(markup, { preserveColors })));
  const scene = { paper: "#c82828", back: BACK };
  const origami = createSavedOrigami(page.canvas, { fold, themed: false, progress: 0, scene, reducedMotion: () => false });
  page.fills.length = 0;
  origami.seek(progress);
  const shown = uppermost(page.fills, backOf(markup, preserveColors));
  origami.destroy();
  return shown;
}

/** A hairline along a crease, not a patch. */
const TOLERANCE = 0.0005;

for (const [name, markup] of Object.entries(DRAWINGS))
  for (const preserveColors of [true, false])
    test(`the folded ${name} shows no back${preserveColors ? " in its own colours" : ""}`, () => {
      const { share, found } = backShown(markup, preserveColors);
      assert.ok(share <= TOLERANCE, `${(share * 100).toFixed(2)}% shows the back, at ${found[0]?.map(Math.round)}`);
    });

test("the back still shows while the sheet folds", () => {
  assert.ok(backShown(DRAWINGS.mountain, false, 0.7).share > 0.02);
});

for (const name of ["mountain", "storm"])
  for (const preserveColors of [true, false])
    test(`the full engine shows no back in the folded ${name}${preserveColors ? " in its own colours" : ""}`, () => {
      const page = paintedCanvas();
      const scene = { paper: "#c82828", back: BACK };
      const options = { targets: DRAWINGS[name], preserveColors, themed: false, progress: 0, scene, reducedMotion: () => false };
      const origami = createOrigami(page.canvas, options);
      page.fills.length = 0;
      origami.seek(1);
      const { share } = uppermost(page.fills, backOf(DRAWINGS[name], preserveColors));
      origami.destroy();
      assert.ok(page.fills.length > 0 && share <= TOLERANCE, `${(share * 100).toFixed(2)}% shows the back`);
    });

function mountainBand() {
  const { regions } = resolveTarget(svgTarget(DRAWINGS.mountain, {}, "mountain"), {});
  const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
  return solveBand(square, normalizeRegionsToBox(regions, [8, 8, 92, 92], 72).regions).sheet.builtFrom.route;
}

test("a run is kept only after it is looked at all through the turns", () => {
  const plan = { ...mountainBand(), front: undefined };
  const moments = new Set();
  assert.ok(hideBack(plan, (tried) => (t) => (tried.front && moments.add(t), true)));
  assert.equal(moments.size, 49);
  assert.ok([...moments].every((t) => t > PLEAT_SHARE && t < 1), "a sample outside the turns");
});

test("the search for a run to fold in front stops at its trial limit", () => {
  const plan = { ...mountainBand(), front: undefined };
  let trials = 0;
  // Every run collides and the plain fold never does, so no trial succeeds.
  const found = hideBack(plan, (tried) => {
    if (tried.front) trials++;
    return () => !tried.front;
  });
  assert.equal(found, undefined);
  assert.equal(trials, FRONT_TRIALS);
});
