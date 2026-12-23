import test from "node:test";
import assert from "node:assert/strict";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain";
import { presets, validate } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import { tracePixels } from "../registry/fold-ui/lib/fold-ui/origami/glyph";
import { plan, planWord } from "../registry/fold-ui/lib/fold-ui/origami/layout";
import { buildMesh, resolveLayers, ringSignedArea } from "../registry/fold-ui/lib/fold-ui/origami/mesh";
import { resolveTarget, standardTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph";
import { configJSON, reactSnippet } from "../lib/playground-export";

/** Pixels painted by `colour(x, y)`: `[r, g, b]`, or nothing for clear. */
function raster(width, height, colour) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = colour(x + 0.5, y + 0.5);
      if (c) data.set([...c, 255], (y * width + x) * 4);
    }
  return { width, height, data };
}
const RED = [214, 40, 40];
const BLUE = [30, 60, 200];
const covered = (regions) =>
  regions.reduce(
    (sum, r) =>
      sum + Math.abs(ringSignedArea(r.outer)) - r.holes.reduce((s, h) => s + Math.abs(ringSignedArea(h)), 0),
    0,
  );
const within = (value, target, share) =>
  assert.ok(Math.abs(value - target) <= target * share, `${value} is not within ${share} of ${target}`);

const ring = raster(160, 160, (x, y) => {
  const d = Math.hypot(x - 80, y - 80);
  return d < 60 && d > 30 ? [0, 0, 0] : undefined;
});
/** A red disc with a blue square in the middle, as an emoji would be. */
const badge = raster(160, 160, (x, y) =>
  Math.abs(x - 80) < 24 && Math.abs(y - 80) < 24
    ? BLUE
    : Math.hypot(x - 80, y - 80) < 60
      ? RED
      : undefined,
);
const inWhite = (pixels) => ({
  ...pixels,
  data: pixels.data.map((v, i) => (i % 4 < 3 && pixels.data[i - (i % 4) + 3] ? 255 : v)),
});
const DISC = Math.PI * 60 ** 2;
/** Resolved shapes have a longest side of 1000; both drawings are 120 pixels across. */
const SCALE = (1000 / 120) ** 2;
const badgeDrawing = { ...tracePixels(badge), width: 160 };

test("plain ink is traced to its outline, holes included, without a colour", () => {
  const { layers, coloured } = tracePixels(ring, inWhite(ring));
  assert.equal(coloured, false);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].color, undefined);
  const { regions } = resolveLayers(layers);
  assert.equal(regions.length, 1);
  assert.equal(regions[0].holes.length, 1);
  within(covered(regions), Math.PI * (60 ** 2 - 30 ** 2) * SCALE, 0.01);
});

test("a colour drawing keeps each colour, its area, and leaves no gap between them", () => {
  const { layers, coloured } = tracePixels(badge, badge);
  assert.equal(coloured, true);
  const { regions } = resolveLayers(layers);
  const colours = new Map();
  for (const r of regions) colours.set(r.color, (colours.get(r.color) ?? 0) + covered([r]));
  assert.equal(colours.size, 2);
  const areas = [...colours.values()].sort((a, b) => a - b);
  within(areas[0], 48 ** 2 * SCALE, 0.03);
  within(areas[1], (DISC - 48 ** 2) * SCALE, 0.03);
  within(areas[0] + areas[1], DISC * SCALE, 0.01);
});

test("a busy picture stays whole when its outlines are simplified to the panel budget", () => {
  // A disc shaded in bands and flecked all over, as a turtle's shell is.
  const shades = [[40, 90, 50], [80, 150, 70], [140, 200, 110], [230, 210, 90]];
  const busy = raster(240, 240, (x, y) => {
    const [u, v] = [x - 120, y - 120];
    if (Math.hypot(u, v) > 110 + 5 * Math.sin(Math.atan2(v, u) * 9)) return undefined;
    const wave = Math.sin(x / 6 + Math.sin(y / 9) * 2) + Math.cos(y / 7 + Math.sin(x / 11) * 2);
    return shades[Math.min(3, Math.max(0, Math.floor(wave + 2)))];
  });
  const { layers } = tracePixels(busy);
  const { regions } = resolveLayers(layers);
  const mesh = buildMesh(layers, { maxPanels: 160 });
  const panels = mesh.strips.flatMap((strip) => strip.panels);
  // Panels do not overlap, so their area falls short by exactly the holes.
  within(panels.reduce((sum, p) => sum + Math.abs(ringSignedArea(p)), 0), covered(regions), 0.03);
  assert.ok(mesh.simplified && mesh.panels <= 160, `${mesh.panels} panels`);
});

test("nothing drawn traces to nothing", () => {
  assert.deepEqual(tracePixels(raster(20, 20, () => undefined)), { layers: [], coloured: false });
});

test("text with a font, and characters the built-in letters lack, are drawn", () => {
  const asked = [];
  const drawText = (text, font) => {
    asked.push([text, font?.family]);
    return badgeDrawing;
  };
  resolveTarget(textTarget("A"), { drawText });
  assert.deepEqual(asked, [], "a built-in letter needs no drawing");
  resolveTarget(textTarget("Hi", undefined, { font: { family: "Georgia" } }), { drawText });
  resolveTarget(textTarget("A🌸🌿B"), { drawText });
  assert.deepEqual(asked, [["Hi", "Georgia"], ["🌸🌿", undefined]]);
});

test("text keeps the font's colours unless it asks for plain paper", () => {
  const drawText = () => badgeDrawing;
  const own = resolveTarget(textTarget("🌸"), { drawText, preserveColors: false });
  assert.equal(own.preserveColors, true);
  assert.equal(new Set(own.regions.map((r) => r.color)).size, 2);
  const plain = resolveTarget(textTarget("🌸", undefined, { preserveColors: false }), { drawText });
  assert.equal(plain.preserveColors, false);
  assert.equal(plain.regions.length, 1);
});

test("where nothing can be drawn, text says so instead of failing", () => {
  const { regions, warnings } = resolveTarget(textTarget("🌸"), { drawText: () => undefined });
  assert.ok(regions.length);
  assert.match(warnings.join(), /could not be drawn/);
});

test("an emoji folds from one sheet and its colours are printed where they show", () => {
  const chain = compileChain([standardTarget("square"), textTarget("🌸")], { drawText: () => badgeDrawing });
  const frame = chain.evaluate(1);
  assert.equal(frame.colorBlend, 1);
  assert.equal(chain.evaluate(0).colorBlend, 0);
  const { patches, scale } = frame.prints;
  const area = new Map();
  for (const { rings, color } of patches) {
    const size = Math.abs(rings.reduce((sum, r) => sum + ringSignedArea(r), 0)) * scale ** 2;
    area.set(color, (area.get(color) ?? 0) + size);
  }
  assert.equal(area.size, 2);
  // Paper that lies partly under other paper is printed too, so there is never less than shows.
  const [blue, red] = [...area.values()].sort((a, b) => a - b);
  const share = 48 ** 2 / DISC;
  assert.ok(blue >= frame.visibleArea * share * 0.97);
  assert.ok(red >= frame.visibleArea * (1 - share) * 0.97);
});

test("a scrap too small to draw still gets a finite place", () => {
  const strip = (panel) => ({ panels: [panel], creases: [] });
  const glyph = {
    strips: [
      strip([[0, 0], [60, 0], [60, 100], [0, 100]]),
      strip([[70, 0], [70.01, 0], [70.01, 0.01]]),
    ],
    width: 80,
    height: 100,
  };
  for (const layout of [plan(glyph), planWord([glyph, glyph])])
    assert.ok(
      !/NaN|null/.test(JSON.stringify(layout)),
      "every number in the layout is finite",
    );
});

test("a scene may name a font, and a malformed one is refused", () => {
  const scene = { ...presets.crisp, font: { family: "Georgia", weight: 700, style: "italic" } };
  assert.ok(validate(scene));
  assert.ok(validate(presets.crisp));
  for (const font of ["Georgia", { weight: 400 }, { family: "" }, { family: "Georgia", style: "bold" }])
    assert.equal(validate({ ...presets.crisp, font }), false, JSON.stringify(font));
});

test("exports carry the font for words and leave it out for an SVG", () => {
  const scene = { ...presets.crisp, text: "Hi", font: { family: "Georgia" } };
  const theme = { id: "221", name: "Carmine and black" };
  assert.match(reactSnippet({ scene, theme }), /Georgia/);
  assert.deepEqual(JSON.parse(configJSON({ scene, theme })).scene.font, scene.font);
  const svg = '<svg viewBox="0 0 2 2"><path d="M0 0h2v2z"/></svg>';
  assert.doesNotMatch(reactSnippet({ scene, theme, svg }), /Georgia/);
  assert.equal(JSON.parse(configJSON({ scene, theme, svg })).scene.font, undefined);
});
