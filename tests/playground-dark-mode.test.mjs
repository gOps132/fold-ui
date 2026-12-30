// The cascade decides these, and jsdom ignores specificity, so ask a real browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

// The order the app loads them: globals.css pulls in the first two, then paper.css follows it.
const css = [
  "app/theme.css",
  "registry/fold-ui/lib/fold-ui/fold-foundation.css",
  "app/globals.css",
  "app/paper.css",
]
  .map((file) => readFileSync(file, "utf8").replace(/^@import .*$/gm, ""))
  .join("\n");

let browser;
let page;
before(async () => {
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
});
after(() => browser?.close());

/** The page ground and a registry surface for an `<html>` carrying `attributes`. */
async function colours(attributes) {
  await page.setContent(`<!doctype html><html ${attributes}><head><style>${css}</style></head><body></body></html>`);
  return page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return ["--paper", "--fold-surface"].map((name) => style.getPropertyValue(name).trim());
  });
}

const light = ["#eef0ef", "#fbfbf9"];
const dark = ["#121519", "#1b2026"];

for (const hook of ['class="dark"', 'data-color-mode="dark"']) {
  test(`palette 221 turns dark under ${hook}`, async () => {
    assert.deepEqual(await colours(`data-theme="221" ${hook}`), dark);
  });

  test(`the landing page stays light under ${hook}`, async () => {
    assert.deepEqual(await colours(`data-theme="221" data-landing="" ${hook}`), light);
    assert.deepEqual(await colours(`data-theme="117" data-landing="" ${hook}`), light);
  });
}

test("palette 221 stays light without a dark hook", async () => {
  assert.deepEqual(await colours('data-theme="221"'), light);
});
