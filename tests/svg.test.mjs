import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LIMITS,
  foldSvg,
  parseColor,
  parsePath,
  parseSvg,
  parseTransform,
  rasterize,
  rasterizeGlyph,
  viewBoxMatrix,
} from "../registry/fold-ui/lib/fold-ui/origami/svg.ts";
import {
  EM,
  area,
  pieces,
  place,
  plan,
  project,
} from "../registry/fold-ui/lib/fold-ui/origami/layout.ts";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { SVG_FIXTURES } from "./fixtures/svg-fixtures.mjs";

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const maskIoU = (a, b) => {
  let inter = 0,
    uni = 0;
  for (let i = 0; i < a.length; i++) {
    const onA = a[i] > 0,
      onB = b[i] > 0;
    if (onA && onB) inter++;
    if (onA || onB) uni++;
  }
  return inter / (uni || 1);
};

test("path commands, relative and absolute, land where they should", () => {
  const { rings, closed, error } = parsePath("M10 10 h20 v20 H10 z m40 0 l10 0 0 10 Z");
  assert.equal(error, undefined);
  assert.equal(rings.length, 2);
  assert.deepEqual(closed, [true, true]);
  assert.deepEqual(rings[0], [[10, 10], [30, 10], [30, 30], [10, 30], [10, 10]]);
  assert.deepEqual(rings[1].at(-1), [50, 10]);
  // Implicit lineto after moveto, and numbers packed without separators.
  assert.deepEqual(parsePath("M0,0 5-5.5.5 1").rings[0], [[0, 0], [5, -5.5], [0.5, 1]]);
});

test("curves flatten adaptively to tolerance and arcs accept packed flags", () => {
  const coarse = parsePath("M0 0 C0 100 100 100 100 0 S200 -100 200 0", 4).rings[0];
  const fine = parsePath("M0 0 C0 100 100 100 100 0 S200 -100 200 0", 0.25).rings[0];
  assert.deepEqual(coarse.at(-1), [200, 0]);
  assert.deepEqual(fine.at(-1), [200, 0]);
  assert.ok(fine.length > coarse.length, `expected finer tolerance to produce more points (${fine.length} vs ${coarse.length})`);

  const q = parsePath("M0 0 Q50 100 100 0 T200 0", 0.5).rings[0];
  assert.deepEqual(q.at(-1), [200, 0]);

  // a rx ry rot large sweep x y, flags written as "01".
  const a = parsePath("M0 0a10 10 0 0110 10", 0.05).rings[0];
  assert.ok(close(a.at(-1)[0], 10) && close(a.at(-1)[1], 10));
  for (const [x, y] of a) assert.ok(Math.hypot(x - 0, y - 10) < 10 + 1e-6);
});

test("bad path data keeps what was read and reports it", () => {
  const { rings, error } = parsePath("M0 0 L10 0 L10 10 L oops");
  assert.ok(error);
  assert.deepEqual(rings[0], [[0, 0], [10, 0], [10, 10]]);
});

test("basic shapes include rounded rects, circles, ellipses, polygons, polylines, lines", () => {
  const rounded = parseSvg('<svg viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="60" rx="15"/></svg>');
  assert.equal(rounded.shapes.length, 1);
  assert.ok(rounded.shapes[0].rings[0].length > 8, "rounded rect flattens corner arcs");
  // Corners must be rounded inward from (10, 10).
  assert.ok(rounded.shapes[0].rings[0].every(([x, y]) => Math.hypot(x - 10, y - 10) > 4));

  const sharp = parseSvg('<svg viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="60"/></svg>');
  assert.equal(sharp.shapes[0].rings[0].length, 5);

  const line = parseSvg('<svg viewBox="0 0 100 100"><line x1="10" y1="50" x2="90" y2="50" stroke="#000" stroke-width="8" stroke-linecap="round"/></svg>');
  assert.equal(line.shapes.length, 1);
  assert.equal(line.shapes[0].fill, false);
  assert.ok(line.shapes[0].strokeRings?.length > 0, "stroked line produces filled outline");
});

test("transforms compose through nested groups and <use> / <symbol>", () => {
  const m = parseTransform("translate(10 5) scale(2)");
  assert.deepEqual(m, [2, 0, 0, 2, 10, 5]);
  const { shapes } = parseSvg(
    '<svg><g transform="translate(100 0)"><rect x="0" y="0" width="10" height="10" transform="rotate(90)"/></g></svg>',
  );
  const [[x, y]] = shapes[0].rings[0].slice(1);
  assert.ok(close(x, 100) && close(y, 10));

  const used = parseSvg(`
    <svg viewBox="0 0 100 100">
      <defs>
        <symbol id="badge" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></symbol>
        <rect id="box" x="0" y="0" width="10" height="10"/>
      </defs>
      <use href="#box" x="20" y="30" fill="#ff0000"/>
      <use xlink:href="#badge" x="50" y="50" width="20" height="20" fill="#00ff00"/>
    </svg>
  `);
  assert.equal(used.warnings.length, 0);
  assert.equal(used.shapes.length, 2);
  assert.equal(used.shapes[0].fillColor, "#ff0000");
  assert.deepEqual(used.shapes[0].rings[0][0], [20, 30]);
  assert.equal(used.shapes[1].fillColor, "#00ff00");
  const xs = used.shapes[1].rings[0].map((p) => p[0]);
  assert.ok(close(Math.min(...xs), 52, 0.5) && close(Math.max(...xs), 68, 0.5));
});

test("viewBox and preserveAspectRatio map meet, slice, and none", () => {
  const none = viewBoxMatrix([0, 0, 100, 100], 0, 0, 200, 100, "none");
  assert.deepEqual(none.matrix, [2, 0, 0, 1, 0, 0]);
  assert.equal(none.slice, false);

  const meet = viewBoxMatrix([0, 0, 100, 100], 0, 0, 200, 100, "xMidYMid meet");
  assert.deepEqual(meet.matrix, [1, 0, 0, 1, 50, 0]);

  const slice = viewBoxMatrix([0, 0, 100, 100], 0, 0, 200, 100, "xMidYMid slice");
  assert.deepEqual(slice.matrix, [2, 0, 0, 2, 0, -50]);
  assert.equal(slice.slice, true);

  // preserveAspectRatio="none" stretches a square into a 2:1 rectangle in foldSvg.
  const { glyph } = foldSvg(
    '<svg width="200" height="100" viewBox="0 0 100 100" preserveAspectRatio="none"><rect x="10" y="10" width="80" height="80"/></svg>',
  );
  assert.ok(close(glyph.width / glyph.height, 2, 0.05), `expected 2:1 aspect, got ${glyph.width / glyph.height}`);
});

test("compound paths and self-intersecting stars honor nonzero vs evenodd", () => {
  // Concentric squares with opposite winding: hole under both rules.
  const opp = "M0 0H100V100H0Z M30 30V70H70V30Z";
  for (const rule of ["nonzero", "evenodd"]) {
    const { glyph, report } = foldSvg(`<svg viewBox="0 0 100 100"><path fill-rule="${rule}" d="${opp}"/></svg>`);
    assert.equal(report.holes, 1, rule);
    const { alpha, size } = rasterizeGlyph(glyph, 100);
    assert.equal(alpha[50 * size + 12], 255, `${rule} outer`);
    assert.equal(alpha[50 * size + 50], 0, `${rule} hole`);
  }

  // Concentric squares with SAME winding: hole under evenodd, solid under nonzero.
  const same = "M0 0H100V100H0Z M30 30H70V70H30Z";
  assert.equal(foldSvg(`<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="${same}"/></svg>`).report.holes, 1);
  assert.equal(foldSvg(`<svg viewBox="0 0 100 100"><path fill-rule="nonzero" d="${same}"/></svg>`).report.holes, 0);

  // Self-intersecting 5-point pentagram: center hollow under evenodd, filled under nonzero.
  const pentD = "M50 5 L64 90 L10 38 L90 38 L36 90 Z";
  const eo = rasterizeGlyph(foldSvg(`<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="${pentD}"/></svg>`).glyph, 120);
  const nz = rasterizeGlyph(foldSvg(`<svg viewBox="0 0 100 100"><path fill-rule="nonzero" d="${pentD}"/></svg>`).glyph, 120);
  const centerIdx = 60 * 120 + 60;
  assert.equal(eo.alpha[centerIdx], 0, "pentagram center empty under evenodd");
  assert.equal(nz.alpha[centerIdx], 255, "pentagram center filled under nonzero");
});

test("strokes convert to filled outlines with caps, joins, and CSS class rules", () => {
  const svg = `
    <svg viewBox="0 0 100 100">
      <style>.ring { fill: none; stroke: #224466; stroke-width: 10; stroke-linejoin: round; }</style>
      <circle class="ring" cx="50" cy="50" r="35"/>
    </svg>
  `;
  const { glyph, report } = foldSvg(svg, { preserveColors: true });
  assert.equal(report.fallback, undefined);
  assert.equal(report.holes, 1);
  assert.equal(glyph.preserveColors, true);
  assert.equal(glyph.strips[0].colors?.[0], "#224466");
  const { alpha, size } = rasterizeGlyph(glyph, 120);
  assert.equal(alpha[60 * size + 60], 0, "stroked ring center stays hollow");
  assert.ok(alpha.some(Boolean));
});

test("colours parse hex, rgb, hsl, named, and gradients flatten with a warning", () => {
  assert.equal(parseColor("#f0a")?.hex, "#ff00aa");
  assert.equal(parseColor("rgb(16, 32, 48)")?.hex, "#102030");
  assert.equal(parseColor("hsl(0, 100%, 50%)")?.hex, "#ff0000");
  assert.equal(parseColor("cornflowerblue")?.hex, "#6495ed");
  assert.equal(parseColor("transparent"), null);

  const gradSvg = `
    <svg viewBox="0 0 100 100">
      <defs>
        <linearGradient id="g">
          <stop offset="0%" stop-color="#000000"/>
          <stop offset="100%" stop-color="#ffffff"/>
        </linearGradient>
      </defs>
      <rect x="10" y="10" width="80" height="80" fill="url(#g)"/>
    </svg>
  `;
  const { glyph, report } = foldSvg(gradSvg, { preserveColors: true });
  assert.equal(glyph.strips[0].colors?.[0], "#808080");
  assert.ok(report.warnings.some((w) => /gradient/i.test(w)));
});

test("unsupported features are reported honestly in plain text, never silently dropped", () => {
  const svg = `
    <svg viewBox="0 0 100 100">
      <defs>
        <filter id="blur"><feGaussianBlur stdDeviation="2"/></filter>
        <mask id="m"><rect width="100" height="100" fill="#fff"/></mask>
      </defs>
      <rect x="10" y="10" width="80" height="80" filter="url(#blur)" mask="url(#m)"/>
      <image href="photo.png" width="50" height="50"/>
      <text x="10" y="50">Hello</text>
      <use href="#missing"/>
    </svg>
  `;
  const { report } = foldSvg(svg);
  const joined = report.warnings.join(" | ");
  assert.ok(/filter/i.test(joined), joined);
  assert.ok(!/mask/i.test(joined), joined);
  assert.ok(/image/i.test(joined), joined);
  assert.ok(/text/i.test(joined), joined);
  assert.ok(/#missing/i.test(joined), joined);
});

test("clip paths, masks and markers shape the outline", () => {
  /** Share of the 100x100 view box covered by the parsed shapes. */
  const cover = (body) => {
    const parsed = parseSvg(`<svg viewBox="0 0 100 100">${body}</svg>`);
    const signed = (r) => r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - p[1] * r[(i + 1) % r.length][0], 0) / 2;
    return { parsed, area: parsed.shapes.reduce((sum, s) => sum + Math.abs((s.fill ? s.rings : s.strokeRings).reduce((a, r) => a + signed(r), 0)), 0) };
  };
  const near = (got, want, what) => assert.ok(Math.abs(got - want) < want * 0.02, `${what}: ${got} vs ${want}`);

  const clip = cover('<clipPath id="c"><rect width="50" height="100"/></clipPath><rect x="10" y="10" width="80" height="80" clip-path="url(#c)"/>');
  near(clip.area, 40 * 80, "clip path");
  const mask = cover('<mask id="m"><rect width="100" height="100" fill="#fff"/><rect x="40" y="40" width="20" height="20" fill="#000"/></mask><rect x="10" y="10" width="80" height="80" mask="url(#m)"/>');
  near(mask.area, 80 * 80 - 20 * 20, "mask with a hole");
  const marker = cover('<marker id="e" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse"><rect width="10" height="10"/></marker><path d="M10 50H60" stroke="#000" stroke-width="2" fill="none" marker-end="url(#e)"/>');
  near(marker.area, 50 * 2 + 10 * 10, "end marker");
  for (const { parsed } of [clip, mask, marker]) assert.deepEqual(parsed.warnings, []);

  const bad = cover('<rect width="50" height="50" clip-path="url(#nope)"/>');
  near(bad.area, 2500, "missing clip path");
  assert.ok(bad.parsed.warnings.some((w) => /not supported/i.test(w)), bad.parsed.warnings.join(" | "));
});

test("golden IoU >= 0.95 for all six fixtures (circle, heart, star, letter-a, apple, multi-subpath-icon)", () => {
  for (const [name, svg] of Object.entries(SVG_FIXTURES)) {
    const { glyph, report } = foldSvg(svg, { preserveColors: true });
    assert.equal(report.fallback, undefined, `${name}: unexpected fallback ${report.fallback}`);
    assert.ok(report.panels >= 2, `${name}: expected foldable panels`);

    // Reference high-resolution rasterization of the original SVG vs unfolded panel union.
    const { shapes } = parseSvg(svg, { tolerance: 0.0003 });
    const refMask = rasterize(shapes, 256).alpha;
    const unfoldedMask = rasterizeGlyph(glyph, 256).alpha;
    const iou = maskIoU(refMask, unfoldedMask);
    assert.ok(iou >= 0.95, `${name}: IoU ${iou.toFixed(4)} < 0.95`);
  }
});

test("panel trees maintain hinge continuity (< 1e-6), 3D rigid motion (no 2D scale), and flat baseline at t=0", () => {
  const STARTS = ["strip", "blob", "pile", "fan", "pinwheel"];
  const SAMPLES = Array.from({ length: 11 }, (_, i) => i / 10);

  for (const [name, svg] of Object.entries(SVG_FIXTURES)) {
    const { glyph } = foldSvg(svg);
    const layout = plan(glyph);

    for (const start of STARTS) {
      for (const t of SAMPLES) {
        const s = { ...presets.crisp, start };
        const frames = pieces(layout, t, s);
        assert.ok(frames.length > 0, `${name} ${start} t=${t}`);

        // 1. Hinge continuity along every tree crease edge (< 1e-6).
        for (const piece of frames) {
          const st = glyph.strips[piece.strip];
          assert.ok(st.parents, `${name}: SVG strip should be a panel tree`);

          // 2. No 2D scaling in placement matrix (pure rigid rotation + translation).
          const [a, b, c, d] = piece.matrix;
          const det = a * d - b * c;
          assert.ok(close(det, 1, 1e-6), `${name} ${start} t=${t}: matrix det=${det}`);
          assert.ok(close(Math.hypot(a, b), 1, 1e-6), `${name} ${start} t=${t}: matrix col1 norm`);
          assert.ok(close(Math.hypot(c, d), 1, 1e-6), `${name} ${start} t=${t}: matrix col2 norm`);

          // 3. Orthonormal 3D rotation in pose (no 3D scaling/shear).
          const [u, v, n] = piece.pose;
          assert.ok(close(dot3(u, u), 1, 1e-6) && close(dot3(v, v), 1, 1e-6) && close(dot3(n, n), 1, 1e-6));
          assert.ok(close(dot3(u, v), 0, 1e-6));

          const pIdx = st.parents[piece.panel];
          if (pIdx < 0) continue;
          const parent = frames.find((f) => f.strip === piece.strip && f.panel === pIdx);
          assert.ok(parent, `${name}: missing parent panel ${pIdx}`);
          for (const end of st.creases[piece.panel]) {
            const [ax, ay] = place(piece.matrix, project(piece.pose, end));
            const [bx, by] = place(parent.matrix, project(parent.pose, end));
            const gap = Math.hypot(ax - bx, ay - by);
            assert.ok(gap < 1e-6, `${name} ${start} t=${t}: hinge gap ${gap}`);
          }
        }
      }
    }

    // At progress 0 in strip mode, every component lies flat (|nz| = 1) on the baseline y <= EM.
    const at0 = pieces(layout, 0, presets.crisp).filter(({ poly }) => area(poly) > 1e-3);
    const ys0 = at0.flatMap(({ poly, pose, matrix }) =>
      poly.map((p) => place(matrix, project(pose, p))[1]),
    );
    const xs0 = at0.flatMap(({ poly, pose, matrix }) =>
      poly.map((p) => place(matrix, project(pose, p))[0]),
    );
    for (const p of at0) assert.ok(close(Math.abs(p.pose[2][2]), 1, 1e-6), `${name}: flat at t=0`);
    assert.ok(close(Math.max(...ys0), EM, 1e-5), `${name}: sits on baseline at t=0`);
    assert.ok(Math.min(...xs0) >= -1e-5, `${name}: inside left bound at t=0`);

    // At progress 1, every panel lands on its exact unfolded SVG geometry.
    const at1 = pieces(layout, 1, presets.crisp);
    for (const p of at1) {
      for (const q of p.poly) {
        const [x, y] = place(p.matrix, project(p.pose, q));
        assert.ok(Math.hypot(x - q[0], y - q[1]) < 1e-6, `${name}: exact end state`);
      }
    }
  }
});

test("complex 5,000-node path simplifies within fidelity panel budget and reports it", () => {
  const cmds = [];
  for (let i = 0; i < 5000; i++) {
    const a = (i / 5000) * Math.PI * 2;
    const r = 42 + 4 * Math.sin(a * 12);
    cmds.push(`${i === 0 ? "M" : "L"}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  const svg = `<svg viewBox="0 0 100 100"><path d="${cmds.join(" ")} Z"/></svg>`;
  const { report } = foldSvg(svg, { maxPanels: 120 });
  assert.equal(report.fallback, undefined);
  assert.equal(report.simplified, true);
  assert.ok(report.panels <= 120, `expected panels <= 120, got ${report.panels}`);
  assert.ok(report.warnings.some((w) => w.startsWith("Simplified")));
});

test("shapes too thin or too many to simplify still fold, within the panel budget", () => {
  const svg = (body) => `<svg viewBox="0 0 200 200">${body}</svg>`;
  const bars = Array.from({ length: 100 }, (_, i) => `<rect x="10" y="${i * 2}" width="180" height="0.3"/>`);
  const dots = (n) =>
    Array.from({ length: n }, (_, i) => `<circle cx="${5 + (i % 30) * 6.5}" cy="${5 + Math.floor(i / 30) * 6.5}" r="2"/>`);
  for (const [body, maxPanels, tall] of [
    [bars, 90, 90],
    [dots(900), 280, 90],
    [dots(120), 40, 45], // four rows of thirty
    [dots(900), 8, 60],
  ]) {
    const { glyph, report } = foldSvg(svg(body.join("")), { maxPanels });
    const panels = glyph.strips.reduce((sum, strip) => sum + strip.panels.length, 0);
    assert.equal(report.fallback ?? false, false);
    assert.ok(panels <= maxPanels, `${panels} panels, budget ${maxPanels}`);
    assert.ok(panels > maxPanels / 2, `only ${panels} of ${maxPanels} panels used`);
    const ys = glyph.strips.flatMap((strip) => strip.panels.flat().map(([, y]) => y));
    const height = Math.max(...ys) - Math.min(...ys);
    assert.ok(height > tall, `covers only ${height} of the height`);
  }
});

test("never throws: junk, empty and oversized input fall back or simplify", () => {
  for (const junk of [
    "",
    "not svg",
    "<svg></svg>",
    '<svg><path d="Mx"/></svg>',
    '<svg><rect width="0" height="5"/></svg>',
    null,
    undefined,
    42,
  ]) {
    const { glyph, report } = foldSvg(junk);
    assert.ok(glyph.strips.length > 0);
    assert.ok(report.fallback);
  }
  const many = `<svg>${'<path d="' + Array.from({ length: 50000 }, (_, i) => `L${i % 9} ${(i * 7) % 9}`).join(" ").replace(/^L/, "M") + '"/>'}</svg>`;
  const { report } = foldSvg(many);
  assert.ok(report.points <= LIMITS.points * 1.01);
  assert.ok(report.warnings.some((w) => w.startsWith("Simplified")));
});
