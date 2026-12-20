import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OrigamiEngine, descriptor, presets, validate } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import { BLOB, PILE } from "../registry/fold-ui/lib/fold-ui/origami/arrange";
import {
  EM,
  advance,
  area,
  arrangement,
  envelope,
  pieces,
  place,
  plan,
  project as projectPoint,
  traceMask,
} from "../registry/fold-ui/lib/fold-ui/origami/layout";
import { designed } from "../registry/fold-ui/lib/fold-ui/origami/strip";

const masks = JSON.parse(
  readFileSync(new URL("./fixtures/glyph-masks.json", import.meta.url)),
);
function glyphOf(char) {
  const known = designed(char, EM);
  if (known) return known;
  const { advance: wide, runs } = masks.glyphs[char];
  const alpha = new Uint8Array(masks.width * masks.height);
  let i = 0;
  runs.forEach((n, k) => {
    if (k % 2) alpha.fill(255, i, i + n);
    i += n;
  });
  return traceMask(alpha, wide);
}
const chars = (text) => [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
const outlines = (layout, t, scene) =>
  pieces(layout, t, scene)
    .filter(({ poly }) => area(poly) > 1e-3)
    .map(({ poly, pose, matrix }) => poly.map((p) => place(matrix, projectPoint(pose, p))));
const box = (polys) => {
  const pts = polys.flat();
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const mid = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const STARTS = ["strip", "blob", "pile", "fan", "pinwheel"];
const ORDERS = ["along-strip", "left-to-right", "center-out", "random-seeded"];
const scene = (extra) => ({ ...presets.crisp, connection: "loose", ...extra });

test("start, envelope and panel order are part of the scene schema", () => {
  for (const key of ["start", "connection", "envelope", "panelOrder", "panelStagger"])
    assert.ok(key in descriptor.params, key);
  for (const start of STARTS) assert.ok(validate(scene({ start })), start);
  assert.equal(validate(scene({ start: "heap" })), false);
  assert.equal(validate(scene({ envelope: 41 })), false);
  assert.equal(validate(scene({ panelOrder: "spiral" })), false);
  // Scenes saved before these keys load with the flat strip.
  const old = { ...presets.crisp };
  for (const key of ["start", "envelope", "panelOrder", "panelStagger"]) delete old[key];
  assert.equal(OrigamiEngine.fromJSON(old).toJSON().start, "strip");
  const blob = scene({ start: "blob", panelOrder: "center-out", envelope: 4 });
  assert.deepEqual(OrigamiEngine.fromJSON(JSON.parse(JSON.stringify(new OrigamiEngine(blob)))).toJSON(), blob);
});

test("every panel stays inside the envelope at every progress", () => {
  const margin = 8;
  for (const text of ["Origami", "折り紙", "🦊"])
    for (const char of chars(text)) {
      const layout = plan(glyphOf(char));
      for (const start of STARTS)
        for (const panelOrder of ORDERS) {
          const s = scene({ start, panelOrder, envelope: margin, seed: 5 });
          // Independent of the engine's own envelope: the start and the final
          // shape together, grown by the margin.
          const a = box(outlines(layout, 0, s)),
            b = box(outlines(layout, 1, s));
          const room = [
            Math.min(a[0], b[0]) - margin - 1e-6,
            Math.min(a[1], b[1]) - margin - 1e-6,
            Math.max(a[2], b[2]) + margin + 1e-6,
            Math.max(a[3], b[3]) + margin + 1e-6,
          ];
          for (let i = 0; i <= 40; i++)
            for (const poly of outlines(layout, i / 40, s))
              for (const [x, y] of poly)
                assert.ok(
                  x >= room[0] && x <= room[2] && y >= room[1] && y <= room[3],
                  `${char} ${start} ${panelOrder} t=${i / 40} (${x.toFixed(1)}, ${y.toFixed(1)})`,
                );
        }
    }
});

test("a tighter envelope never lets a panel out", () => {
  const layout = plan(glyphOf("g"));
  for (const envelopeMargin of [0, 2, 20]) {
    const s = scene({ start: "pile", envelope: envelopeMargin });
    const room = envelope(layout, s);
    for (let i = 0; i <= 20; i++)
      for (const [x, y] of outlines(layout, i / 20, s).flat())
        assert.ok(x >= room[0] - 1e-6 && x <= room[2] + 1e-6 && y >= room[1] - 1e-6 && y <= room[3] + 1e-6);
  }
});

test("panels end exactly in the folded glyph in every start mode", () => {
  const layout = plan(glyphOf("g"));
  const folded = layout.glyph.strips.flatMap((s) => s.panels.filter((p) => area(p) > 1e-3));
  for (const start of STARTS) {
    const done = outlines(layout, 1, scene({ start }));
    assert.equal(done.length, folded.length);
    for (const poly of done)
      assert.ok(
        folded.some((q) => q.every((p, i) => Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1]) < 1e-6)),
        start,
      );
  }
});

test("strip: flat strips on the baseline, as before", () => {
  const layout = plan(glyphOf("O"));
  for (const poly of outlines(layout, 0, scene({ start: "strip" })))
    for (const [, y] of poly) assert.ok(y > EM - 20 - 1e-6 && y < EM + 1e-6);
  assert.ok(Math.abs(advance(layout, 0, scene()) - layout.open) < 1e-6);
});

test("blob: every panel gathered in one small disc around the glyph's centre", () => {
  for (const char of ["O", "g", "紙", "🦊"]) {
    const layout = plan(glyphOf(char));
    const s = scene({ start: "blob" });
    const [cx, cy] = arrangement(layout, s).anchor;
    for (const poly of outlines(layout, 0, s))
      for (const [x, y] of poly)
        assert.ok(Math.hypot(x - cx, y - cy) <= BLOB + 1e-6, `${char} ${x} ${y}`);
    assert.ok(Math.abs(advance(layout, 0, s) - layout.glyph.width) < 1e-6);
  }
});

test("pile: panels stacked flat and aligned inside one small square", () => {
  for (const char of ["O", "g", "紙", "🦊"]) {
    const layout = plan(glyphOf(char));
    const s = scene({ start: "pile" });
    const [cx, cy] = arrangement(layout, s).anchor;
    const [x0, y0, x1, y1] = box(outlines(layout, 0, s));
    const slack = 3;
    assert.ok(x1 - x0 <= PILE + slack && y1 - y0 <= PILE + slack, char);
    assert.ok(Math.abs(mid([x0, y0, x1, y1])[0] - cx) < 2 && Math.abs(mid([x0, y0, x1, y1])[1] - cy) < 2, char);
    for (const poly of outlines(layout, 0, s)) {
      // Flat: the panel's long edges are horizontal.
      for (const [a, b] of [[1, 2], [3, 0]]) assert.ok(Math.abs(poly[a][1] - poly[b][1]) < 1e-6, `${char} tilt`);
    }
  }
});

test("fan: panels reach out from one pivot, spread left to right", () => {
  const layout = plan(glyphOf("紙"));
  const s = scene({ start: "fan" });
  const polys = outlines(layout, 0, s);
  const [cx] = arrangement(layout, s).anchor;
  const base = box(polys);
  const heads = polys.map((p) => Math.atan2(
    (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4 - base[3],
    (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4 - cx,
  ));
  assert.ok(Math.max(...heads) - Math.min(...heads) > 1.2, "fans out over more than 70 degrees");
  for (let i = 1; i < heads.length; i++) assert.ok(heads[i] >= heads[i - 1] - 0.4, "ordered across the fan");
});

test("pinwheel: panels sit on one ring, evenly spaced", () => {
  const layout = plan(glyphOf("紙"));
  const s = scene({ start: "pinwheel" });
  const polys = outlines(layout, 0, s);
  const [cx, cy] = arrangement(layout, s).anchor;
  const at = polys.map((p) => [
    p.reduce((sum, q) => sum + q[0], 0) / 4 - cx,
    p.reduce((sum, q) => sum + q[1], 0) / 4 - cy,
  ]);
  const radii = at.map(([x, y]) => Math.hypot(x, y));
  assert.ok(Math.max(...radii) - Math.min(...radii) < 8, "one ring");
  assert.ok(Math.max(...radii) < 30);
});

test("no start mode reads as the final text", () => {
  for (const char of ["O", "g", "紙", "🦊"]) {
    const layout = plan(glyphOf(char));
    for (const start of STARTS) {
      const s = scene({ start });
      const a = outlines(layout, 0, s),
        b = outlines(layout, 1, s);
      let same = 0;
      a.forEach((poly, i) => {
        if (poly.every((p, k) => Math.hypot(p[0] - b[i][k][0], p[1] - b[i][k][1]) < 0.5)) same++;
      });
      assert.ok(same < a.length || a.length === 1, `${char} ${start}`);
    }
    const [bx0, , bx1] = box(outlines(layout, 1, scene())),
      [x0, y0, x1, y1] = box(outlines(layout, 0, scene({ start: "blob" })));
    assert.ok(x1 - x0 < (bx1 - bx0) * 0.6 + 1 && y1 - y0 < 2 * BLOB + 1);
  }
});

test("panel order sets who opens first", () => {
  const layout = plan(glyphOf("紙"));
  const delays = (panelOrder, seed = 1) =>
    arrangement(layout, scene({ panelOrder, seed })).panels.map((p) => p.delay);
  const panels = arrangement(layout, scene()).panels;
  const left = delays("left-to-right");
  const byX = panels.map((_, i) => i).sort((a, b) => panels[a].center[0] - panels[b].center[0] || panels[a].center[1] - panels[b].center[1]);
  byX.forEach((id, rank) => assert.ok(Math.abs(left[id] - rank / (panels.length - 1)) < 1e-9));
  const out = delays("center-out"),
    mx = (Math.min(...panels.map((p) => p.center[0])) + Math.max(...panels.map((p) => p.center[0]))) / 2;
  const nearest = out.indexOf(0);
  assert.ok(panels.every((p) => Math.abs(panels[nearest].center[0] - mx) <= Math.abs(p.center[0] - mx) + 1e-9));
  const along = delays("along-strip");
  assert.equal(Math.min(...along), 0);
  assert.equal(Math.max(...along), 1);
  assert.deepEqual(delays("random-seeded", 9), delays("random-seeded", 9));
  assert.notDeepEqual(delays("random-seeded", 9), delays("random-seeded", 10));
  for (const order of ORDERS)
    assert.deepEqual([...delays(order)].sort((a, b) => a - b).map((d) => Math.round(d * (panels.length - 1))), panels.map((_, i) => i));
});

test("the first panel in order opens before the last one moves", () => {
  const layout = plan(glyphOf("O"));
  const s = scene({ start: "pile", panelOrder: "left-to-right", panelStagger: 0.8 });
  const a = outlines(layout, 0, s),
    b = outlines(layout, 0.1, s);
  const moved = a.map((poly, i) => poly.some((p, k) => Math.hypot(p[0] - b[i][k][0], p[1] - b[i][k][1]) > 1e-6));
  assert.ok(moved.some(Boolean) && !moved.every(Boolean));
});

test("start modes are deterministic for a seed", () => {
  const layout = plan(glyphOf("紙"));
  for (const start of STARTS) {
    const s = scene({ start, seed: 3, panelOrder: "random-seeded" });
    assert.deepEqual(outlines(layout, 0.37, s), outlines(layout, 0.37, s));
  }
});
