import { test } from "node:test";
import assert from "node:assert/strict";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import {
  EM,
  area,
  pieces,
  place,
  planWord,
  project,
  sheetPoint,
  textureTransform,
} from "../registry/fold-ui/lib/fold-ui/origami/layout";
import { THEMES, tokens, themeCss, oklch } from "../lib/themes.ts";
import { TEXTILES, contrast, legible, patternInk, printed } from "../registry/fold-ui/lib/fold-ui/origami/textile";
import { designed } from "../registry/fold-ui/lib/fold-ui/origami/strip";

const scene = { ...presets.crisp };
const word = planWord([..."FOLD"].map((c) => designed(c, EM)));
const near = (a, b, msg) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `${msg}: ${a} vs ${b}`);

test("both panels at a crease read the same spot of the sheet", () => {
  word.glyph.strips.forEach((strip, s) => {
    strip.creases.forEach((crease, i) => {
      for (const end of crease)
        near(sheetPoint(word, s, i, end), sheetPoint(word, s, i + 1, end), `strip ${s} crease ${i}`);
    });
  });
});

test("the whole word is one sheet: strips sit end to end without overlap", () => {
  const spans = word.glyph.strips.map((strip, s) => {
    const xs = strip.panels.flatMap((poly, i) =>
      area(poly) > 1e-3 ? poly.map((p) => sheetPoint(word, s, i, p)[0]) : [],
    );
    return [Math.min(...xs), Math.max(...xs)];
  });
  spans.sort((a, b) => a[0] - b[0]);
  assert.ok(Math.abs(spans[0][0]) < 1e-6, "sheet starts at 0");
  for (let i = 1; i < spans.length; i++)
    assert.ok(Math.abs(spans[i][0] - spans[i - 1][1]) < 1e-6, `strip ${i} continues strip ${i - 1}`);
  assert.ok(Math.abs(spans.at(-1)[1] - word.open) < 1e-6, "sheet is as wide as the open word");
});

test("the pattern rides its panel at every progress", () => {
  for (const t of [0, 0.3, 0.5, 0.8, 1]) {
    for (const piece of pieces(word, t, scene)) {
      if (area(piece.poly) < 1e-3) continue;
      const here = (p) => place(piece.matrix, project(piece.pose, p));
      const [a, b, , d] = piece.poly;
      const m = textureTransform(word, piece, [here(a), here(b), here(d)]);
      for (const p of piece.poly)
        near(place(m, sheetPoint(word, piece.strip, piece.panel, p)), here(p), `t=${t} strip ${piece.strip}`);
    }
  }
});

for (const mode of [undefined, "dark"]) {
  test(`${mode ?? "light"}: every palette's letters and pattern stay AA against the block they sit on`, () => {
    for (const theme of THEMES) {
      const t = tokens(theme, mode).tokens;
      const ground = t["--fold-ground"];
      for (const role of ["--fold-face", "--fold-back"]) {
        const base = legible(t[role], ground);
        const ink = patternInk(base, ground);
        const name = `${theme.name} ${role}`;
        assert.ok(contrast(base, ground) >= 4.5, `${name}: paper ${contrast(base, ground).toFixed(2)}`);
        assert.ok(contrast(ink, ground) >= 4.5, `${name}: pattern ${contrast(ink, ground).toFixed(2)}`);
        assert.ok(contrast(ink, base) >= 1.12, `${name}: pattern still shows (${contrast(ink, base).toFixed(2)})`);
      }
    }
  });
}

test("a dye that already passes is printed as it is", () => {
  assert.equal(legible("#111314", "#f8f0df"), "#111314");
});

test("each palette prints its own textile, in light and dark", () => {
  assert.equal(new Set(THEMES.map((t) => t.textile)).size, THEMES.length);
  for (const theme of THEMES) assert.ok(TEXTILES.includes(theme.textile), theme.name);
  const css = themeCss();
  for (const theme of THEMES)
    assert.ok(css.includes(`--fold-textile: ${theme.textile};`), `${theme.name} emits its textile`);
});

const hueGap = (a, b) => {
  const d = Math.abs(oklch(a)[2] - oklch(b)[2]) % 360;
  return Math.min(d, 360 - d);
};

for (const mode of [undefined, "dark"]) {
  test(`${mode ?? "light"}: the word keeps each palette's hues, and its two faces differ`, () => {
    for (const theme of THEMES) {
      const t = tokens(theme, mode).tokens;
      const out = printed(theme.textile, t["--fold-face"], t["--fold-back"], t["--fold-ground"]);
      for (const [role, side] of [["--fold-face", out.face], ["--fold-back", out.back]]) {
        const [, chroma] = oklch(t[role]);
        const [, got] = oklch(side.base);
        if (chroma > 0.05) {
          assert.ok(hueGap(t[role], side.base) < 8, `${theme.name} ${role}: hue moved ${hueGap(t[role], side.base).toFixed(1)}deg`);
          assert.ok(got > chroma * 0.5, `${theme.name} ${role}: went grey (${got.toFixed(3)} of ${chroma.toFixed(3)})`);
        }
        assert.ok(contrast(side.base, t["--fold-ground"]) >= 4.5, `${theme.name} ${role}: AA`);
      }
      assert.ok(contrast(out.face.base, out.back.base) >= 2, `${theme.name}: faces ${contrast(out.face.base, out.back.base).toFixed(2)}`);
    }
  });
}

test("the ground behind the word is the same by day and night, so dark mode keeps the dyes", () => {
  for (const theme of THEMES)
    assert.equal(tokens(theme).tokens["--fold-ground"], tokens(theme, "dark").tokens["--fold-ground"], theme.name);
});
