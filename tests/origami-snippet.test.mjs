import test from "node:test";
import assert from "node:assert/strict";
import { presets, validate } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import { configJSON, reactSnippet } from "../lib/playground-export";

const scene = { ...presets.crisp, text: "折り紙", start: "pile", paper: "#111314", back: "#a62c37" };
const theme = { id: "221", name: "Carmine and black" };
const svg = '<svg viewBox="0 0 20 20"><path d="M2 2h16v9l-7 7H2z"/></svg>';

test("the config carries the Wada combination and a scene that validates", () => {
  const config = JSON.parse(configJSON({ scene, theme }));
  assert.equal(config.theme, "221");
  assert.ok(validate(config.scene));
  assert.equal(config.scene.start, "pile");
  assert.equal(config.scene.text, "折り紙");
  assert.equal(config.scene.paper, "#111314");
  assert.equal(config.svg, undefined);
});

test("an SVG config carries the markup and no text or mode", () => {
  const config = JSON.parse(configJSON({ scene: { ...scene, text: "" }, theme, svg }));
  assert.equal(config.theme, "221");
  assert.equal(config.svg, svg);
  assert.equal(config.scene.text, undefined);
  assert.equal(config.scene.mode, undefined);
});

test("the React snippet names the combination and uses the registry component", () => {
  const code = reactSnippet({ scene, theme });
  assert.match(code, /"use client"/);
  assert.match(code, /Wada No\. 221, Carmine and black/);
  assert.match(code, /OrigamiText/);
  assert.ok(code.includes('"start": "pile"'));
  assert.ok(code.includes('"back": "#a62c37"'));
  assert.ok(code.includes("折り紙"));
  const shape = reactSnippet({ scene, theme, svg });
  assert.match(shape, /OrigamiSvg/);
  assert.ok(shape.includes(JSON.stringify(svg)));
  assert.ok(!shape.includes('"text"'));
});

test("the React snippet names the printed cloth on text, and never on a shape", () => {
  assert.ok(reactSnippet({ scene, theme, texture: "shippo" }).includes('texture="shippo"'));
  assert.ok(reactSnippet({ scene, theme, texture: false }).includes("texture={false}"));
  assert.ok(!reactSnippet({ scene, theme }).includes("texture"));
  assert.ok(!reactSnippet({ scene, theme, svg, texture: "shippo" }).includes("texture"));
});
