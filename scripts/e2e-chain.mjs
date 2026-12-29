// Browser E2E checks & before/after screenshot capture for Standard Start Shapes,
// Fold/Cut morph modes, and Origami Chains on the /playground canvas.
//
//   BASE_URL=http://localhost:3180 SHOTS=docs/origami-chain node scripts/e2e-chain.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { SVG_FIXTURES } from "../tests/fixtures/svg-fixtures.mjs";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE_URL ?? "http://localhost:3180";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};

const browser = await chromium.launch();

/** Waits `ms`, then until no shape is still being worked out in the background. */
async function settled(page, ms) {
  await page.waitForTimeout(ms);
  await page.getByText("Working out the folds…").first().waitFor({ state: "hidden", timeout: 20000 });
}

async function openGroup(page, name) {
  const trigger = page.getByRole("complementary", { name: "Settings" }).getByRole("button", { name, exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
}

async function openPiece(width, index, { reduced = false, height = 900 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/playground`, { waitUntil: "networkidle" });
  // Starter sheet: 0 = Text, 1 = Shape, 2 = Sequence.
  await page.locator(".c-grab").nth(index).click();
  const settingsBtn = page.getByRole("button", { name: "Settings", exact: true });
  if ((await settingsBtn.getAttribute("aria-expanded")) !== "true") await settingsBtn.click();
  await settled(page, 350);
  return { page, errors, context };
}

const seekSlider = async (page, val) => {
  const slider = page.getByRole("complementary", { name: "Settings" }).getByLabel("Progress");
  await slider.fill(String(val));
  await settled(page, 220);
};

// ---- 1. Layout, overflow, console, and axe with a Sequence selected at 375 & 1280px ----
for (const width of [375, 1280]) {
  const { page, errors, context } = await openPiece(width, 2, { reduced: true });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  check(overflow <= 0, `/playground Chain ${width}px: no horizontal overflow (${overflow})`);
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(() =>
    axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag22aa", "best-practice"],
    }),
  );
  for (const v of axe.violations) {
    console.log("  axe", v.id, v.nodes.map((n) => n.target.join(" ")).join(" | "));
  }
  check(axe.violations.length === 0, `/playground Chain ${width}px: axe clean`);
  check(errors.length === 0, `/playground Chain ${width}px: no console errors ${errors.join(" / ")}`);
  await context.close();
}

// ---- 2. Identical start states across Apple, Letter A, Square (Square & Strip starts) ----
{
  const { page, errors, context } = await openPiece(1280, 1);
  const settings = page.getByRole("complementary", { name: "Settings" });
  const textarea = settings.getByLabel("SVG markup or an emoji");
  const preview = page.locator(".c-fold[data-selected]");

  const sampleCanvasHash = async () =>
    page.evaluate(() => {
      const c = document.querySelector(".c-fold[data-selected] canvas");
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let on = 0,
        x0 = c.width,
        y0 = c.height,
        x1 = -1,
        y1 = -1;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 64) {
            on++;
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x > x1) x1 = x;
            if (y > y1) y1 = y;
          }
        }
      }
      return { on, x0, y0, x1, y1 };
    });

  for (const [startLabel, tag] of [
    ["Square sheet", "square"],
    ["Letter strip", "strip"],
  ]) {
    await openGroup(page, "Start");
    await settings.getByRole("button", { name: startLabel, exact: true }).click();
    await settled(page, 250);

    const boxes = [];
    for (const [name, svg] of [
      ["apple", SVG_FIXTURES.apple],
      ["letter", SVG_FIXTURES["letter-a"]],
      ["square", '<svg viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="80"/></svg>'],
    ]) {
      await textarea.fill(svg);
      await settled(page, 300);
      await seekSlider(page, 0);
      boxes.push({ name, ...(await sampleCanvasHash()) });
      if (SHOTS) {
        await preview.screenshot({ path: `${SHOTS}/after-${name}-start-${tag}.png` });
      }
    }
    const ref = boxes[0];
    for (const b of boxes.slice(1)) {
      const close =
        Math.abs(b.x0 - ref.x0) <= 3 &&
        Math.abs(b.x1 - ref.x1) <= 3 &&
        Math.abs(b.y0 - ref.y0) <= 3 &&
        Math.abs(b.y1 - ref.y1) <= 3;
      check(
        close,
        `${startLabel}: ${b.name} start box [${b.x0},${b.y0},${b.x1},${b.y1}] matches ${ref.name} [${ref.x0},${ref.y0},${ref.x1},${ref.y1}]`,
      );
    }
  }
  check(errors.length === 0, `/playground SVG start-shape checks: no console errors`);
  await context.close();
}

// ---- 3. Full Chain A -> B -> C -> D -> E (Square -> Apple -> Letter A -> Heart -> Strip) ----
{
  const { page, errors, context } = await openPiece(1280, 2);
  const settings = page.getByRole("complementary", { name: "Settings" });
  const preview = page.locator(".c-fold[data-selected]");

  await openGroup(page, "Detail");
  await settings.getByLabel("Keep the drawing's colours").check();
  await settled(page, 250);

  // Capture chain stops & mid-folds in Fold mode.
  const stops = [
    [0, "chain-0-square"],
    [0.5, "chain-05-square-to-apple"],
    [1, "chain-1-apple"],
    [1.3, "chain-13-apple-unfolding"],
    [1.7, "chain-17-folding-letter-a"],
    [2, "chain-2-letter-a"],
    [3, "chain-3-heart"],
    [4, "chain-4-strip"],
  ];
  for (const [val, name] of stops) {
    await seekSlider(page, val);
    if (SHOTS) await preview.screenshot({ path: `${SHOTS}/${name}.png` });
  }
  if (SHOTS) {
    await seekSlider(page, 1);
    await page.screenshot({ path: `${SHOTS}/chain-page-1280.png`, fullPage: false });
  }

  // Toggle Cut mode and capture a direct edge-cut mid-frame (Apple -> Letter A at 1.5).
  await settings.getByRole("button", { name: "Cut paper", exact: true }).click();
  await settled(page, 300);
  await seekSlider(page, 1.5);
  if (SHOTS) await preview.screenshot({ path: `${SHOTS}/chain-cut-15-apple-to-a.png` });

  // Switch back to Fold mode, add a custom letter target ("F") to the chain, and verify maxProgress = 5!
  await settings.getByRole("button", { name: "Uncut paper", exact: true }).click();
  await settled(page, 250);
  const initialCount = await settings.locator("[data-slot=chain-list] li").count();
  await settings.getByRole("textbox", { name: "New stop: words or emoji" }).fill("F");
  await settings.getByRole("button", { name: "Add", exact: true }).click();
  await settled(page, 250);
  const nextCount = await settings.locator("[data-slot=chain-list] li").count();
  check(nextCount === initialCount + 1, `adding letter target increments chain length (${initialCount} -> ${nextCount})`);

  const sliderMax = await settings
    .getByLabel("Progress")
    .evaluate((el) => Number(el.max));
  check(sliderMax === nextCount - 1, `chain scrub max updates to n - 1 (${sliderMax})`);

  // Play button runs without errors.
  await seekSlider(page, 0);
  await settings.getByRole("button", { name: "Play", exact: true }).click();
  await settled(page, 500);
  const movedVal = await settings
    .getByLabel("Progress")
    .evaluate((el) => Number(el.value));
  check(movedVal > 0.05, `Play animates chain forward (progress=${movedVal.toFixed(3)})`);

  check(errors.length === 0, `/playground Chain interactions: no console errors ${errors.join(" / ")}`);
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall chain & standard-start playground checks passed");
