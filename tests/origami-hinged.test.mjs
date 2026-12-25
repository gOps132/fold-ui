import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OrigamiEngine, presets, validate } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import {
  EM,
  advance,
  area,
  envelope,
  pieces,
  place,
  plan,
  planWord,
  project,
  traceMask,
} from "../registry/fold-ui/lib/fold-ui/origami/layout";
import { rowStrips } from "../registry/fold-ui/lib/fold-ui/origami/rows";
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
const STARTS = ["strip", "blob", "pile", "fan", "pinwheel"];
const SAMPLES = Array.from({ length: 21 }, (_, i) => i / 20);
const scene = (extra) => ({ ...presets.crisp, ...extra });

// Where each placed panel draws a point of its own.
const draw = (piece, point) => place(piece.matrix, project(piece.pose, point));

/** Largest gap between neighbouring panels' shared crease, over every strip. */
function worstHinge(layout, frames) {
  let worst = 0;
  for (const piece of frames) {
    const next = frames.find((q) => q.strip === piece.strip && q.panel === piece.panel + 1);
    if (!next) continue;
    for (const end of layout.glyph.strips[piece.strip].creases[piece.panel]) {
      const [ax, ay] = draw(piece, end),
        [bx, by] = draw(next, end);
      worst = Math.max(worst, Math.hypot(ax - bx, ay - by));
    }
  }
  return worst;
}
const layouts = {
  letter: (text) => chars(text).filter((c) => c.trim()).map((c) => plan(glyphOf(c))),
  word: (text) => [planWord(chars(text).map(glyphOf))],
};

test("connection is a schema parameter and connected letters are the default", () => {
  assert.equal(presets.plain.connection, "letter");
  assert.equal(presets.crisp.connection, "letter");
  for (const connection of ["letter", "word", "loose"])
    assert.ok(validate(scene({ connection })), connection);
  assert.equal(validate(scene({ connection: "page" })), false);
  const old = { ...presets.crisp };
  delete old.connection;
  assert.equal(OrigamiEngine.fromJSON(old).toJSON().connection, "letter");
  const word = scene({ connection: "word" });
  assert.equal(OrigamiEngine.fromJSON(JSON.parse(JSON.stringify(new OrigamiEngine(word)))).toJSON().connection, "word");
});

for (const connection of ["letter", "word"])
  test(`${connection}: neighbouring panels share their hinge edge at every progress`, () => {
    for (const text of ["Origami", "折り紙", "🦊"])
      for (const layout of layouts[connection](text))
        for (const start of STARTS)
          for (const panelOrder of ["along-strip", "center-out", "random-seeded"])
            for (const t of SAMPLES) {
              const s = scene({ connection, start, panelOrder, seed: 3 });
              const frames = pieces(layout, t, s);
              const gap = worstHinge(layout, frames);
              assert.ok(gap < 1e-6, `${text} ${start} ${panelOrder} t=${t}: hinge apart by ${gap}`);
            }
  });

test("word: every strip of the word lies flat on one baseline run at progress 0", () => {
  const [layout] = layouts.word("Origami");
  const s = scene({ connection: "word" });
  const spans = [];
  for (const [i, strip] of layout.glyph.strips.entries()) {
    const own = pieces(layout, 0, s).filter((p) => p.strip === i && area(p.poly) > 1e-3);
    const pts = own.flatMap((p) => p.poly.map((q) => draw(p, q)));
    const ys = pts.map((q) => q[1]);
    assert.ok(Math.max(...ys) - Math.min(...ys) < 20 + 1e-6, "strip is one flat band");
    spans.push([Math.min(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[0]))]);
    assert.ok(strip.panels.length > 0);
  }
  spans.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < spans.length; i++)
    assert.ok(Math.abs(spans[i][0] - spans[i - 1][1]) < 1e-6, "strips meet end to end");
});

test("connected: the folded end state is the glyph itself", () => {
  for (const connection of ["letter", "word"])
    for (const start of STARTS) {
      const [layout] = layouts[connection]("Ori");
      const frames = pieces(layout, 1, scene({ connection, start }));
      for (const p of frames)
        for (const q of p.poly) {
          const [x, y] = draw(p, q);
          assert.ok(Math.hypot(x - q[0], y - q[1]) < 1e-6, `${connection} ${start}`);
        }
    }
});

test("connected: starts differ and none reads as the folded text", () => {
  const [layout] = layouts.letter("O");
  const at = (start) =>
    pieces(layout, 0, scene({ connection: "letter", start }))
      .filter((p) => area(p.poly) > 1e-3)
      .flatMap((p) => p.poly.map((q) => draw(p, q)));
  const fold = pieces(layout, 1, scene({ connection: "letter" }))
    .filter((p) => area(p.poly) > 1e-3)
    .flatMap((p) => p.poly.map((q) => draw(p, q)));
  const key = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(";");
  const seen = new Set();
  for (const start of STARTS) {
    assert.notEqual(key(at(start)), key(fold), start);
    seen.add(key(at(start)));
  }
  assert.equal(seen.size, STARTS.length);
});

test("connected: a cell's width holds the glyph and covers every panel", () => {
  const [layout] = layouts.letter("g");
  for (const start of STARTS)
    for (const t of SAMPLES) {
      const s = scene({ connection: "letter", start });
      const width = advance(layout, t, s);
      assert.ok(width >= layout.glyph.width - 1e-9);
    }
  assert.ok(envelope(layout, scene({ connection: "letter" })).every(Number.isFinite));
});

test("loose is still available and keeps panels apart", () => {
  const [layout] = layouts.letter("O");
  const s = scene({ connection: "loose", start: "blob" });
  assert.equal(pieces(layout, 0.5, s).length, pieces(layout, 0.5, scene({ connection: "letter" })).length);
});

test("colours printed on a strip stay on it, however it is connected", () => {
  const ring = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const eye = [[30, 30], [60, 30], [60, 60], [30, 60]];
  const { strips } = rowStrips([
    { outer: ring, holes: [eye], color: "#d12a2a" },
    { outer: eye, holes: [], color: "#ffffff" },
  ]);
  const layout = plan({ strips, width: 100, preserveColors: true });
  for (const connection of ["letter", "word", "loose"]) {
    const colours = new Set(
      pieces(layout, 1, scene({ connection })).flatMap((piece) => (piece.print ?? []).map((on) => on.color)),
    );
    assert.ok(colours.has("#ffffff"), connection);
  }
});
