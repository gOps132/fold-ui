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

test("text stays readable where the page's two crease shadows cross", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const [, rgb] = css.match(/--shade: ([\d ]+);/);
  const [, alpha] = css.match(/--dip: rgb\(var\(--shade\) \/ ([\d.]+)\)/);
  const shade = rgb.split(" ").map(Number);
  const dim = (hex) =>
    `#${shade
      .map((c, i) => {
        const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
        return Math.round(c + (v - c) * (1 - alpha) ** 2).toString(16).padStart(2, "0");
      })
      .join("")}`;
  for (const theme of THEMES) {
    const { tokens: t } = tokens(theme);
    for (const ground of ["--sheet", "--stage"]) {
      const ratio = contrast(t["--ink-2"], dim(t[ground]));
      assert.ok(ratio >= 4.5, `${theme.id} ${ground} ${ratio}`);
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
