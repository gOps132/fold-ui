/**
 * Final-pose oracle for the uncut solver (docs/uncut-solver.md, section 5.1).
 * Folds an SVG from the standard 100x100 sheet, evaluates the t = 1 pose, and
 * compares the projected union of every panel with the SVG mask after a
 * similarity (scale + translation) alignment. Headless, no browser.
 */
import { map } from "../../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { presets } from "../../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import {
  STANDARD_AREA,
  auditCreaseSheet,
  compileFromStandardStart,
  evaluateProgram,
  polyArea,
  svgTarget,
} from "../../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { parseSvg, rasterize } from "../../registry/fold-ui/lib/fold-ui/origami/svg.ts";

export const SIZE = 256;
const MARGIN = 4; // same margin as svg.ts rasterize()

/** Scanline-fill polygons into a per-pixel layer count, window fitted like rasterize(). */
export function layerCounts(polys, window, size = SIZE) {
  const [x0, y0, x1, y1] = window;
  const scale = (size - 2 * MARGIN) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const ox = MARGIN + (size - 2 * MARGIN - (x1 - x0) * scale) / 2;
  const oy = MARGIN + (size - 2 * MARGIN - (y1 - y0) * scale) / 2;
  const counts = new Uint16Array(size * size);
  for (const poly of polys) {
    const p = poly.map(([x, y]) => [ox + (x - x0) * scale, oy + (y - y0) * scale]);
    for (let py = 0; py < size; py++) {
      const y = py + 0.5;
      const xs = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, ay] = p[j];
        const [bx, by] = p[i];
        if (ay <= y !== by <= y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.max(0, Math.ceil(xs[k] - 0.5));
        const to = Math.min(size - 1, Math.floor(xs[k + 1] - 0.5));
        for (let px = from; px <= to; px++) counts[py * size + px]++;
      }
    }
  }
  return { counts, scale };
}

export function bboxOf(polys) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
}

/** Project every visible-opacity panel of an evaluated frame onto the sheet plane. */
export function projectedPanels(frame) {
  return frame.panels
    .filter((p) => p.opacity > 0)
    .map((p) => p.poly.map((pt) => map(p.pose, pt)));
}

export function foldedFinalPose(svg, label = "svg", { stretch = false, t = 1 } = {}) {
  const prog = compileFromStandardStart(svgTarget(svg, {}, label), {
    startShape: "square",
    morphMode: "fold",
    stretch,
  });
  const frame = evaluateProgram(prog, t, presets.crisp);
  return { prog, frame };
}

/** Run every oracle check that is measurable headless; returns numbers, asserts nothing. */
export function runOracle(svg, label = "svg", options = {}) {
  const { prog, frame } = foldedFinalPose(svg, label, options);
  const polys = projectedPanels(frame);
  const box = bboxOf(polys);
  const { counts, scale } = layerCounts(polys, box);
  const target = rasterize(parseSvg(svg).shapes, SIZE).alpha;

  let inter = 0, uni = 0, rendered = 0, stray = 0;
  for (let i = 0; i < counts.length; i++) {
    const r = counts[i] > 0;
    const t = target[i] > 0;
    if (r) rendered++;
    if (r && t) inter++;
    if (r || t) uni++;
    if (r && !t) stray++;
  }

  const sheetArea = frame.panels.reduce((s, p) => s + polyArea(p.poly), 0);
  const audits = prog.phases.map((ph) => auditCreaseSheet(ph.sheet, undefined, 10));
  return {
    iou: inter / (uni || 1),
    /** Final footprint side relative to the 100-unit sheet (similarity scale s). */
    scaleToSheet: Math.max(box[2] - box[0], box[3] - box[1]) / 100,
    footprintFraction: (rendered / (scale * scale)) / STANDARD_AREA,
    strayPixels: stray,
    sheetArea,
    areaError: Math.abs(sheetArea - STANDARD_AREA),
    audits,
    cut: audits.some((a) => !a.ok),
    worstGap: Math.max(0, ...audits.map((a) => a.worstInteriorGap3D ?? 0)),
    panels: frame.panels.length,
  };
}
