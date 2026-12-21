/**
 * Uniform-growth "stretch" option for uncut fold mode (non-physical).
 * ON: the sheet inflates uniformly over the animation so the folded silhouette reaches
 * the normalised target outline at full size. OFF (default): area-conserving, unchanged.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STANDARD_AREA,
  getStandardShape,
  normalizeRegionsToBox,
  resolveTarget,
  svgTarget,
} from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { polyArea } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";
import { bboxOf, foldedFinalPose, projectedPanels, runOracle } from "./helpers/final-pose-oracle.mjs";

const SHAPES = ["heart", "apple", "ring", "meta", "star"];

/** Longest side of the normalised target outline: the "full size" the stretched fold must reach. */
function targetSide(svg) {
  const res = resolveTarget(svgTarget(svg, {}, "t"), {});
  const norm = normalizeRegionsToBox(res.regions, getStandardShape("square").safeBox, 36);
  const b = bboxOf(norm.regions.map((r) => r.outer));
  return Math.max(b[2] - b[0], b[3] - b[1]);
}
const side = (polys) => {
  const b = bboxOf(polys);
  return Math.max(b[2] - b[0], b[3] - b[1]);
};
const sheetArea = (svg, label, opts) => runOracle(svg, label, opts).sheetArea;

for (const name of SHAPES) {
  test(`stretch OFF is the default and still conserves area (${name})`, () => {
    const off = runOracle(FIX[name], name);
    const explicit = runOracle(FIX[name], name, { stretch: false });
    assert.ok(off.areaError < 1e-6);
    assert.equal(explicit.sheetArea, off.sheetArea);
    assert.equal(explicit.iou, off.iou);
  });

  test(`stretch ON starts as the plain sheet and only grows in area (${name})`, () => {
    const start = foldedFinalPose(FIX[name], name, { stretch: true, t: 0 });
    const area0 = start.frame.panels.reduce((s, p) => s + p.area3d, 0);
    assert.ok(Math.abs(area0 - STANDARD_AREA) < 1e-6, `t=0 area ${area0}`);
    let prev = 0;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { frame } = foldedFinalPose(FIX[name], name, { stretch: true, t });
      const a = frame.panels.reduce((sum, p) => sum + polyArea(p.poly), 0);
      assert.ok(a >= prev - 1e-6, `sheet area shrank at t=${t}`);
      prev = a;
    }
  });

  test(`stretch ON keeps folds legal: no cut, hinge gap < 1e-12 (${name})`, () => {
    const r = runOracle(FIX[name], name, { stretch: true });
    assert.equal(r.cut, false);
    assert.ok(r.worstGap < 1e-12, `gap ${r.worstGap}`);
    assert.ok(r.sheetArea >= STANDARD_AREA - 1e-6, "growth must not shrink the sheet");
  });
}

for (const name of ["heart", "ring"]) {
  test(`stretch ON: final silhouette reaches the target outline at full size (${name})`, () => {
    const { frame } = foldedFinalPose(FIX[name], name, { stretch: true });
    const got = side(projectedPanels(frame));
    const want = targetSide(FIX[name]);
    assert.ok(Math.abs(got - want) / want < 0.04, `final side ${got.toFixed(2)} vs target ${want.toFixed(2)}`);
  });

  test(`stretch ON grows only as much as needed (${name})`, () => {
    const off = sheetArea(FIX[name], name, {});
    const on = sheetArea(FIX[name], name, { stretch: true });
    assert.ok(on > off * 1.2, "expected real growth for a shape the solver shrinks");
    const { frame } = foldedFinalPose(FIX[name], name, { stretch: true });
    assert.ok(side(projectedPanels(frame)) <= targetSide(FIX[name]) * 1.04, "overshoots the target");
  });
}

test("stretch ON final-pose IoU is reported per shape and never below the OFF value", () => {
  const rows = SHAPES.map((n) => [n, runOracle(FIX[n], n).iou, runOracle(FIX[n], n, { stretch: true }).iou]);
  for (const [n, off, on] of rows) assert.ok(on >= off - 1e-3, `${n}: ${on} < ${off}`);
  console.log(rows.map(([n, a, b]) => `${n} off=${a.toFixed(3)} on=${b.toFixed(3)}`).join("\n"));
});
