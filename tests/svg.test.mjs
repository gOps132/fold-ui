import { test } from "node:test";
import assert from "node:assert/strict";
import {
  foldSvg,
  parsePath,
  parseSvg,
  parseTransform,
  rasterize,
  LIMITS,
} from "../registry/fold-ui/lib/fold-ui/origami/svg.ts";
import {
  EM,
  STRIP,
  area,
  pieces,
  place,
  plan,
  project,
} from "../registry/fold-ui/lib/fold-ui/origami/layout.ts";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test("path commands, relative and absolute, land where they should", () => {
  const { rings, error } = parsePath("M10 10 h20 v20 H10 z m40 0 l10 0 0 10 Z");
  assert.equal(error, undefined);
  assert.equal(rings.length, 2);
  assert.deepEqual(rings[0], [[10, 10], [30, 10], [30, 30], [10, 30], [10, 10]]);
  assert.deepEqual(rings[1].at(-1), [50, 10]);
  // Implicit lineto after moveto, and numbers packed without separators.
  assert.deepEqual(parsePath("M0,0 5-5.5.5 1").rings[0], [[0, 0], [5, -5.5], [0.5, 1]]);
});
test("curves end on their endpoints and arcs accept packed flags", () => {
  const c = parsePath("M0 0C0 10 10 10 10 0S20 -10 20 0").rings[0];
  assert.deepEqual(c.at(-1), [20, 0]);
  const q = parsePath("M0 0Q5 10 10 0T20 0").rings[0];
  assert.deepEqual(q.at(-1), [20, 0]);
  // a rx ry rot large sweep x y, flags written as "01".
  const a = parsePath("M0 0a10 10 0 0110 10").rings[0];
  assert.ok(close(a.at(-1)[0], 10) && close(a.at(-1)[1], 10));
  for (const [x, y] of a) assert.ok(Math.hypot(x - 0, y - 10) < 10 + 1e-6);
});
test("bad path data keeps what was read and reports it", () => {
  const { rings, error } = parsePath("M0 0 L10 0 L10 10 L oops");
  assert.ok(error);
  assert.deepEqual(rings[0], [[0, 0], [10, 0], [10, 10]]);
});
test("transforms compose through groups", () => {
  const m = parseTransform("translate(10 5) scale(2)");
  assert.deepEqual(m, [2, 0, 0, 2, 10, 5]);
  const { shapes } = parseSvg(
    '<svg><g transform="translate(100 0)"><rect x="0" y="0" width="10" height="10" transform="rotate(90)"/></g></svg>',
  );
  const [[x, y]] = shapes[0].rings[0].slice(1);
  assert.ok(close(x, 100) && close(y, 10));
});
test("compound paths keep their holes under both fill rules", () => {
  // Outer square clockwise, inner square counter-clockwise: a hole for nonzero.
  const d = "M0 0H100V100H0Z M30 30V70H70V30Z";
  for (const rule of ["nonzero", "evenodd"]) {
    const { shapes } = parseSvg(`<svg><path fill-rule="${rule}" d="${d}"/></svg>`);
    const { alpha, size } = rasterize(shapes, 100);
    const at = (x, y) => alpha[Math.round(y) * size + Math.round(x)];
    assert.equal(at(10, 50), 255, rule);
    assert.equal(at(50, 50), 0, rule);
  }
  assert.equal(foldSvg(`<svg><path d="${d}"/></svg>`).report.holes, 1);
});
test("stroked outlines and paint inherit from the root", () => {
  const { shapes } = parseSvg(
    '<svg fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><defs><rect width="9" height="9"/></defs></svg>',
  );
  assert.equal(shapes.length, 1);
  assert.equal(shapes[0].fill, false);
  assert.equal(shapes[0].stroke, 2);
  const { alpha, size } = rasterize(shapes, 120);
  // The ring is drawn, its middle is empty.
  assert.equal(alpha[60 * size + 60], 0);
  assert.ok(alpha.some(Boolean));
});
test("at progress 0 every SVG lies flat, in straight strips on the baseline", () => {
  const icons = [
    '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2"><path d="M4 4h16v16H4z"/><path d="M4 12h16"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zm0 5a5 5 0 1 1 0 10a5 5 0 1 1 0-10z"/></svg>',
    '<svg><polygon points="0,100 50,0 100,100"/></svg>',
  ];
  for (const svg of icons) {
    const { glyph, report } = foldSvg(svg);
    assert.equal(report.fallback, undefined, svg);
    assert.ok(glyph.strips.length > 0);
    const layout = plan(glyph);
    const polys = pieces(layout, 0, presets.crisp)
      .filter(({ poly }) => area(poly) > 1e-3)
      .map(({ poly, pose, matrix }) => poly.map((p) => place(matrix, project(pose, p))));
    assert.ok(polys.length > 0);
    for (const poly of polys) {
      for (const [x, y] of poly) {
        assert.ok(y > EM - STRIP - 1e-6 && y < EM + 1e-6, `y ${y}`);
        assert.ok(x > -1e-6 && x < layout.open + 1e-6, `x ${x}`);
      }
      for (const [a, b] of [[1, 2], [3, 0]]) assert.ok(close(poly[a][1], poly[b][1]), "tilt");
    }
  }
});
test("never throws: junk, empty and oversized input fall back or simplify", () => {
  for (const junk of ["", "not svg", "<svg></svg>", '<svg><path d="Mx"/></svg>', '<svg><rect width="0" height="5"/></svg>', null, undefined, 42]) {
    const { glyph, report } = foldSvg(junk);
    assert.ok(glyph.strips.length > 0);
    assert.ok(report.fallback);
  }
  const many = `<svg>${'<path d="' + Array.from({ length: 50000 }, (_, i) => `L${i % 9} ${(i * 7) % 9}`).join(" ").replace(/^L/, "M") + '"/>'}</svg>`;
  const { report } = foldSvg(many);
  assert.ok(report.points <= LIMITS.points * 1.01);
  assert.ok(report.warnings.some((w) => w.startsWith("Simplified")));
});
