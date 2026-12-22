/**
 * Slice 0 of docs/uncut-solver.md: the paper-budget law and the final-pose oracle.
 * Headless. No engine changes. Fixtures that the current solver cannot fold are
 * recorded as `todo` with their measured IoU so later slices show a number moving.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STANDARD_AREA,
  buildSquareToAccordionStrip,
  evaluateSheet,
} from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { SVG_FIXTURES } from "./fixtures/svg-fixtures.mjs";
import {
  bboxOf,
  layerCounts,
  projectedPanels,
  runOracle,
} from "./helpers/final-pose-oracle.mjs";

const EM = 100;

/** Pleat the square into N horizontal bands that stack on the bottom one (N-layer laminate band). */
function accordionSheet(N) {
  const h = EM / N;
  const panels = [];
  for (let i = 0; i < N; i++) {
    const y1 = EM - i * h;
    const y0 = y1 - h;
    panels.push({
      poly: [[0, y0], [EM, y0], [EM, y1], [0, y1]],
      parent: i === 0 ? -1 : i - 1,
      crease: [[0, y1], [EM, y1]],
      foldAngle: i === 0 ? 0 : (i % 2 === 1 ? -1 : 1) * Math.PI,
      visible: i === 0,
      layer: -i,
      depth: i,
    });
  }
  return {
    panels,
    startBounds: [0, 0, EM, EM],
    endBounds: [0, EM - h, EM, EM],
    totalArea: STANDARD_AREA,
    visibleArea: EM * h,
  };
}

function laminateMeasure(sheet) {
  const frame = evaluateSheet(sheet, 1);
  const polys = projectedPanels(frame);
  const { counts, scale } = layerCounts(polys, [0, 0, EM, EM], 1024);
  const pxArea = 1 / (scale * scale);
  let footprintPx = 0, layerPx = 0, maxLayers = 0;
  for (const c of counts) {
    if (c > 0) footprintPx++;
    layerPx += c;
    if (c > maxLayers) maxLayers = c;
  }
  return {
    footprint: footprintPx * pxArea,
    layered: layerPx * pxArea,
    maxLayers,
    bbox: bboxOf(polys),
    /** Area of one pixel row of the 100-unit-long band: the raster's resolution limit. */
    rowArea: EM * (1 / scale),
  };
}

test("budget law: an N-layer laminate band shows 10000 / N of paper, and paper is conserved", () => {
  for (const N of [2, 4, 5, 8, 10, 16, 20, 25, 50, 100]) {
    const m = laminateMeasure(accordionSheet(N));
    const expected = STANDARD_AREA / N;
    assert.ok(
      Math.abs(m.footprint - expected) <= 0.01 * expected + m.rowArea,
      `N=${N}: footprint ${m.footprint.toFixed(1)} vs ${expected}`,
    );
    // Sum of layers over the footprint is the whole sheet.
    assert.ok(
      Math.abs(m.layered - STANDARD_AREA) / STANDARD_AREA < 0.03,
      `N=${N}: layered area ${m.layered.toFixed(1)} vs ${STANDARD_AREA}`,
    );
    assert.equal(Math.round(m.layered / m.footprint), N);
    // Band length is the sheet side, band width is 100 / N.
    assert.ok(Math.abs(m.bbox[2] - m.bbox[0] - EM) < 1e-9);
    assert.ok(Math.abs(m.bbox[3] - m.bbox[1] - EM / N) < 1e-9, `N=${N}: band width`);
  }
});

test("budget law holds on the engine's own accordion strip (5 layers, 2000 visible)", () => {
  const m = laminateMeasure(buildSquareToAccordionStrip());
  assert.ok(Math.abs(m.footprint - 2000) / 2000 < 0.01, `footprint ${m.footprint}`);
  assert.equal(m.maxLayers, 5);
});

test("budget law: a band of aspect ratio R = L / w can be at most 10000 / R, wider than w = 100 / N is impossible", () => {
  // Visible area = w * L with L <= 100 gives w = 100 / N. A fixed band shape of aspect R
  // therefore needs N = R layers when L = 100 and shows 10000 / R, i.e. 1 / R of the sheet.
  for (const R of [4, 10, 20, 40]) {
    const m = laminateMeasure(accordionSheet(R));
    const aspect = (m.bbox[2] - m.bbox[0]) / (m.bbox[3] - m.bbox[1]);
    assert.ok(Math.abs(aspect - R) < 1e-9);
    assert.ok(Math.abs(m.footprint - STANDARD_AREA / R) <= 0.01 * (STANDARD_AREA / R) + m.rowArea);
  }
});

const META = `<svg viewBox="0 0 100 100"><path fill="none" stroke="#000" stroke-width="9" d="M50 50 C60 30 90 30 90 50 C90 70 60 70 50 50 C40 30 10 30 10 50 C10 70 40 70 50 50 Z"/></svg>`;
const RING = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="none" stroke="#000" stroke-width="12"/></svg>`;
const STAR = `<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="M50 6 L64 90 L10 38 L90 38 L36 90 Z"/></svg>`;

const FIXTURES = {
  heart: SVG_FIXTURES.heart,
  apple: SVG_FIXTURES.apple,
  meta: META,
  ring: RING,
  star: STAR,
};

// Invariants every fixture must satisfy today: no cut, area conserved, rigid hinges.
for (const [name, svg] of Object.entries(FIXTURES)) {
  test(`oracle invariants (${name}): no cut, area conserved, hinge gap < 1e-12`, () => {
    const r = runOracle(svg, name);
    assert.equal(r.cut, false, "auditCreaseSheet reported a cut");
    assert.ok(r.areaError < 1e-6, `area error ${r.areaError}`);
    assert.ok(r.worstGap < 1e-12, `hinge gap ${r.worstGap}`);
  });
}

// IoU gate (R1). The band solver (tests/uncut-band.test.mjs) carries ring and meta over it.
// Remove `todo` per fixture when a slice makes it pass.
const GATE = 0.95;
const PASSING = new Set(["ring", "meta"]);
for (const [name, svg] of Object.entries(FIXTURES)) {
  test(`oracle IoU >= ${GATE} (${name})`, { todo: PASSING.has(name) ? false : "OPEN: measured in docs/uncut-band.md" }, () => {
    const r = runOracle(svg, name);
    assert.ok(r.iou >= GATE, `${name} IoU ${r.iou.toFixed(4)}`);
  });
}

test("oracle regression guard: heart stays >= 0.94, failing fixtures do not get worse", () => {
  const floor = { heart: 0.94, apple: 0.68, ring: 0.98, meta: 0.96, star: 0.55 };
  for (const [name, svg] of Object.entries(FIXTURES)) {
    const r = runOracle(svg, name);
    assert.ok(r.iou >= floor[name], `${name} IoU ${r.iou.toFixed(4)} < floor ${floor[name]}`);
  }
});
