// Browser E2E checks for Origami SVG shapes on the /playground canvas:
// - Pastes each of the 6 golden fixtures into a shape piece
// - Captures start (0), mid (0.5), and end (1) screenshots when SHOTS is set
// - Rasterizes the original SVG in Chromium and asserts canvas silhouette IoU >= 0.95
// - Verifies "Keep the drawing's colours", fidelity controls, honest unsupported-feature
//   warnings, and 5,000-node simplification reporting
// - Checks zero console errors, zero horizontal overflow, and axe-core clean at 375 & 1280px.
//
//   BASE_URL=http://localhost:3180 SHOTS=docs/origami-svg node scripts/e2e-svg.mjs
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

async function openPlayground(width, { reduced = false, height = 900 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/playground`, { waitUntil: "networkidle" });
  // Starter sheet places the Shape piece second.
  await page.locator(".c-grab").nth(1).click();
  const settingsBtn = page.getByRole("button", { name: "Settings", exact: true });
  if ((await settingsBtn.getAttribute("aria-expanded")) !== "true") await settingsBtn.click();
  await settled(page, 300);
  return { page, errors, context };
}

// ---- 1. Layout, overflow, console, and axe with a Shape selected at 375 & 1280px -----
for (const width of [375, 1280]) {
  const { page, errors, context } = await openPlayground(width, { reduced: true });
  await page.getByLabel("SVG markup or an emoji").fill(SVG_FIXTURES.apple);
  await settled(page, 400);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  check(overflow <= 0, `/playground SVG ${width}px: no horizontal overflow (${overflow})`);
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(() =>
    axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag22aa", "best-practice"],
    }),
  );
  for (const v of axe.violations) {
    console.log(
      "  axe",
      v.id,
      v.nodes.map((n) => n.target.join(" ")).join(" | "),
    );
  }
  check(axe.violations.length === 0, `/playground SVG ${width}px: axe clean`);
  check(errors.length === 0, `/playground SVG ${width}px: no console errors ${errors.join(" / ")}`);
  await context.close();
}

// ---- 2. All 6 fixtures: start/mid/end screenshots + silhouette IoU ---------
{
  const { page, errors, context } = await openPlayground(1280);
  const settings = page.getByRole("complementary", { name: "Settings" });
  const textarea = settings.getByLabel("SVG markup or an emoji");
  const slider = settings.getByLabel("Progress");
  const preview = page.locator(".c-fold[data-selected]");
  // Size the piece up from the 240x240 starter box so rasterized silhouette IoU has full pixel resolution.
  await openGroup(page, "Paper");
  await settings.getByRole("slider", { name: "Width", exact: true }).fill("480");
  await settings.getByRole("slider", { name: "Height", exact: true }).fill("480");
  await settled(page, 200);

  const seekTo = async (val) => {
    await slider.fill(String(val));
    await settled(page, 200);
  };

  const measureIoU = async (svgMarkup) =>
    page.evaluate(async (markup) => {
      const canvas = document.querySelector(".c-fold[data-selected] canvas");
      const cw = canvas.width,
        ch = canvas.height;
      const ctx = canvas.getContext("2d");
      const data = ctx.getImageData(0, 0, cw, ch).data;

      const blob = new Blob([markup], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      const refCanvas = document.createElement("canvas");
      refCanvas.width = 256;
      refCanvas.height = 256;
      const rctx = refCanvas.getContext("2d");
      rctx.drawImage(img, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      const refData = rctx.getImageData(0, 0, 256, 256).data;

      const toGrid = (rgba, w, h) => {
        let x0 = w,
          y0 = h,
          x1 = -1,
          y1 = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (rgba[(y * w + x) * 4 + 3] > 64) {
              if (x < x0) x0 = x;
              if (y < y0) y0 = y;
              if (x > x1) x1 = x;
              if (y > y1) y1 = y;
            }
          }
        }
        const N = 128;
        const grid = new Uint8Array(N * N);
        if (x1 < x0 || y1 < y0) return grid;
        const bw = x1 - x0 + 1,
          bh = y1 - y0 + 1;
        const span = Math.max(bw, bh);
        const ox = (span - bw) / 2,
          oy = (span - bh) / 2;
        for (let gy = 0; gy < N; gy++) {
          for (let gx = 0; gx < N; gx++) {
            const sx = Math.round(x0 + ((gx + 0.5) / N) * span - ox);
            const sy = Math.round(y0 + ((gy + 0.5) / N) * span - oy);
            if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) {
              grid[gy * N + gx] = rgba[(sy * w + sx) * 4 + 3] > 64 ? 1 : 0;
            }
          }
        }
        return grid;
      };

      const gCanvas = toGrid(data, cw, ch);
      const gRef = toGrid(refData, 256, 256);
      let inter = 0,
        uni = 0;
      for (let i = 0; i < gCanvas.length; i++) {
        if (gCanvas[i] && gRef[i]) inter++;
        if (gCanvas[i] || gRef[i]) uni++;
      }
      return inter / (uni || 1);
    }, svgMarkup);

  // 1. Default Fold mode: one uncut sheet reaches the silhouette, including separate pieces and
  //    holes, so there is nothing to warn about.
  for (const name of ["circle", "heart", "apple", "letter-a"]) {
    await textarea.fill(SVG_FIXTURES[name]);
    await settled(page, 250);
    await seekTo(1);
    const iou = await measureIoU(SVG_FIXTURES[name]);
    check(iou >= 0.95, `fold mode ${name}: uncut silhouette IoU ${iou.toFixed(4)} >= 0.95`);
    const warnings = await page.locator("[data-slot=svg-warnings]").allInnerTexts();
    check(warnings.length === 0, `fold mode ${name}: no warnings ${warnings.join(" / ")}`);
  }

  // 2. Explicit opt-in Cut mode: exact IoU >= 0.95 across all 6 fixtures including multi-island & holes.
  await settings.getByRole("button", { name: "Cut paper", exact: true }).click();
  await settled(page, 200);

  for (const [name, svg] of Object.entries(SVG_FIXTURES)) {
    await textarea.fill(svg);
    await settled(page, 300);

    await seekTo(0);
    if (SHOTS) await preview.screenshot({ path: `${SHOTS}/after-${name}-start.png` });

    await seekTo(0.5);
    if (SHOTS) await preview.screenshot({ path: `${SHOTS}/after-${name}-mid.png` });

    await seekTo(1);
    if (SHOTS) await preview.screenshot({ path: `${SHOTS}/after-${name}-end.png` });

    const iou = await measureIoU(svg);
    check(iou >= 0.95, `cut mode fixture ${name}: rendered silhouette IoU ${iou.toFixed(4)} >= 0.95`);
  }

  // Test "Keep the drawing's colours" toggle on apple fixture (Cut mode preserves separate green leaf + red body).
  await textarea.fill(SVG_FIXTURES.apple);
  await openGroup(page, "Detail");
  await settings.getByLabel("Keep the drawing's colours").check();
  await settled(page, 300);
  await seekTo(1);
  if (SHOTS) await preview.screenshot({ path: `${SHOTS}/after-apple-colors.png` });
  const hasGreenAndRed = await page.evaluate(() => {
    const canvas = document.querySelector(".c-fold[data-selected] canvas");
    const d = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let red = 0,
      green = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      if (d[i] > d[i + 1] + 40 && d[i] > d[i + 2] + 40) red++;
      if (d[i + 1] > d[i] + 15 && d[i + 1] > d[i + 2] + 10) green++;
    }
    return red > 500 && green > 100;
  });
  check(hasGreenAndRed, "Keep SVG colours renders both red apple body and green leaf");

  // Switch back to default Fold mode for remaining warning checks.
  await settings.getByRole("button", { name: "Uncut paper", exact: true }).click();
  await settled(page, 200);

  // Test honest warnings for unsupported features.
  await textarea.fill(
    `<svg viewBox="0 0 100 100"><defs><linearGradient id="g"><stop stop-color="#f00"/><stop stop-color="#00f"/></linearGradient><filter id="f"/></defs><rect x="10" y="10" width="80" height="80" fill="url(#g)" filter="url(#f)"/><text x="10" y="50">Hi</text><image href="x.png" width="10" height="10"/></svg>`,
  );
  await settled(page, 300);
  const warningsText = await page.locator("[data-slot=svg-warnings]").innerText();
  check(/gradient/i.test(warningsText), "playground reports flattened gradient in plain text");
  check(/filter/i.test(warningsText), "playground reports unsupported filter in plain text");
  check(/text/i.test(warningsText), "playground reports unsupported <text> in plain text");
  check(/image/i.test(warningsText), "playground reports unsupported <image> in plain text");

  // Test 5,000-node path simplification notice in UI.
  const pts = [];
  for (let i = 0; i < 5000; i++) {
    const a = (i / 5000) * Math.PI * 2;
    const r = 42 + 4 * Math.sin(a * 12);
    pts.push(`${i === 0 ? "M" : "L"}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  await textarea.fill(`<svg viewBox="0 0 100 100"><path d="${pts.join(" ")} Z"/></svg>`);
  // Solving this outline takes over a second, so wait for its notice, not a fixed time.
  const simplifiedShown = await page
    .locator("[data-slot=svg-warnings]", { hasText: /simplified/i })
    .waitFor({ timeout: 15_000 })
    .then(() => true, () => false);
  check(simplifiedShown, "playground reports simplification for 5,000-node path");

  check(errors.length === 0, `/playground SVG interactions: no console errors ${errors.join(" / ")}`);
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall SVG playground checks passed");
