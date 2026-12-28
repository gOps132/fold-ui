import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import colors from "dictionary-of-colour-combinations/colors.json" with { type: "json" };
import { THEMES, contrast, themeCss, tokens, bookColours } from "../lib/themes.ts";

const plate = (id) => colors.filter((colour) => colour.combinations.includes(Number(id)));

test("the switch lists every dye from the paired Wada plates", () => {
  for (const theme of THEMES) {
    const palette = bookColours(theme.id);
    const sourceColours = [...plate(theme.id), ...plate(theme.companion)];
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

test("the seven themes resolve to the colours they have today", () => {
  const expected = {
    "221": [
      ["Black", "#111314"],
      ["Carmine Red", "#a62c37"],
      ["Neutral Gray", "#b6bfc1"],
      ["Ivory Buff", "#ebd3a2"],
      ["Light Glaucous Blue", "#a5c8d1"],
      ["Green Blue", "#099197"],
    ],
    "117": [
      ["Carmine", "#cc1236"],
      ["Black", "#111314"],
      ["Calamine BLue", "#78cdd0"],
      ["Seashell Pink", "#fdd4bd"],
      ["Hermosa Pink", "#f9c1ce"],
    ],
    "177": [
      ["Pale Burnt Lake", "#802626"],
      ["Buffy Citrine", "#96874d"],
      ["Grayish Lavender - A", "#b5b1d8"],
      ["Pale Lemon Yellow", "#ffefae"],
      ["Corinthian Pink", "#f8b6ba"],
      ["Warm Gray", "#a1a39a"],
    ],
    "219": [
      ["Dusky Green", "#004f46"],
      ["Jasper Red", "#eb5324"],
      ["Chromium Green", "#719470"],
      ["Glaucous Green", "#b4cdc2"],
      ["Seashell Pink", "#fdd4bd"],
      ["Citron Yellow", "#b2b73e"],
    ],
    "212": [
      ["Pompeian Red", "#ab2439"],
      ["Orange Citrine", "#986f2d"],
      ["Salvia Blue", "#97acc8"],
      ["Pale King's Blue", "#a7d4e4"],
      ["Sulpher Yellow", "#f5ecc2"],
    ],
    "211": [
      ["Deep Indigo", "#051230"],
      ["Apricot Orange", "#f68c50"],
      ["Green Blue", "#099197"],
      ["Nile Blue", "#bce4e5"],
      ["Olive Buff", "#c1c494"],
      ["Olive Yellow", "#a6a159"],
    ],
    "307": [
      ["Cotinga Purple", "#501345"],
      ["Aconite Violet", "#a36aa5"],
      ["Grayish Lavender - A", "#b5b1d8"],
      ["Turquoise Green", "#b5decc"],
      ["Light Pinkish Cinnamon", "#fcc79b"],
      ["Lemon Yellow", "#f8ed43"],
    ],
  };

  assert.deepEqual(THEMES.map((theme) => theme.id), ["221", "117", "177", "219", "212", "211", "307"]);
  assert.deepEqual(Object.keys(expected).sort(), [...THEMES.map((theme) => theme.id)].sort());
  for (const theme of THEMES) {
    assert.deepEqual(
      bookColours(theme.id).map(({ name, hex }) => [name, hex]),
      expected[theme.id],
      theme.name,
    );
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
