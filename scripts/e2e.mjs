// Browser checks: folds turn in 3D without 2D scaling, no console errors, no
// horizontal overflow, axe clean, keyboard paths. The landing page at /, the
// canvas and colour list on /playground, and the drawer, scroll stack and viewport sheet on
// /fixtures/motion. What / does when used is in e2e-sdk.mjs.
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
const FIXTURES = new URL("/fixtures/motion", BASE).href;

async function open(width, { reduced = false, height = 900, url = BASE } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  return { page, errors, context };
}

// ---- Layout, console and axe at three widths -------------------------------
for (const path of ["/", "/playground", "/fixtures/motion"]) {
  for (const width of [375, 768, 1280]) {
    // Axe measures target sizes on the rendered, turned boxes, so a section that is
    // still folded below the viewport reads as a sliver. Reduced motion lays them flat.
    const { page, errors, context } = await open(width, { reduced: true, url: new URL(path, BASE).href });
    await page.waitForTimeout(1200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(overflow <= 0, `${path} ${width}px: no horizontal overflow (${overflow})`);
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
    // The sealed letter is a closed dialog shown in the page. It is a group until it is read, so it is not announced as a dialog; ARIA in HTML has no allowed role for that.
    const violations = axe.violations.filter((v) => !(v.id === "aria-allowed-role" && v.nodes.every((n) => n.html.includes('class="l-dialog"'))));
    for (const v of violations) console.log("  axe", v.id, v.nodes.map((n) => n.target.join(" ")).join(" | "));
    check(violations.length === 0, `${path} ${width}px: axe has no violations`);
    check(errors.length === 0, `${path} ${width}px: no console errors ${errors.join(" / ")}`);
    await context.close();
  }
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
  const { page, context } = await open(1280, { url: FIXTURES });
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

  // ScrollFoldStack: wheel over the demo's own scroll surface.
  await page.locator("#scroll-fold-stack").scrollIntoViewIfNeeded();
  const flap = "#scroll-fold-stack [data-slot=scroll-fold-flap]";
  const through = await run(flap, `(() => { const s = document.querySelector("#scroll-fold-stack [data-slot=stack-demo-scroller]"); s.scrollTop = 0; let n = 0; const id = setInterval(() => { s.scrollTop = (++n) * 3; if (n > 40) clearInterval(id); }, 30); })()`);
  unscaled(through, "ScrollFoldStack");
  await context.close();
}

// ---- ScrollFoldStack showcase: one viewport, own scroll, page chains -------
for (const [width, height] of [[1280, 720], [375, 667]]) {
  const { page, errors, context } = await open(width, { height, url: FIXTURES });
  const surface = page.locator("#scroll-fold-stack [data-slot=stack-demo-scroller]");
  await surface.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = await surface.boundingBox();
  check(
    !!box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width,
    `ScrollFoldStack ${width}x${height}: fits in the viewport (y ${box?.y.toFixed(0)}, h ${box?.height.toFixed(0)})`,
  );
  const read = () =>
    surface.evaluate((el) => ({
      top: el.scrollTop,
      max: el.scrollHeight - el.clientHeight,
      y: scrollY,
      flaps: [...el.querySelectorAll("[data-slot=scroll-fold-flap-wrap]")].map((f) => parseFloat(f.style.getPropertyValue("--fold-progress") || "0")),
      transforms: [...el.querySelectorAll("[data-slot=scroll-fold-flap]")].map((f) => f.style.transform),
    }));
  const rest = await read();
  check(rest.flaps.some((p) => p > 0 && p < 1), `ScrollFoldStack ${width}: a partial fold shows at rest`);
  check(!/Scroll|Wheel|Swipe|Drag/i.test(await surface.innerText()), `ScrollFoldStack ${width}: no instructional text`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 40);
  await page.waitForTimeout(300);
  const down = await read();
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(300);
  const folded = await read();
  const sum = (r) => r.flaps.reduce((a, b) => a + b, 0);
  check(sum(down) > sum(rest), `ScrollFoldStack ${width}: wheel down folds further`);
  check(sum(folded) >= sum(down) && folded.flaps.every((p) => p === 1), `ScrollFoldStack ${width}: wheel down folds fully`);
  check(folded.y === rest.y, `ScrollFoldStack ${width}: window scrollY unchanged mid-surface`);
  check(
    folded.transforms.every((t) => t === "" || /^rotateX\(-?[\d.]+deg\)$/.test(t)),
    `ScrollFoldStack ${width}: fold is rotate only (${folded.transforms.join(", ")})`,
  );
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(300);
  const up = await read();
  check(sum(up) < sum(folded) && up.y === rest.y, `ScrollFoldStack ${width}: wheel up unfolds, page still`);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  const top = await read();
  check(top.flaps.every((p) => p === 0) && top.top === 0, `ScrollFoldStack ${width}: fully reversible to open`);
  // Keyboard on the focused surface.
  await surface.evaluate((el) => el.focus({ preventScroll: true }));
  const focused = await read();
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(500);
  const key = await read();
  check(key.top > 0 && sum(key) > 0 && key.y === focused.y, `ScrollFoldStack ${width}: PageDown folds`);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Home");
  await page.waitForTimeout(400);
  check((await read()).top === 0, `ScrollFoldStack ${width}: Home / ArrowUp unfold`);
  // At its end the page takes over.
  await page.keyboard.press("End");
  await page.waitForTimeout(400);
  const end = await read();
  check(end.top >= end.max - 1, `ScrollFoldStack ${width}: reaches its end`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(500);
  check((await read()).y > end.y, `ScrollFoldStack ${width}: at its end the page scrolls on`);
  if (SHOTS) {
    await surface.scrollIntoViewIfNeeded();
    await surface.evaluate((el) => (el.scrollTop = 48));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/stack-mid-${width}.png` });
  }
  check(errors.length === 0, `ScrollFoldStack ${width}: no console errors ${errors.join(" / ")}`);
  await context.close();
}

// ScrollFoldStack demo: no horizontal overflow, and it scrolls in both filters.
for (const [width, height] of [[320, 568], [375, 667], [1280, 720]]) {
  const { page, context } = await open(width, { height, url: FIXTURES });
  const surface = page.locator("#scroll-fold-stack [data-slot=stack-demo-scroller]");
  await surface.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const dims = () => surface.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, max: el.scrollHeight - el.clientHeight }));
  for (const name of ["All", "Unread"]) {
    await surface.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(300);
    const d = await dims();
    check(d.sw <= d.cw, `ScrollFoldStack ${width}: ${name} has no horizontal overflow (${d.sw} vs ${d.cw})`);
    check(d.max > 0, `ScrollFoldStack ${width}: ${name} still scrolls (max ${d.max})`);
  }
  await surface.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.waitForTimeout(300);
  const folded = await surface.evaluate((el) => [...el.querySelectorAll("[data-slot=scroll-fold-flap-wrap]")].every((f) => f.dataset.folded === "true"));
  check(folded, `ScrollFoldStack ${width}: Unread list folds every flap`);
  await context.close();
}

// ---- Chrome: the colour list and the menu are FoldDrawers ------------------
{
  const { page, errors, context } = await open(1280, { url: new URL("/playground", BASE).href });
  const trigger = page.getByRole("button", { name: /^Colours:/ }).first();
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

// The playground's colour switch sits inside the settings panel, which scrolls on narrow screens.
// A drawer positioned against the page can then land away from its trigger.
for (const width of [375, 768, 1280]) {
  const path = "/playground";
  const { page, context, errors } = await open(width, { reduced: true, url: new URL(path, BASE).href });
  {
    const toggle = page.getByRole("button", { name: "Settings", exact: true });
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    const triggers = page.getByRole("button", { name: /^Colours:/ });
    check((await triggers.count()) === 1, `${path}: one palette trigger`);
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
      await page.evaluate(() => {
        window.scrollBy(0, 800);
        document.querySelector(".c-panel")?.scrollBy(0, 800);
      });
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
  const { page, context } = await open(width, { url: new URL("/playground", BASE).href });
  const toggle = page.getByRole("button", { name: "Settings", exact: true });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  const trigger = page.getByRole("button", { name: /^Colours:/ }).first();
  await trigger.click();
  await page.waitForTimeout(800);
  const box = await page.locator(`[id="${await trigger.getAttribute("aria-controls")}"] [role=menu]`).boundingBox();
  check(
    !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width,
    `colour drawer inside viewport at ${width}px (x ${box?.x.toFixed(0)}, w ${box?.width.toFixed(0)})`,
  );
  await context.close();
}

// Old /playground/editor links redirect permanently to /playground.
{
  const { page, context } = await open(1280, { url: new URL("/playground/editor", BASE).href });
  check(new URL(page.url()).pathname === "/playground", `/playground/editor redirects to /playground (${page.url()})`);
  const res = await page.request.get(new URL("/playground/editor", BASE).href, { maxRedirects: 0 });
  check(res.status() === 308 && res.headers()["location"] === "/playground", `/playground/editor returns 308 -> /playground (${res.status()} ${res.headers()["location"]})`);
  await context.close();
}

{
  // FoldNav's phone menu.
  const { page, context } = await open(375, { url: new URL("/fixtures/foundation", BASE).href });
  const menu = page.getByRole("button", { name: /navigation menu$/ });
  await menu.click();
  await page.waitForTimeout(700);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-open-375.png`, clip: { x: 0, y: 0, width: 375, height: 460 } });
  check((await menu.getAttribute("aria-expanded")) === "true", "mobile menu opens");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  check((await menu.getAttribute("aria-expanded")) === "false", "Escape closes the mobile menu");
  check(await menu.evaluate((el) => el === document.activeElement), "focus returns to the menu button");
  await context.close();
}

{
  const { page, errors, context } = await open(1280, { reduced: true, url: FIXTURES });
  await page.locator("#fold-drawer").scrollIntoViewIfNeeded();
  await page.locator("#fold-drawer button[aria-expanded]").click();
  await page.waitForTimeout(500);
  const transform = await page.locator("#fold-drawer [data-slot=fold-drawer-flap]").evaluate((el) => el.style.transform);
  check(transform === "", "reduced motion: no rotation, cross-fade only");
  check(errors.length === 0, "reduced motion: no console errors");
  await context.close();
}

// The landing's panel styles stay loaded after a client navigation, so they must
// stop matching once the landing is gone: a panel opened on the playground has to
// look as it does on a fresh load.
{
  const panels = [
    "fold-combobox-option", "fold-combobox-panel", "fold-alert-dialog-content", "fold-alert-dialog-title",
    "fold-alert-dialog-action", "fold-sidesheet-title", "fold-popover-content", "fold-popover-close",
    "fold-ctx-item", "fold-menubar-item", "fold-crumb-menu", "fold-navmenu-link", "fold-command-item",
    "fold-hovercard-face", "fold-sonner-slip", "fold-sonner-title", "d-panel-input",
  ];
  // A panel is portaled to the body, so a bare element there gets the same rules.
  const styles = (page) =>
    page.evaluate((names) => names.map((name) => {
      const probe = document.body.appendChild(document.createElement("div"));
      probe.className = name;
      const s = getComputedStyle(probe);
      const seen = [name, s.fontFamily, s.fontSize, s.maxWidth, s.width, s.minHeight, s.borderTopWidth, s.borderTopColor, s.getPropertyValue("--fold-leaf")].join("|");
      probe.remove();
      return seen;
    }), panels);
  const fresh = await open(1280, { url: new URL("/playground", BASE).href });
  const expected = await styles(fresh.page);
  await fresh.context.close();
  const { page, context } = await open(1280);
  const landing = await styles(page);
  check(landing[0] !== expected[0], "/: panels carry the landing styles");
  await page.getByRole("link", { name: "Playground", exact: true }).click();
  await page.waitForURL("**/playground");
  await page.locator(".p-shell").waitFor();
  await page.waitForTimeout(500);
  const got = await styles(page);
  const leaked = got.filter((line, i) => line !== expected[i]).map((line) => line.split("|")[0]);
  check(leaked.length === 0, `/ to /playground: no landing panel styles left (${leaked.join(", ")})`);
  await page.goBack();
  await page.locator(".d-landing").waitFor();
  await page.waitForTimeout(500);
  check((await styles(page)).join() === landing.join(), "back to /: panels carry the landing styles again");
  await context.close();
}

// ---- Font preloads: at most 6 per production page, CJK loads on demand -----
for (const path of ["/", "/playground"]) {
  const { page, errors, context } = await open(1280, { reduced: true, url: new URL(path, BASE).href });
  const res = await page.request.get(new URL(path, BASE).href);
  const linkHeader = res.headers()["link"] ?? "";
  const headerPreloads = linkHeader
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => /rel="?preload"?/i.test(entry) && /as="?font"?/i.test(entry))
    .map((entry) => /^<([^>]+)>/.exec(entry)?.[1])
    .filter(Boolean);
  const htmlPreloads = await page.evaluate(() =>
    [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((el) => el.getAttribute("href")).filter(Boolean),
  );
  const uniquePreloads = new Set([...headerPreloads, ...htmlPreloads]);
  check(
    uniquePreloads.size <= 6,
    `${path}: preloads at most 6 font files (${uniquePreloads.size}: ${htmlPreloads.length} html, ${headerPreloads.length} Link header)`,
  );
  if (path === "/") {
    // Japanese glyph subsets must still load on demand via unicode-range @font-face rules.
    const jpLoaded = await page.evaluate(async () => {
      const [mincho, kaku, code] = await Promise.all([
        document.fonts.load('500 16px "Shippori Mincho"', "折り紙"),
        document.fonts.load('400 16px "Zen Kaku Gothic New"', "折り紙"),
        document.fonts.load('400 16px "M PLUS 1 Code"', "折り紙"),
      ]);
      return {
        mincho: mincho.filter((f) => f.status === "loaded").length,
        kaku: kaku.filter((f) => f.status === "loaded").length,
        code: code.filter((f) => f.status === "loaded").length,
      };
    });
    check(
      jpLoaded.mincho > 0 && jpLoaded.kaku > 0 && jpLoaded.code > 0,
      `${path}: Japanese glyph subsets load on demand (${JSON.stringify(jpLoaded)})`,
    );
  }
  check(errors.length === 0, `${path}: font preload check has no console errors ${errors.join(" / ")}`);
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall passed");
