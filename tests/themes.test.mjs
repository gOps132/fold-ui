import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GROUND, THEMES, contrast, themeCss, tokens, bookColours } from "../lib/themes.ts";

const source = JSON.parse(readFileSync(new URL("../lib/wada/combinations.json", import.meta.url)));

test("every theme is one whole book combination of two or three colours", () => {
  for (const theme of THEMES) {
    const names = bookColours(theme.id).map((c) => c.name);
    assert.ok(names.length >= 2 && names.length <= 3, theme.id);
    assert.deepEqual([...theme.blocks].sort(), [...names].sort(), `${theme.id} blocks`);
    for (const role of ["accent", "face", "back"]) assert.ok(names.includes(theme[role]), `${theme.id} ${role}`);
  }
});

test("the ground, the blocks and the faces are exact book colours", () => {
  for (const theme of THEMES) {
    const hex = (name) => source.combinations[theme.id].find((c) => c.name === name).hex;
    const { tokens: t } = tokens(theme);
    assert.equal(t["--paper"], GROUND.hex);
    theme.blocks.forEach((name, i) => assert.equal(t[`--block-${i + 1}`], hex(name)));
    assert.equal(t["--fold-face"], hex(theme.face));
    assert.equal(t["--fold-back"], hex(theme.back));
  }
});

test("every text token passes WCAG AA on every ground it sits on", () => {
  for (const theme of THEMES) {
    const { tokens: t } = tokens(theme);
    for (const ground of [t["--paper"], t["--sheet"], t["--stage"]]) {
      assert.ok(contrast(t["--ink"], ground) >= 7, `${theme.id} ink`);
      for (const token of ["--ink-2", "--accent", "--code-string"]) {
        assert.ok(contrast(t[token], ground) >= 4.5, `${theme.id} ${token} ${contrast(t[token], ground)}`);
      }
      assert.ok(contrast(t["--rule-strong"], ground) >= 3, `${theme.id} rule-strong`);
    }
    assert.ok(contrast(t["--accent-ink"], t["--accent"]) >= 4.5, `${theme.id} accent-ink`);
    for (const i of [1, 2, 3]) {
      assert.ok(contrast(t[`--on-block-${i}`], t[`--block-${i}`]) >= 4.5, `${theme.id} on-block-${i}`);
      assert.ok(contrast(t[`--on-block-${i}`], t[`--thread-${i}`]) >= 4.5, `${theme.id} thread-${i}`);
    }
  }
});

test("the leading block carries text in the ground colour, as on the cover", () => {
  for (const theme of THEMES) {
    const { tokens: t } = tokens(theme);
    assert.ok([t["--paper"], t["--sheet"]].includes(t["--on-block-1"]), `${theme.id} ${t["--on-block-1"]}`);
  }
});

test("app/theme.css matches the generator", () => {
  const css = readFileSync(new URL("../app/theme.css", import.meta.url), "utf8");
  assert.equal(css, themeCss(), "run pnpm themes");
});
