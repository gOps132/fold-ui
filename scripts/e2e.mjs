// Browser checks for the landing page: folds turn in 3D without 2D scaling,
// no console errors, no horizontal overflow, axe clean, keyboard paths.
//
//   pnpm build && pnpm start -p 3100 &
//   BASE_URL=http://localhost:3100 pnpm e2e
//
// Needs a Chromium that Playwright can find (`npx playwright install chromium`).
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { THEMES } from "../lib/themes.ts";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};

const browser = await chromium.launch();

async function open(width, { reduced = false, height = 900 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle" });
  return { page, errors, context };
}

// ---- Layout, console and axe at three widths -------------------------------
for (const width of [375, 768, 1280]) {
  // Axe measures target sizes on the rendered, turned boxes, so a section that is
  // still folded below the viewport reads as a sliver. Reduced motion lays them flat.
  const { page, errors, context } = await open(width, { reduced: true });
  await page.waitForTimeout(1200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${width}px: no horizontal overflow (${overflow})`);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(600);
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag22aa", "best-practice"] }));
  for (const v of axe.violations) console.log("  axe", v.id, v.nodes.map((n) => n.target.join(" ")).join(" | "));
  check(axe.violations.length === 0, `${width}px: axe has no violations`);
  check(errors.length === 0, `${width}px: no console errors ${errors.join(" / ")}`);
  await context.close();
}

// ---- A folding face is rotated in 3D, never scaled in 2D -------------------
const SAMPLE = `
(selector, run) => new Promise((resolve) => {
  const face = document.querySelector(selector);
  const samples = [];
  const start = performance.now();
  const tick = () => {
    const style = face.style.transform;
    samples.push({
      transform: style,
      computed: getComputedStyle(face).transform,
      w: face.offsetWidth,
      h: face.offsetHeight,
      boxH: face.parentElement.getBoundingClientRect().height,
    });
    if (performance.now() - start < 1400) requestAnimationFrame(tick);
    else resolve(samples);
  };
  run();
  requestAnimationFrame(tick);
})`;

/** Every sampled transform is empty or a single rotateX/rotateY, and the face keeps its layout size. */
function unscaled(samples, label) {
  const rotated = samples.filter((s) => s.transform);
  const onlyRotate = samples.every((s) => s.transform === "" || /^rotate[XY]\(-?[\d.]+deg\)$/.test(s.transform));
  check(rotated.length > 3, `${label}: the face turned during the fold (${rotated.length} frames)`);
  check(onlyRotate, `${label}: transforms are rotate only`);
  const sizes = new Set(samples.map((s) => `${s.w}x${s.h}`));
  check(sizes.size === 1, `${label}: face layout size never changes (${[...sizes].join(", ")})`);
  // matrix3d scale terms: the first basis vector stays unit length for rotateX, and the 2D matrix has no scale.
  const scaled = samples.some((s) => {
    const m = /^matrix3d\((.*)\)$/.exec(s.computed);
    if (!m) return /^matrix\((.*)\)$/.test(s.computed) && s.computed !== "none";
    const v = m[1].split(",").map(Number);
    return Math.hypot(v[0], v[1], v[2]) > 1.001 || Math.hypot(v[4], v[5], v[6]) > 1.001 || Math.hypot(v[8], v[9], v[10]) > 1.001;
  });
  check(!scaled, `${label}: computed matrix has no scale`);
}

{
  const { page, context } = await open(1280);
  await page.locator("#fold-drawer").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const button = page.locator("#fold-drawer button[aria-expanded]");
  const run = (selector, action) =>
    page.evaluate(
      ({ selector, action, src }) => eval(src)(selector, () => eval(action)),
      { selector, action, src: SAMPLE },
    );
  const opening = await run("#fold-drawer [data-slot=fold-drawer-flap]", `document.querySelector("#fold-drawer button[aria-expanded]").click()`);
  unscaled(opening, "FoldDrawer opening");
  if (SHOTS) {
    await button.click();
    await page.waitForTimeout(110);
    await page.locator("#fold-drawer").screenshot({ path: `${SHOTS}/drawer-mid.png` });
    await page.waitForTimeout(900);
  }
  const closing = await run("#fold-drawer [data-slot=fold-drawer-flap]", `document.querySelector("#fold-drawer button[aria-expanded]").click()`);
  unscaled(closing, "FoldDrawer closing");
  const rest = await page.evaluate(() => document.querySelector("[data-slot=fold-drawer]").getBoundingClientRect().height);
  check(rest === 0 || rest < 2, "FoldDrawer closed: layout space collapsed");

  // ViewportUnfold: scroll the sheet in and out of view.
  await page.locator("#viewport-unfold").scrollIntoViewIfNeeded();
  const sheet = "#viewport-unfold [data-slot=viewport-unfold-sheet]";
  const scroll = await run(sheet, `(() => { const y = scrollY; scrollTo(0, y - 500); setTimeout(() => scrollTo(0, y), 600); })()`);
  unscaled(scroll, "ViewportUnfold");

  // ScrollFoldStack: scroll the page through the stack.
  await page.locator("#scroll-fold-stack").scrollIntoViewIfNeeded();
  const flap = "#scroll-fold-stack [data-slot=scroll-fold-flap]";
  const through = await run(flap, `(() => { const y = scrollY; let n = 0; const id = setInterval(() => { scrollTo(0, y + (++n) * 12); if (n > 40) clearInterval(id); }, 30); })()`);
  unscaled(through, "ScrollFoldStack");
  await context.close();
}

// ---- Chrome: the colour list and the menu are FoldDrawers ------------------
{
  const { page, errors, context } = await open(1280);
  const trigger = page.getByRole("button", { name: /^Colours:/ });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(700);
  const items = page.getByRole("menuitemradio");
  check((await items.count()) === THEMES.length, "theme list shows every palette");
  check(await items.evaluateAll((rows) => rows.every((row) => row.querySelectorAll("span[style]").length >= 5)), "each palette shows at least five swatches");
  check(await items.nth(0).evaluate((el) => el === document.activeElement), "theme list focuses the current combination");
  await page.keyboard.press("ArrowDown");
  check(await items.nth(1).evaluate((el) => el === document.activeElement), "ArrowDown moves focus");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/theme-open-1280.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === "117", "Enter swaps the theme");
  check(await trigger.evaluate((el) => el === document.activeElement), "focus returns to the button after choosing");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  check(await trigger.evaluate((el) => el === document.activeElement), "Escape returns focus to the button");
  check((await trigger.getAttribute("aria-expanded")) === "false", "Escape closes the list");
  check(errors.length === 0, "chrome: no console errors");
  await context.close();
}

// The playground has a second, in-flow switch inside the Printed in panel.
// Exercise both it and the header: a drawer positioned against the page can
// otherwise land several panels below its trigger on a long document.
for (const width of [375, 768, 1280]) {
  const { page, context, errors } = await open(width, { reduced: true });
  for (const path of ["/", "/playground"]) {
    if (path !== "/") await page.goto(new URL(path, BASE).href, { waitUntil: "networkidle" });
    const triggers = page.getByRole("button", { name: /^Colours:/ });
    check((await triggers.count()) === (path === "/" ? 1 : 2), `${path}: palette triggers present`);
    for (const trigger of await triggers.all()) {
      await trigger.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await trigger.click();
      const drawer = page.locator(`[id="${await trigger.getAttribute("aria-controls")}"]`);
      await drawer.waitFor({ state: "visible" });
      await page.waitForTimeout(500);
      const attached = () => trigger.evaluate((el) => {
        const box = document.getElementById(el.getAttribute("aria-controls")).getBoundingClientRect();
        const button = el.getBoundingClientRect();
        return Math.abs(box.top - button.bottom) <= 8 && box.left < button.right && box.right > button.left;
      });
      check(await attached(), `${path} ${width}px: palette opens at its trigger`);
      const aligned = await drawer.evaluate((el) => {
        const rows = [...el.querySelectorAll('[role="menuitemradio"]')];
        const offsets = rows.map((row) => row.children[1].getBoundingClientRect().left - row.getBoundingClientRect().left);
        return offsets.length > 0 && Math.max(...offsets) - Math.min(...offsets) < 1;
      });
      check(aligned, `${path} ${width}px: palette labels align after five or six chips`);
      const overlaps = await drawer.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(document.querySelectorAll(".sticky")).some((sticky) => {
          const rect = sticky.getBoundingClientRect();
          return box.left < rect.right && rect.left < box.right && box.top < rect.bottom && rect.top < box.bottom;
        });
      });
      check(!overlaps, `${path} ${width}px: palette clears sticky UI`);
      await page.evaluate(() => window.scrollBy(0, 800));
      await page.waitForTimeout(500);
      const closed = (await trigger.getAttribute("aria-expanded")) === "false";
      check(closed || (await attached()), `${path} ${width}px: palette closes or stays attached after scrolling`);
      if (!closed) await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    }
  }
  check(errors.length === 0, `${width}px: palette routes have no console errors ${errors.join(" / ")}`);
  await context.close();
}

// The colour drawer must sit fully inside the viewport at every width.
for (const width of [320, 375, 768, 1280]) {
  const { page, context } = await open(width);
  await page.getByRole("button", { name: /^Colours:/ }).click();
  await page.waitForTimeout(800);
  const box = await page.locator("#" + (await page.getByRole("button", { name: /^Colours:/ }).getAttribute("aria-controls")) + " [role=menu]").boundingBox();
  check(
    !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width,
    `colour drawer inside viewport at ${width}px (x ${box?.x.toFixed(0)}, w ${box?.width.toFixed(0)})`,
  );
  await context.close();
}

{
  const { page, context } = await open(375);
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await page.waitForTimeout(700);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-open-375.png`, clip: { x: 0, y: 0, width: 375, height: 460 } });
  check((await menu.getAttribute("aria-expanded")) === "true", "mobile menu opens");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  check((await menu.getAttribute("aria-expanded")) === "false", "Escape closes the mobile menu");
  check(await menu.evaluate((el) => el === document.activeElement), "focus returns to the Menu button");
  await context.close();
}

// ---- Hero: no instructions, word reachable by keyboard ---------------------
{
  const { page, context } = await open(1280);
  const text = await page.locator("#top").innerText();
  check(!/drag the word|tap to fold|flick it|\bUnfold\b.*\bFold\b/i.test(text), "hero has no instructional text");
  const word = page.getByRole("button", { name: "Fold the word" });
  check((await word.count()) === 1, "the word is a named button");
  // Let the self-demo (fold in, unfold, fold) finish, then use the keyboard.
  await page.waitForTimeout(9500);
  check((await word.getAttribute("aria-pressed")) === "true", "the word ends the self-demo folded");
  await word.focus();
  const before = await word.getAttribute("aria-pressed");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  check((await word.getAttribute("aria-pressed")) !== before, "Enter folds or unfolds the word");
  check((await word.evaluate((el) => getComputedStyle(el).cursor)) === "grab", "word shows a grab cursor");
  await context.close();
}

{
  const { page, errors, context } = await open(1280, { reduced: true });
  await page.locator("#fold-drawer").scrollIntoViewIfNeeded();
  await page.locator("#fold-drawer button[aria-expanded]").click();
  await page.waitForTimeout(500);
  const transform = await page.locator("#fold-drawer [data-slot=fold-drawer-flap]").evaluate((el) => el.style.transform);
  check(transform === "", "reduced motion: no rotation, cross-fade only");
  check(errors.length === 0, "reduced motion: no console errors");
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall passed");
