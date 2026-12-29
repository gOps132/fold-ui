// jsdom does not lay out, so these hold the CSS rules that the phone bugs came from.
// The browser side of the same checks lives in the verify-fold-ui landing journey.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const paper = readFileSync("app/paper.css", "utf8");
const landing = readFileSync("app/_landing/landing.css", "utf8");

test("the header mark is never parked above the wordmark", () => {
  assert.doesNotMatch(paper, /\.d-brand i\s*\{[^}]*bottom:\s*100%/);
});

test("phones reserve room beside the wordmark for the docked mark", () => {
  assert.match(paper, /\.d-brand:has\(i\[data-dock\]\)\s*\{\s*margin-inline-end/);
});

test("the hero has a pleated still that needs no script", () => {
  assert.match(landing, /\.d-pleats:not\(\[data-painted\]\)\s*\{[^}]*repeating-linear-gradient/);
});

test("phone component cards are short enough to show their content as they come into view", () => {
  assert.match(landing, /@media \(max-width: 51\.99rem\)\s*\{\s*\.d-face\s*\{\s*min-height:\s*2[0-4]rem/);
});

/** The arguments of the first repeating-linear-gradient in a rule, split at its own commas. */
function stripes(css) {
  const from = css.indexOf("repeating-linear-gradient(") + "repeating-linear-gradient(".length;
  const parts = [""];
  for (let i = from, depth = 0; i < css.length; i++) {
    if (css[i] === "(") depth++;
    if (css[i] === ")" && depth-- === 0) break;
    if (css[i] === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += css[i];
  }
  return parts.map((part) => part.trim());
}

test("the pleated still is flat panels with hard edges, never a smooth gradient", () => {
  const rule = landing.match(/\.d-pleats:not\(\[data-painted\]\)\s*\{([^}]*)\}/)[1];
  const panels = stripes(rule).slice(1).map((stop) => stop.match(/^(.*?)\s+([\d.]+(?:rem)?)\s+([\d.]+(?:rem)?)$/));
  assert.ok(panels.length >= 2);
  panels.forEach((panel, i) => {
    assert.ok(panel, "each panel is one colour from where it starts to where it ends");
    if (i) assert.equal(parseFloat(panel[2]), parseFloat(panels[i - 1][3]), "with no run between panels");
  });
});

test("the header mark takes the theme's colours", () => {
  const rule = paper.match(/\.d-crease-mark\s*\{([^}]*)\}/)[1];
  assert.match(rule, /var\(--fold-face\)/);
  assert.doesNotMatch(rule, /#[0-9a-f]{3,8}/i);
});
