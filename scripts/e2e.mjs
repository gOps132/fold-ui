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

// ---- Pixel-sampled contrast: every palette, light and dark -------------------
// Reads rendered pixels, not tokens: for each text element the most common colour in
// its box is the ground and the colour farthest from it is the ink.
const SAMPLE_CONTRAST = `
async (png) => {
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = png; });
  const canvas = document.createElement("canvas");
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const dpr = devicePixelRatio;
  const out = [];
  const seen = new Set();
  const selector = "h1,h2,h3,p,li,label,legend,button,a,code,dt,dd,summary,span,small";
  for (const el of document.querySelectorAll(selector)) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2);
    if (!own) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || +style.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
    // Only the topmost painted box: something laid over it would be sampled instead.
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !(el.contains(hit) || hit.contains(el))) continue;
    // A turned or clipped box would sample something else; only flat, painted text counts.
    if (el.closest("[aria-hidden=true],canvas,svg")) continue;
    if (getComputedStyle(el).transform !== "none" || (el.parentElement && getComputedStyle(el.parentElement).transform !== "none")) continue;
    const x = Math.round(r.left * dpr), y = Math.round(r.top * dpr);
    const w = Math.min(Math.round(r.width * dpr), img.width - x), h = Math.min(Math.round(r.height * dpr), img.height - y);
    if (w < 8 || h < 8) continue;
    const data = ctx.getImageData(x, y, w, h).data;
    const counts = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const [bgKey] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    // A box over a pattern or gradient has no single ground to measure against.
    if (counts.get(bgKey) < data.length / 4 * 0.55) continue;
    const bg = [bgKey >> 16, (bgKey >> 8) & 255, bgKey & 255];
    let ink = bg, best = 1;
    for (const k of counts.keys()) {
      const c = [k >> 16, (k >> 8) & 255, k & 255];
      const v = ratio(c, bg);
      if (v > best) { best = v; ink = c; }
    }
    // Text with no ink at all (an empty box over a picture) has nothing to read.
    if (best < 1.2) continue;
    const key = el.tagName + (el.textContent ?? "").trim().slice(0, 24);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: key, ratio: best, bg, ink });
  }
  return out;
}`;

for (const theme of THEMES) {
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: "reduce",
      colorScheme: scheme,
    });
    await context.addInitScript(([key, id]) => localStorage.setItem(key, id), ["fold-ui:theme", String(theme.id)]);
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const worst = { ratio: 99, label: "" };
    let count = 0;
    for (const target of ["#top", "#components", "#fold-drawer", "#scroll-fold-stack", "#install"]) {
      const section = page.locator(target).first();
      if (!(await section.count())) continue;
      await section.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      const png = "data:image/png;base64," + (await page.screenshot()).toString("base64");
      const rows = await page.evaluate(`(${SAMPLE_CONTRAST})(${JSON.stringify(png)})`);
      for (const row of rows) {
        count++;
        if (row.ratio < worst.ratio) Object.assign(worst, { ratio: row.ratio, label: row.label });
        // Antialiasing keeps thin strokes a shade off the true ink, so allow a small margin.
        if (row.ratio < 4.2) check(false, `${theme.name} ${scheme}: "${row.label}" reads at ${row.ratio.toFixed(2)}:1`);
      }
    }
    check(count > 20, `${theme.name} ${scheme}: sampled ${count} text boxes, lowest ${worst.ratio.toFixed(2)}:1 ("${worst.label}")`);
    await context.close();
  }
}

// ---- Section canvases are sized right on first paint --------------------------
// They sit in blocks that unfold in 3D; the bitmap must match the layout size
// at once, with no need to pick another word or reload.
for (const width of [375, 768, 1280]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  const sized = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#origami-text canvas, #origami-svg canvas")].map((c) => [
        c.width,
        c.height,
        Math.round(c.clientWidth * devicePixelRatio),
        Math.round(c.clientHeight * devicePixelRatio),
      ]),
    );
  for (const id of ["#origami-text", "#origami-svg"]) {
    await page.locator(`${id} canvas`).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
  }
  const first = await sized();
  await page.locator("#origami-text input[maxlength]").fill("Fold");
  await page.waitForTimeout(1500);
  const later = await sized();
  check(
    first.length === 2 && first.every(([w, h, cw, ch]) => w === cw && h === ch),
    `${width}px: origami canvases match their layout size on first paint`,
  );
  check(JSON.stringify(first) === JSON.stringify(later), `${width}px: size on first paint equals size after another word`);
  await context.close();
}

// ---- The hero word: fills its block, and its pixels stay legible --------------
// Reads the canvas itself: the painted letters' box against the block that holds
// them, and every opaque pixel against the block's own colour.
const WORD = `
  const canvas = document.querySelector("#top canvas");
  const block = canvas.closest(".leaf");
  const rect = block.getBoundingClientRect();
  const inner = canvas.getBoundingClientRect();
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  const lum = (r, g, b) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const one = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  one.fillStyle = getComputedStyle(block).backgroundColor;
  one.fillRect(0, 0, 1, 1);
  const bg = one.getImageData(0, 0, 1, 1).data;
  const ground = lum(bg[0], bg[1], bg[2]);
  const ratios = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (px[i + 3] < 250) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    const l = lum(px[i], px[i + 1], px[i + 2]);
    ratios.push((Math.max(l, ground) + 0.05) / (Math.min(l, ground) + 0.05));
  }
  ratios.sort((a, b) => a - b);
  const dpr = w / inner.width;
  return {
    block: rect.width,
    word: (x1 - x0 + 1) / dpr,
    left: (x0 / dpr + inner.left) - rect.left,
    right: rect.right - (x1 / dpr + inner.left),
    top: (y0 / dpr + inner.top) - rect.top,
    bottom: rect.bottom - (y1 / dpr + inner.top),
    median: ratios[Math.floor(ratios.length / 2)] ?? 0,
    low: ratios[Math.floor(ratios.length * 0.1)] ?? 0,
    count: ratios.length,
  };`;

for (const width of [1280, 375]) {
  const { page, context } = await open(width, { reduced: true });
  await page.waitForTimeout(1200);
  const m = await page.evaluate(`(() => {${WORD}})()`);
  const fill = m.word / m.block;
  check(fill >= 0.85 && fill <= 0.9, `${width}px: FOLD fills ${(fill * 100).toFixed(0)}% of its block`);
  check(m.left >= 0 && m.right >= 0 && m.top >= 0 && m.bottom >= 0, `${width}px: FOLD stays inside its block (${[m.left, m.right, m.top, m.bottom].map(Math.round)})`);
  await context.close();
}

for (const theme of THEMES) {
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: "reduce",
      colorScheme: scheme,
    });
    await context.addInitScript(([key, id]) => localStorage.setItem(key, id), ["fold-ui:theme", String(theme.id)]);
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(`(() => {${WORD}})()`);
    check(m.count > 500 && m.median >= 4.5, `${theme.name} ${scheme}: FOLD letters read at ${m.median.toFixed(2)}:1 (darkest tenth ${m.low.toFixed(2)}:1)`);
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

  // ScrollFoldStack: wheel over the demo's own scroll surface.
  await page.locator("#scroll-fold-stack").scrollIntoViewIfNeeded();
  const flap = "#scroll-fold-stack [data-slot=scroll-fold-flap]";
  const through = await run(flap, `(() => { const s = document.querySelector("#scroll-fold-stack [data-slot=stack-demo-scroller]"); s.scrollTop = 0; let n = 0; const id = setInterval(() => { s.scrollTop = (++n) * 3; if (n > 40) clearInterval(id); }, 30); })()`);
  unscaled(through, "ScrollFoldStack");
  await context.close();
}

// ---- ScrollFoldStack showcase: one viewport, own scroll, page chains -------
for (const [width, height] of [[1280, 720], [375, 667]]) {
  const { page, errors, context } = await open(width, { height });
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
  const { page, context } = await open(width, { height });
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

// Exercise the header switch on both pages: a drawer positioned against the page can
// otherwise land several panels below its trigger on a long document.
for (const width of [375, 768, 1280]) {
  const { page, context, errors } = await open(width, { reduced: true });
  for (const path of ["/", "/playground"]) {
    if (path !== "/") await page.goto(new URL(path, BASE).href, { waitUntil: "networkidle" });
    const triggers = page.getByRole("button", { name: /^Colours:/ });
    check((await triggers.count()) === 1, `${path}: palette triggers present`);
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
        // Sticky UI layered beneath the drawer (the playground preview) is covered by design.
        let layer = el;
        while (layer && !(Number.parseInt(getComputedStyle(layer).zIndex, 10) > 0)) layer = layer.parentElement;
        const drawerZ = layer ? Number.parseInt(getComputedStyle(layer).zIndex, 10) : 0;
        return Array.from(document.querySelectorAll(".sticky")).some((sticky) => {
          const z = Number.parseInt(getComputedStyle(sticky).zIndex, 10) || 0;
          if (z < drawerZ && !sticky.contains(el)) return false;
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
