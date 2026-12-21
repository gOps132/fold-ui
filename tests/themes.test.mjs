import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEMES, contrast, themeCss, tokens, bookColours } from "../lib/themes.ts";

const source = JSON.parse(readFileSync(new URL("../lib/wada/combinations.json", import.meta.url)));

test("the switch lists every dye from the paired Wada plates", () => {
  for (const theme of THEMES) {
    const palette = bookColours(theme.id);
    const sourceColours = [...source.combinations[theme.id], ...source.combinations[theme.companion]];
    const dyes = new Set(palette.map((c) => c.hex));
    assert.ok(dyes.size >= 5, theme.name);
    const { tokens: t } = tokens(theme);
    for (const role of ["paper", "nav-dye", "stitch", "block-1", "block-2", "block-3", "fold-face", "fold-back"]) {
      const value = t[`--${role}`];
      assert.ok(dyes.has(value), `${theme.name}: ${role} missing from switch`);
      assert.ok(sourceColours.some((c) => c.hex === value), `${theme.name}: ${role} missing from plates`);
    }
  }
});

test("each palette changes paper, navigation and ink", () => {
  for (const role of ["--paper", "--nav", "--ink"]) {
    assert.equal(new Set(THEMES.map((theme) => tokens(theme).tokens[role])).size, THEMES.length, role);
  }
});

test("every text token passes WCAG AA on every ground it sits on", () => {
  for (const theme of THEMES) {
    const { tokens: t } = tokens(theme);
    for (const ground of [t["--paper"], t["--sheet"], t["--stage"], t["--nav"]]) {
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

for (const scheme of ["light", "dark"]) {
  test(`${scheme}: every text token passes AA on every ground, all 7 palettes`, () => {
    assert.equal(THEMES.length, 7);
    for (const theme of THEMES) {
      const { tokens: t } = tokens(theme, scheme);
      for (const ground of [t["--paper"], t["--sheet"], t["--stage"], t["--nav"]]) {
        assert.ok(contrast(t["--ink"], ground) >= 7, `${scheme} ${theme.id} ink ${contrast(t["--ink"], ground)}`);
        for (const token of ["--ink-2", "--accent", "--code-string"]) {
          assert.ok(contrast(t[token], ground) >= 4.5, `${scheme} ${theme.id} ${token} ${contrast(t[token], ground)}`);
        }
        assert.ok(contrast(t["--rule-strong"], ground) >= 3, `${scheme} ${theme.id} rule-strong`);
      }
      assert.ok(contrast(t["--accent-ink"], t["--accent"]) >= 4.5, `${scheme} ${theme.id} accent-ink`);
      for (const i of [1, 2, 3]) {
        assert.ok(contrast(t[`--on-block-${i}`], t[`--block-${i}`]) >= 4.5, `${scheme} ${theme.id} on-block-${i}`);
        assert.ok(contrast(t[`--on-block-${i}`], t[`--thread-${i}`]) >= 4.5, `${scheme} ${theme.id} thread-${i}`);
      }
    }
  });
}

test("each palette has its own dark ground and nav, darker than ink", () => {
  const dark = THEMES.map((theme) => tokens(theme, "dark").tokens);
  assert.equal(new Set(dark.map((t) => t["--paper"])).size, THEMES.length);
  assert.equal(new Set(dark.map((t) => t["--nav"])).size, THEMES.length);
  THEMES.forEach((theme, i) => {
    const light = tokens(theme).tokens;
    assert.notEqual(dark[i]["--paper"], light["--paper"]);
    assert.ok(contrast(dark[i]["--paper"], "#000000") < contrast(light["--paper"], "#000000"));
  });
});

test("the stylesheet declares color-scheme and a prefers-color-scheme: dark block for every palette", () => {
  const css = readFileSync(new URL("../app/theme.css", import.meta.url), "utf8");
  const [day, night] = css.split("@media (prefers-color-scheme: dark)");
  assert.ok(night, "no dark media block");
  for (const theme of THEMES) {
    assert.ok(night.includes(`:root[data-theme="${theme.id}"]`), `${theme.id} missing in dark`);
    assert.ok(day.includes(`:root[data-theme="${theme.id}"]`), `${theme.id} missing in light`);
  }
  assert.equal((day.match(/color-scheme: light;/g) ?? []).length, THEMES.length);
  assert.equal((night.match(/color-scheme: dark;/g) ?? []).length, THEMES.length);
});

test("accent is its own dye: never the same as a colour block", () => {
  for (const theme of THEMES) {
    assert.ok(!theme.blocks.includes(theme.accent), `${theme.name}: accent ${theme.accent} is also a block`);
    const { tokens: t } = tokens(theme);
    for (const i of [1, 2, 3]) assert.notEqual(t["--accent"], t[`--block-${i}`], `${theme.name} block-${i}`);
  }
});
