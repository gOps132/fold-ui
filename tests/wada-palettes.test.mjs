import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  DEFAULT_WADA_PALETTE,
  WADA_ATTRIBUTION,
  WADA_COMBINATIONS,
  WADA_PALETTES,
  WADA_PALETTE_ATTR,
  WADA_PALETTE_IDS,
  getWadaPalette,
  wadaPaletteColours,
  wadaPaletteCssRules,
  wadaPaletteVars,
} from "../registry/fold-ui/lib/fold-ui/wada-palettes.ts";
import { THEMES, bookColours, contrast, tokens } from "../lib/themes.ts";

const HEX = /^#[0-9a-f]{6}$/i;
const RGB_TRIPLET = /^\d{1,3} \d{1,3} \d{1,3}$/;
const ALLOWED_VARS = new Set(["--fold-face", "--fold-back", "--fold-on-back", "--fold-crease"]);

function splitTopLevelCommas(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts;
}

const registry = JSON.parse(readFileSync(new URL("../registry.json", import.meta.url), "utf8"));
const item = registry.items.find((entry) => entry.name === "wada-palettes");

test("wada-palettes registry item ships data, CSS and attribution without site imports", () => {
  assert.ok(item, "registry.json must define wada-palettes");
  assert.equal(item.type, "registry:lib");

  const dataPath = "registry/fold-ui/lib/fold-ui/wada-palettes.ts";
  assert.ok(
    item.files.some((file) => file.path === dataPath && file.type === "registry:lib"),
    "wada-palettes must ship wada-palettes.ts",
  );

  const source = readFileSync(new URL(`../${dataPath}`, import.meta.url), "utf8");
  const imports = [...source.matchAll(/^(?:import|export)\b[^;\n]*\bfrom\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  assert.deepEqual(imports, [], "wada-palettes.ts must not import from app/, site lib/, or external packages");

  // Post-install docs link must point to a reachable URL, not an uninstalled local repo path.
  assert.ok(
    typeof item.docs === "string" && item.docs.includes("https://github.com/gOps132/fold-ui/blob/main/docs/wada-palettes.md"),
    "wada-palettes post-install docs must link the GitHub URL",
  );

  // Built manifest must exist and ship the exact same source and CSS.
  const builtUrl = new URL("../public/r/wada-palettes.json", import.meta.url);
  assert.ok(existsSync(builtUrl), "public/r/wada-palettes.json must be built");
  const built = JSON.parse(readFileSync(builtUrl, "utf8"));
  assert.equal(built.name, "wada-palettes");
  assert.equal(built.files.find((f) => f.path === dataPath)?.content, source);
  assert.deepEqual(built.css, item.css);
});

test("blocker 1: MIT license notice ships in WADA_ATTRIBUTION.licenseText (not comments only)", () => {
  const dataPath = "registry/fold-ui/lib/fold-ui/wada-palettes.ts";
  const source = readFileSync(new URL(`../${dataPath}`, import.meta.url), "utf8");
  const thirdPartyNotices = readFileSync(new URL("../THIRD_PARTY_NOTICES", import.meta.url), "utf8");
  const wadaNoticeStart = thirdPartyNotices.indexOf("dictionary-of-colour-combinations");
  assert.ok(wadaNoticeStart >= 0, "THIRD_PARTY_NOTICES must include dictionary-of-colour-combinations");
  const wadaSection = thirdPartyNotices.slice(wadaNoticeStart);
  const mitStart = wadaSection.indexOf("The MIT License (MIT)");
  assert.ok(mitStart >= 0, "THIRD_PARTY_NOTICES must include MIT license block for wada-palettes");
  const expectedLicenseText = wadaSection.slice(mitStart).trim();

  assert.equal(WADA_ATTRIBUTION.license, "MIT");
  assert.ok(WADA_ATTRIBUTION.copyright.includes("Matt DesLauriers"));
  assert.equal(
    WADA_ATTRIBUTION.licenseText,
    expectedLicenseText,
    "WADA_ATTRIBUTION.licenseText must match the MIT notice in THIRD_PARTY_NOTICES word for word",
  );

  // Stripping comments must still leave the full MIT permission notice and warranty disclaimer in code.
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const required of [
    "dictionary-of-colour-combinations",
    "Sanzo Wada",
    "A Dictionary of Color Combinations",
    "Dain M. Blodorn Kim",
    "Copyright (c) 2020 Matt DesLauriers",
    "Permission is hereby granted, free of charge",
    'THE SOFTWARE IS PROVIDED "AS IS"',
  ]) {
    assert.ok(
      withoutComments.includes(required),
      `wada-palettes.ts missing runtime (non-comment) attribution text: ${required}`,
    );
  }
});

test("no existing registry item depends on wada-palettes and installing it is opt-in", () => {
  for (const entry of registry.items) {
    const deps = entry.registryDependencies ?? [];
    assert.equal(
      deps.some((dep) => dep.includes("wada-palettes")),
      false,
      `${entry.name} must not depend on wada-palettes`,
    );
  }

  assert.equal(item.cssVars, undefined, "wada-palettes must not emit unscoped :root/.dark cssVars");
  assert.ok(item.css && Object.keys(item.css).length > 0, "wada-palettes must ship scoped css");

  for (const [selector, declarations] of Object.entries(item.css)) {
    assert.ok(
      selector.includes(`[${WADA_PALETTE_ATTR}=`),
      `CSS rule must be scoped to [${WADA_PALETTE_ATTR}=...]: ${selector}`,
    );
    for (const prop of Object.keys(declarations)) {
      assert.ok(ALLOWED_VARS.has(prop), `Unexpected CSS variable ${prop}; reuse existing --fold-* tokens only`);
    }
  }
});

test("every palette defines face, back, onBack and crease for light and dark", () => {
  assert.equal(WADA_PALETTES.length, 7);
  assert.equal(DEFAULT_WADA_PALETTE, "221");
  assert.deepEqual(
    WADA_PALETTE_IDS,
    WADA_PALETTES.map((palette) => palette.id),
  );

  for (const palette of WADA_PALETTES) {
    assert.equal(getWadaPalette(palette.id), palette);
    assert.ok(wadaPaletteColours(palette.id).length >= 5, `${palette.id} colours`);

    for (const mode of ["light", "dark"]) {
      const set = palette[mode];
      assert.match(set.face, HEX, `${palette.id}.${mode}.face`);
      assert.match(set.back, HEX, `${palette.id}.${mode}.back`);
      assert.match(set.onBack, HEX, `${palette.id}.${mode}.onBack`);
      assert.match(set.crease, RGB_TRIPLET, `${palette.id}.${mode}.crease`);
      assert.ok(
        contrast(set.onBack, set.back) >= 4.5,
        `${palette.id}.${mode} onBack contrast on back must be >= 4.5`,
      );
      assert.deepEqual(wadaPaletteVars(palette.id, mode), {
        "--fold-face": set.face,
        "--fold-back": set.back,
        "--fold-on-back": set.onBack,
        "--fold-crease": set.crease,
      });
    }
  }

  // Registry CSS matches the generated rules and supports .dark, [data-theme="dark"], [data-color-mode="dark"].
  assert.deepEqual(item.css, wadaPaletteCssRules());
  const selectors = Object.keys(item.css);
  const darkHost = ':is(.dark, [data-theme="dark"], [data-color-mode="dark"])';
  for (const selector of selectors) {
    assert.equal(selector.includes("@scope"), false, `Must not use @scope: ${selector}`);
  }
  for (const palette of WADA_PALETTES) {
    const attr = `[${WADA_PALETTE_ATTR}="${palette.id}"]`;
    const matching = selectors.filter((selector) => selector.includes(attr));
    assert.equal(matching.length, 2, `${palette.id} should have one light rule and one dark rule`);
    const [lightSelector, darkSelector] = matching;
    assert.deepEqual(item.css[lightSelector], wadaPaletteVars(palette.id, "light"));
    assert.deepEqual(item.css[darkSelector], wadaPaletteVars(palette.id, "dark"));

    const darkBranches = splitTopLevelCommas(darkSelector);
    assert.ok(darkBranches.includes(`${darkHost}${attr}`), `${palette.id} dark selector missing ${darkHost}${attr}`);
    assert.ok(darkBranches.includes(`${darkHost} ${attr}`), `${palette.id} dark selector missing ${darkHost} ${attr}`);
  }
});

test("blocker 2: dark root selector outranks :root[data-fold-palette] light overrides", () => {
  const darkHost = ':is(.dark, [data-theme="dark"], [data-color-mode="dark"])';
  const rules = wadaPaletteCssRules();
  const selectors = Object.keys(rules);
  for (const palette of WADA_PALETTES) {
    const attr = `[${WADA_PALETTE_ATTR}="${palette.id}"]`;
    const [, darkSelector] = selectors.filter((selector) => selector.includes(attr));
    const darkBranches = splitTopLevelCommas(darkSelector);
    assert.ok(
      darkBranches.includes(`:root${darkHost}${attr}`),
      `${palette.id} dark selector must include :root${darkHost}${attr} to outrank :root${attr}`,
    );
  }
});

test("blocker 3: descendant dark selector excludes elements setting their own palette (without @scope)", () => {
  const darkHost = ':is(.dark, [data-theme="dark"], [data-color-mode="dark"])';
  const rules = wadaPaletteCssRules();
  const selectors = Object.keys(rules);
  for (const selector of selectors) {
    assert.equal(selector.includes("@scope"), false, `Must not use @scope: ${selector}`);
  }
  for (const palette of WADA_PALETTES) {
    const attr = `[${WADA_PALETTE_ATTR}="${palette.id}"]`;
    const [, darkSelector] = selectors.filter((selector) => selector.includes(attr));
    const darkBranches = splitTopLevelCommas(darkSelector);
    assert.ok(
      darkBranches.includes(`${attr} ${darkHost}:not([${WADA_PALETTE_ATTR}])`),
      `${palette.id} dark selector must exclude elements with their own ${WADA_PALETTE_ATTR}`,
    );
    assert.equal(
      darkBranches.includes(`${attr} ${darkHost}`),
      false,
      `${palette.id} dark selector must not match dark descendants that declare their own palette`,
    );
  }
});

test("site themes and registry palettes resolve to the same source with no duplicate data", () => {
  assert.equal(
    existsSync(new URL("../lib/wada/combinations.json", import.meta.url)),
    false,
    "lib/wada/combinations.json must be removed so there is only one source of palette data",
  );

  const themesSource = readFileSync(new URL("../lib/themes.ts", import.meta.url), "utf8");
  assert.ok(
    themesSource.includes("../registry/fold-ui/lib/fold-ui/wada-palettes"),
    "lib/themes.ts must import from registry/fold-ui/lib/fold-ui/wada-palettes.ts",
  );

  assert.equal(THEMES.length, WADA_PALETTES.length);
  for (const palette of WADA_PALETTES) {
    const theme = THEMES.find((entry) => entry.id === palette.id);
    assert.ok(theme, `Site THEMES missing ${palette.id}`);
    assert.equal(theme.companion, palette.companion);
    assert.equal(theme.name, palette.name);
    assert.deepEqual(bookColours(theme.id), wadaPaletteColours(palette.id));

    const { tokens: siteTokens } = tokens(theme);
    assert.equal(palette.light.face, siteTokens["--fold-face"], `${palette.id} light face`);
    assert.equal(palette.light.back, siteTokens["--fold-back"], `${palette.id} light back`);
    assert.equal(palette.light.crease, siteTokens["--fold-crease"], `${palette.id} light crease`);

    // Every book colour referenced by the site exists in WADA_COMBINATIONS.
    assert.ok(WADA_COMBINATIONS[palette.id].length > 0);
    assert.ok(WADA_COMBINATIONS[palette.companion].length > 0);
  }
});
