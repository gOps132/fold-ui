import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEMES, MIXED, contrast, themeCss, tokens, bookColours } from "../lib/themes.ts";

const source = JSON.parse(readFileSync(new URL("../lib/wada/combinations.json", import.meta.url)));

test("every theme is one book combination, by name", () => {
  for (const theme of THEMES) {
    const names = bookColours(theme.id).map((c) => c.name);
    assert.ok(names.length >= 2 && names.length <= 4, theme.id);
    for (const role of ["paper", "ink", "accent", "secondary", "face", "back"]) {
      if ((role === "face" || role === "back") && theme[role] === "ink") continue;
      assert.ok(names.includes(theme[role]), `${theme.id} ${role} ${theme[role]}`);
    }
  }
});

test("the faces and the stage are exact book colours", () => {
  for (const theme of THEMES) {
    const hex = (name) => source.combinations[theme.id].find((c) => c.name === name).hex;
    const { tokens: t } = tokens(theme);
    assert.equal(t["--stage"], hex(theme.paper));
    for (const side of ["face", "back"]) {
      assert.equal(t[`--fold-${side}`], theme[side] === "ink" ? t["--ink"] : hex(theme[side]));
    }
  }
});

test("every text token passes WCAG AA on every ground", () => {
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
  }
});

test("mixed sections use shipped themes", () => {
  const ids = THEMES.map((t) => t.id);
  for (const id of [MIXED.page, ...Object.values(MIXED.sections)]) assert.ok(ids.includes(id), id);
});

test("app/theme.css matches the generator", () => {
  const css = readFileSync(new URL("../app/theme.css", import.meta.url), "utf8");
  assert.equal(css, themeCss(), "run pnpm themes");
});
