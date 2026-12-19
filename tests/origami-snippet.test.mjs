import test from "node:test";
import assert from "node:assert/strict";
import { presets, validate } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import { reactSnippet, sceneJSON } from "../registry/fold-ui/lib/fold-ui/origami/snippet";

const scene = { ...presets.crisp, text: "折り紙", start: "pile" };

test("sceneJSON round-trips through fromJSON", () => {
  const back = JSON.parse(sceneJSON(scene));
  assert.ok(validate(back));
  assert.equal(back.start, "pile");
  assert.equal(back.text, "折り紙");
});

test("reactSnippet embeds the scene and the engine wiring", () => {
  const code = reactSnippet(scene);
  assert.match(code, /"use client"/);
  assert.match(code, /OrigamiEngine/);
  assert.ok(code.includes('"start": "pile"'));
  assert.ok(code.includes("折り紙"));
});
