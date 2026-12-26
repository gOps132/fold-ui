// Real-browser verification of exported Starts choices ("press", "load", "scroll")
// with normal motion and prefers-reduced-motion: reduce.
//
//   BASE_URL=http://localhost:3456 node scripts/e2e-starts.mjs
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3456").replace(/\/$/, "");
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};

const browser = await chromium.launch();

async function open(path, { reduced = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  return { page, errors, context };
}

/** Fraction of pixels that differ between two canvas snapshots (0 = identical). */
async function diffRatio(page, selA, selB) {
  return page.evaluate(([a, b]) => {
    const ca = document.querySelector(`${a} canvas`);
    const cb = document.querySelector(`${b} canvas`);
    const da = ca.getContext("2d").getImageData(0, 0, ca.width, ca.height).data;
    const db = cb.getContext("2d").getImageData(0, 0, cb.width, cb.height).data;
    const len = Math.min(da.length, db.length);
    let diff = 0;
    for (let i = 0; i < len; i += 4) {
      if (
        Math.abs(da[i] - db[i]) > 18 ||
        Math.abs(da[i + 1] - db[i + 1]) > 18 ||
        Math.abs(da[i + 2] - db[i + 2]) > 18 ||
        Math.abs(da[i + 3] - db[i + 3]) > 18
      ) diff++;
    }
    return diff / (len / 4);
  }, [selA, selB]);
}

async function snapshot(page, sel) {
  return page.locator(`${sel} canvas`).evaluate((c) => c.toDataURL());
}

// 1. Press: stays flat on load, folds only when pressed.
{
  const { page, errors, context } = await open("/fixtures/starts?mode=press");
  await page.waitForTimeout(1800);
  const svgFlat = await diffRatio(page, '[data-test="svg-press"]', '[data-test="ref-flat"]');
  check(svgFlat < 0.02, `press: SVG stays flat before press (diff=${svgFlat.toFixed(4)})`);

  const svgBefore = await snapshot(page, '[data-test="svg-press"]');
  const chainBefore = await snapshot(page, '[data-test="chain-press"]');
  await page.waitForTimeout(600);
  check((await snapshot(page, '[data-test="svg-press"]')) === svgBefore, "press: SVG does not animate on its own");
  check((await snapshot(page, '[data-test="chain-press"]')) === chainBefore, "press: chain does not animate on its own");

  // Press SVG via keyboard Enter (role="button") and Chain via Play button.
  await page.locator('[data-test="svg-press"] canvas').focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-test="chain-press"] button').click();
  await page.waitForTimeout(1800);

  const svgAfter = await diffRatio(page, '[data-test="svg-press"]', '[data-test="ref-flat"]');
  const chainAfter = await snapshot(page, '[data-test="chain-press"]');
  check(svgAfter > 0.08, `press: SVG folds after press (diff=${svgAfter.toFixed(4)})`);
  check(chainAfter !== chainBefore, "press: chain folds after press");
  check(errors.length === 0, `press: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 2. Load: folds automatically once on view (normal and reduced motion).
for (const reduced of [false, true]) {
  const { page, errors, context } = await open("/fixtures/starts?mode=load", { reduced });
  await page.waitForTimeout(reduced ? 900 : 2400);
  const svgDiff = await diffRatio(page, '[data-test="svg-load"]', '[data-test="ref-flat"]');
  const chainDiff = await diffRatio(page, '[data-test="chain-load"]', '[data-test="ref-flat"]');
  const label = reduced ? "load (reduced)" : "load";
  check(svgDiff > 0.08, `${label}: SVG folds automatically without click (diff=${svgDiff.toFixed(4)})`);
  check(chainDiff > 0.05, `${label}: chain folds automatically without click (diff=${chainDiff.toFixed(4)})`);

  // Confirm no loop: stable after settling.
  const s1 = await snapshot(page, '[data-test="svg-load"]');
  const c1 = await snapshot(page, '[data-test="chain-load"]');
  await page.waitForTimeout(700);
  check((await snapshot(page, '[data-test="svg-load"]')) === s1, `${label}: SVG settles with no loop`);
  check((await snapshot(page, '[data-test="chain-load"]')) === c1, `${label}: chain settles with no loop`);
  check(errors.length === 0, `${label}: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 3. Scroll: tracks page scroll continuously under normal motion, snaps to whole shapes under reduced motion.
{
  const { page, errors, context } = await open("/fixtures/starts?mode=scroll");
  await page.waitForTimeout(1200);
  const atTop = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-flat"]');
  check(atTop < 0.02, `scroll: starts flat before scrolling (diff=${atTop.toFixed(4)})`);

  // Compute the SDK's scroll span [from, to] so fractions reflect real scroll progress.
  const scrollInfo = await page.evaluate(() => {
    const r = document.querySelector('[data-test="svg-scroll"] canvas').getBoundingClientRect();
    const docTop = r.top + window.scrollY;
    const vh = window.innerHeight;
    const to = docTop + r.height / 2 - vh / 2;
    const from = to - vh / 2 + Math.min(r.height / 2, vh / 4);
    return { from, to };
  });
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.from + (scrollInfo.to - scrollInfo.from) * 0.5));
  await page.waitForTimeout(400);
  const midFlat = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-flat"]');
  const midFolded = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-folded"]');
  check(midFlat > 0.03 && midFolded > 0.03, `scroll: mid-scroll shows intermediate fold (vsFlat=${midFlat.toFixed(4)}, vsFolded=${midFolded.toFixed(4)})`);

  // Scroll fully past centre -> reaches folded end state.
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.to + 80));
  await page.waitForTimeout(400);
  const endFolded = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-folded"]');
  check(endFolded < 0.02, `scroll: full scroll reaches folded shape (vsFolded=${endFolded.toFixed(4)})`);
  check(errors.length === 0, `scroll: no console errors ${errors.join(" | ")}`);
  await context.close();
}

{
  const { page, errors, context } = await open("/fixtures/starts?mode=scroll", { reduced: true });
  await page.waitForTimeout(1200);
  const scrollInfo = await page.evaluate(() => {
    const r = document.querySelector('[data-test="svg-scroll"] canvas').getBoundingClientRect();
    const docTop = r.top + window.scrollY;
    const vh = window.innerHeight;
    const to = docTop + r.height / 2 - vh / 2;
    const from = to - vh / 2 + Math.min(r.height / 2, vh / 4);
    return { from, to };
  });
  // At 35% of the scroll span under reduced motion -> snaps to 0 (flat).
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.from + (scrollInfo.to - scrollInfo.from) * 0.35));
  await page.waitForTimeout(300);
  const lowFlat = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-flat"]');
  check(lowFlat < 0.02, `scroll (reduced): 35% scroll snaps to flat shape (vsFlat=${lowFlat.toFixed(4)})`);

  // At 65% of the scroll span under reduced motion -> snaps to 1 (folded).
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(scrollInfo.from + (scrollInfo.to - scrollInfo.from) * 0.65));
  await page.waitForTimeout(300);
  const highFolded = await diffRatio(page, '[data-test="svg-scroll"]', '[data-test="ref-folded"]');
  check(highFolded < 0.02, `scroll (reduced): 65% scroll snaps to folded shape (vsFolded=${highFolded.toFixed(4)})`);
  check(errors.length === 0, `scroll (reduced): no console errors ${errors.join(" | ")}`);
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nAll starts E2E checks passed.");
