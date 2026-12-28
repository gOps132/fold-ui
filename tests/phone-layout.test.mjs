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
