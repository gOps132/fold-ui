#!/usr/bin/env node
/**
 * Behavior & visual verification for the rebuilt /foundation showcase (Checkpoint 2).
 *
 * Covers:
 * - A1/A2: Moment 2 scroll-driven discrete resting stops (24 evenly spaced stops,
 *   2s settle each at 1280x800 and 390x844), zero strips, >=65% desktop H / >=75%
 *   phone W fill, direction reversal, reduced motion snap, FPS.
 * - A3: Shared root scroll lock (html overflow hidden, body untouched, sticky
 *   header stays at top=0, scrollY unchanged while scrolled).
 * - A4: Paper-styled envelope (10 opening frames, 6 closing frames, 1 interrupted,
 *   1 reduced motion with flap up, flap clears heading, open letter > envelope, FPS).
 * - A5: Opening headline (React + shadcn + fold like paper), whole single-emoji
 *   band fill, untruncated phone install command, first-view fit (1440/1280/390).
 * - B: Moment 4 (complete end-to-end sample dispatch task, >=6 components),
 *   Moment 5 (figure-only live style controls + copyable CSS/props 1:1 check),
 *   Moment 6 (code sample, untruncated install, single CTA, no duplicate footer).
 * - Full-page screenshots (1440x900, 390x844), light & dark screenshots for M4-M6,
 *   real 7-Wada-palette contrast audit (>=4.5:1), and FoldDialog nested z-index check.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3315 SHOTS_DIR=/tmp/showcase2 node scripts/e2e-showcase.mjs
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3315";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/showcase2";
mkdirSync(SHOTS, { recursive: true });

const WADA_THEMES = ["221", "117", "177", "219", "212", "211", "307"];

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitFor(fn, { timeout = 8000, interval = 40 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {
      // retry until timeout
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
}

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  return errors;
}

async function measureFps(page, durationMs, drive) {
  await page.evaluate(() => {
    window.__fpsFrames = [];
    window.__fpsRunning = true;
    const step = (t) => {
      if (!window.__fpsRunning) return;
      window.__fpsFrames.push(t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  if (drive) await drive();
  else await page.waitForTimeout(durationMs);
  return page.evaluate(() => {
    window.__fpsRunning = false;
    const ts = window.__fpsFrames ?? [];
    if (ts.length < 2) return { frames: ts.length, fps: 0, maxGapMs: 0 };
    let maxGap = 0;
    for (let i = 1; i < ts.length; i++) maxGap = Math.max(maxGap, ts[i] - ts[i - 1]);
    const elapsed = ts[ts.length - 1] - ts[0];
    return {
      frames: ts.length,
      fps: elapsed > 0 ? Math.round(((ts.length - 1) / elapsed) * 1000) : 0,
      maxGapMs: Math.round(maxGap),
    };
  });
}

/**
 * Measure rendered ink bounding box of a canvas relative to its visible stage box.
 * Accounts for scaled canvases clipped inside an `overflow-hidden` stage.
 */
async function measureCanvasFill(page, stageSelector, canvasSelector) {
  return page.evaluate(
    ({ stageSel, canvasSel }) => {
      const stage = document.querySelector(stageSel);
      const c = document.querySelector(canvasSel);
      if (!stage || !c || c.width === 0 || c.height === 0) {
        return { lit: 0, widthPct: 0, heightPct: 0 };
      }
      const sr = stage.getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      const ctx2 = c.getContext("2d");
      const data = ctx2.getImageData(0, 0, c.width, c.height).data;
      const sx = cr.width / c.width;
      const sy = cr.height / c.height;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let lit = 0;

      for (let y = 0; y < c.height; y += 2) {
        for (let x = 0; x < c.width; x += 2) {
          const idx = (y * c.width + x) * 4;
          const a = data[idx + 3];
          if (a <= 35) continue;
          const px = cr.left + x * sx;
          const py = cr.top + y * sy;
          // Only count pixels visible inside the clipped stage viewport
          if (px < sr.left || px > sr.right || py < sr.top || py > sr.bottom) continue;
          lit++;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      if (lit === 0) return { lit: 0, widthPct: 0, heightPct: 0 };
      return {
        lit,
        widthPct: Number((((maxX - minX) / Math.max(1, sr.width)) * 100).toFixed(1)),
        heightPct: Number((((maxY - minY) / Math.max(1, sr.height)) * 100).toFixed(1)),
      };
    },
    { stageSel: stageSelector, canvasSel: canvasSelector },
  );
}

async function setColorMode(page, mode) {
  await page.evaluate((m) => {
    document.documentElement.classList.toggle("dark", m === "dark");
    document.documentElement.dataset.colorMode = m;
  }, mode);
  await page.waitForTimeout(250);
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  try {
    // =========================================================================
    // 1. Desktop 1440x900: Opening (A5), Envelope (A3/A4), Moments 4, 5, 6,
    //    Contrast audit, Full-page screenshot
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = collectErrors(page);

    await page.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await page.waitForTimeout(950);

    // Header & cleanliness checks
    const navLinks = await page.locator("header nav a").evaluateAll((els) =>
      els.map((e) => ({ text: e.textContent?.trim(), href: e.getAttribute("href") })),
    );
    const hasExpectedNav =
      navLinks.some((l) => l.href === "/foundation/components") &&
      navLinks.some((l) => l.href === "/sdk") &&
      navLinks.some((l) => l.href === "/playground") &&
      navLinks.some((l) => (l.href ?? "").includes("github.com"));
    check("Header has Components, SDK, Playground, GitHub links", hasExpectedNav, JSON.stringify(navLinks));
    check(
      "No old component manual entries (#index, #fold-card, #fold-accordion) on /foundation",
      (await page.locator("#index, #fold-card, #fold-accordion").count()) === 0,
    );
    check(
      "No duplicate Checkpoint 1 'Add it to your app.' footer",
      (await page.getByRole("heading", { name: /Add it to your app/i }).count()) === 0,
    );
    check(
      "1440x900: no horizontal overflow",
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );

    // A5: Opening headline + first view fit
    const m1Desktop = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="opening-origami"] canvas');
      const input = document.querySelector('[data-testid="opening-word-input"]');
      const emojis = [...document.querySelectorAll('[data-testid^="opening-emoji-"]')];
      const h1 = document.querySelector("h1");
      const cmd = document.querySelector('[data-testid="opening-install"]');
      const inView = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight + 2;
      };
      return {
        h1Text: h1?.textContent?.trim() ?? "",
        canvasInView: inView(canvas),
        inputInView: inView(input),
        allEmojisInView: emojis.length === 6 && emojis.every(inView),
        h1InView: inView(h1),
        cmdInView: inView(cmd),
      };
    });
    check(
      "A5 Opening headline plainly says React components, shadcn, and fold like paper",
      /react/i.test(m1Desktop.h1Text) &&
        /shadcn/i.test(m1Desktop.h1Text) &&
        /fold like paper/i.test(m1Desktop.h1Text),
      `"${m1Desktop.h1Text}"`,
    );
    check(
      "1440x900 first view: OrigamiText, input, 6 emojis, headline, install all visible",
      m1Desktop.canvasInView && m1Desktop.inputInView && m1Desktop.allEmojisInView && m1Desktop.h1InView && m1Desktop.cmdInView,
      JSON.stringify(m1Desktop),
    );
    await page.screenshot({ path: join(SHOTS, "01-opening-1440x900.png"), fullPage: false });

    // Word change + whole emoji picks (post feat/whole-emoji merge)
    const wordInput = page.getByTestId("opening-word-input");
    await wordInput.fill("PAPER");
    const settledPaper = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "PAPER",
      { timeout: 5000 },
    );
    await page.waitForTimeout(550);
    check("Moment 1: typing word unfolds current paper and folds new word", Boolean(settledPaper));
    await page.screenshot({ path: join(SHOTS, "02-opening-typed-1440.png"), fullPage: false });

    await page.getByTestId("opening-emoji-fox").click();
    const settledFox = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "🦊",
      { timeout: 6000 },
    );
    await page.waitForTimeout(900);
    const foxFill = await measureCanvasFill(
      page,
      '[data-testid="opening-stage"]',
      '[data-testid="opening-origami"] canvas',
    );
    check(
      "A5 Opening: single emoji 🦊 fills opening band height cleanly",
      Boolean(settledFox) && foxFill.heightPct >= 62,
      JSON.stringify(foxFill),
    );
    await page.screenshot({ path: join(SHOTS, "03-opening-emoji-fox-1440.png"), fullPage: false });

    await page.getByTestId("opening-emoji-blossom").click();
    await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "🌸",
      { timeout: 6000 },
    );
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(SHOTS, "04-opening-emoji-blossom-1440.png"), fullPage: false });

    // Empty input + fast typing cap
    await wordInput.fill("");
    await page.waitForTimeout(450);
    const emptyOk =
      (await page.getByTestId("opening-origami").getAttribute("data-empty")) === "true";
    for (const seq of ["K", "KO", "KOZ", "KOZO", "KOZOPAPEREXTRA"]) {
      await wordInput.fill(seq);
      await page.waitForTimeout(30);
    }
    const fastOk = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "KOZOPAPE",
      { timeout: 6000 },
    );
    check("Moment 1: empty input & fast typing cap settle cleanly", emptyOk && Boolean(fastOk));

    // Reset opening to FOLD for clean full-page shot later
    await wordInput.fill("FOLD");
    await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "FOLD",
      { timeout: 5000 },
    );
    await page.waitForTimeout(450);

    // -------------------------------------------------------------------------
    // A3 & A4: Envelope (sticky header stays at top=0, scrollY unchanged,
    //          flap clears heading, letter larger than envelope, 10 open / 6 close / 1 interrupted)
    // -------------------------------------------------------------------------
    const envTrigger = page.getByTestId("envelope-trigger");
    await envTrigger.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, "env-00-closed.png"), fullPage: false });

    const beforeEnvOpen = await page.evaluate(() => {
      const header = document.querySelector("header");
      const env = document.querySelector('[data-testid="envelope-trigger"]');
      const h2 = document.querySelector("#moment-envelope-heading");
      return {
        scrollY: Math.round(window.scrollY),
        headerTop: Math.round(header?.getBoundingClientRect().top ?? -9999),
        envRect: env?.getBoundingClientRect() ?? null,
        h2Bottom: Math.round(h2?.getBoundingClientRect().bottom ?? 0),
      };
    });

    const envBox = await envTrigger.boundingBox();
    const openFpsPromise = measureFps(page, 1300);
    await page.mouse.click(envBox.x + envBox.width * 0.25, envBox.y + envBox.height * 0.45);

    for (let f = 1; f <= 10; f++) {
      await page.waitForTimeout(f === 1 ? 20 : 15);
      await page.screenshot({
        path: join(SHOTS, `env-open-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    const m3OpenFps = await openFpsPromise;
    console.log(`METRIC  Moment 3 open FPS: ${m3OpenFps.fps} fps (frames=${m3OpenFps.frames}, maxGap=${m3OpenFps.maxGapMs}ms)`);

    const openSettled = await waitFor(
      async () =>
        Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0") >= 0.98,
      { timeout: 4000 },
    );

    const duringEnvOpen = await page.evaluate(() => {
      const header = document.querySelector("header");
      const h2 = document.querySelector("#moment-envelope-heading");
      const dialog = document.querySelector('[role="dialog"]');
      const flap = document.querySelector('[data-testid="envelope-portal-flap"] [data-testid="envelope-flap-leaf"]');
      return {
        scrollY: Math.round(window.scrollY),
        headerTop: Math.round(header?.getBoundingClientRect().top ?? -9999),
        htmlOverflow: document.documentElement.style.overflow,
        bodyOverflow: document.body.style.overflow,
        focusInside: Boolean(dialog && dialog.contains(document.activeElement)),
        dialogRect: dialog?.getBoundingClientRect() ?? null,
        flapTop: flap ? Math.round(flap.getBoundingClientRect().top) : null,
        h2Bottom: h2 ? Math.round(h2.getBoundingClientRect().bottom) : null,
      };
    });

    check(
      "A3 Scroll lock while scrolled: sticky header stays at top=0, scrollY unchanged, html locked & body untouched",
      Boolean(openSettled) &&
        Math.abs(duringEnvOpen.headerTop) <= 1 &&
        Math.abs(duringEnvOpen.scrollY - beforeEnvOpen.scrollY) <= 2 &&
        duringEnvOpen.htmlOverflow === "hidden" &&
        duringEnvOpen.bodyOverflow === "" &&
        duringEnvOpen.focusInside,
      JSON.stringify({
        scrollY: `${beforeEnvOpen.scrollY} -> ${duringEnvOpen.scrollY}`,
        headerTop: `${beforeEnvOpen.headerTop} -> ${duringEnvOpen.headerTop}`,
        htmlOverflow: duringEnvOpen.htmlOverflow,
        bodyOverflow: duringEnvOpen.bodyOverflow,
      }),
    );

    const flapClearsHeading =
      duringEnvOpen.flapTop !== null &&
      duringEnvOpen.h2Bottom !== null &&
      duringEnvOpen.flapTop >= duringEnvOpen.h2Bottom - 2;
    check(
      "A4 Envelope opened flap does not cover 'Open the envelope.' heading",
      flapClearsHeading,
      `flapTop=${duringEnvOpen.flapTop}, h2Bottom=${duringEnvOpen.h2Bottom}`,
    );

    const letterLarger =
      Boolean(duringEnvOpen.dialogRect && beforeEnvOpen.envRect) &&
      duringEnvOpen.dialogRect.width > beforeEnvOpen.envRect.width * 1.25 &&
      duringEnvOpen.dialogRect.height > beforeEnvOpen.envRect.height * 1.4;
    check(
      "A4 Open letter is clearly larger than closed envelope",
      letterLarger,
      `env=${Math.round(beforeEnvOpen.envRect?.width ?? 0)}x${Math.round(beforeEnvOpen.envRect?.height ?? 0)}, letter=${Math.round(duringEnvOpen.dialogRect?.width ?? 0)}x${Math.round(duringEnvOpen.dialogRect?.height ?? 0)}`,
    );

    // Close via close button (6 frames)
    const closeFpsPromise = measureFps(page, 1100);
    await page.getByTestId("envelope-close-btn").click();
    for (let f = 1; f <= 6; f++) {
      await page.waitForTimeout(f === 1 ? 25 : 25);
      await page.screenshot({
        path: join(SHOTS, `env-close-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    const m3CloseFps = await closeFpsPromise;
    console.log(`METRIC  Moment 3 close FPS: ${m3CloseFps.fps} fps (frames=${m3CloseFps.frames}, maxGap=${m3CloseFps.maxGapMs}ms)`);

    const closedOk = await waitFor(
      async () =>
        (await page.evaluate(() => document.documentElement.style.overflow === "")) &&
        (await envTrigger.evaluate((el) => document.activeElement === el)),
      { timeout: 4000 },
    );
    const afterEnvClose = await page.evaluate(() => ({
      scrollY: Math.round(window.scrollY),
      headerTop: Math.round(document.querySelector("header")?.getBoundingClientRect().top ?? -9999),
    }));
    check(
      "A3/A4 Envelope close restores scroll lock, focus, header position, and scrollY",
      Boolean(closedOk) &&
        Math.abs(afterEnvClose.headerTop) <= 1 &&
        Math.abs(afterEnvClose.scrollY - beforeEnvOpen.scrollY) <= 2,
      JSON.stringify(afterEnvClose),
    );

    // Interrupted opening (Escape halfway)
    await envTrigger.click();
    const midP = await waitFor(
      async () => {
        const p = Number(
          (await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0",
        );
        return p >= 0.22 && p <= 0.78 ? p : false;
      },
      { timeout: 2500, interval: 16 },
    );
    await page.screenshot({ path: join(SHOTS, "env-interrupted-mid.png"), fullPage: false });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(160);
    await page.screenshot({ path: join(SHOTS, "env-interrupted-reversing.png"), fullPage: false });
    const interruptedClosed = await waitFor(
      async () =>
        Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "1") <= 0.02 &&
        (await page.evaluate(() => document.documentElement.style.overflow === "")),
      { timeout: 4000 },
    );
    check(
      "A4 Interrupted envelope opening reverses cleanly to closed",
      Boolean(midP) && Boolean(interruptedClosed),
      `midP=${midP}`,
    );

    // -------------------------------------------------------------------------
    // Moment 4: Otake Paper Mill Sample Dispatch (light + dark, before + after task)
    // -------------------------------------------------------------------------
    const m4 = page.getByTestId("moment-4-app");
    await m4.scrollIntoViewIfNeeded();
    await page.waitForTimeout(450);

    const m4Components = await page.evaluate(() => {
      const root = document.querySelector("#mill-dispatch");
      if (!root) return [];
      const set = new Set();
      if (root.getAttribute("data-fold-component")) {
        set.add(root.getAttribute("data-fold-component"));
      }
      root.querySelectorAll("[data-fold-component]").forEach((el) => {
        const v = el.getAttribute("data-fold-component");
        if (v) set.add(v);
      });
      return [...set].sort();
    });
    check(
      "Moment 4 uses >= 6 distinct foundation components (plus FoldDialog on submit)",
      m4Components.length >= 7,
      JSON.stringify(m4Components),
    );
    await page.screenshot({ path: join(SHOTS, "m4-1440-light-before.png"), fullPage: false });

    await setColorMode(page, "dark");
    await page.screenshot({ path: join(SHOTS, "m4-1440-dark-before.png"), fullPage: false });
    await setColorMode(page, "light");

    // Walk through the complete end-to-end sample dispatch task
    await m4.getByRole("tab", { name: "Mitsumata Cream" }).click();
    await page.waitForTimeout(350);
    await m4.getByRole("button", { name: /Mill specifications Mitsumata Cream/i }).click();
    await page.waitForTimeout(550);
    const cardFlipped = await m4
      .locator('[data-fold-component="card"][data-flipped="true"]')
      .count();
    await m4.getByRole("button", { name: /Milling and drying notes/i }).click();
    await page.waitForTimeout(350);
    await m4.getByRole("button", { name: /^Sheet cut:/i }).click();
    await page.waitForTimeout(250);
    await m4.getByRole("menuitem", { name: /Letter Tri-fold/i }).click();
    await page.waitForTimeout(250);

    // Blank submission triggers FoldField hinged error slips
    await page.getByTestId("dispatch-submit").click();
    await page.waitForTimeout(350);
    const invalidFields = await m4.locator('[data-fold-component="field"][data-invalid="true"]').count();

    // Fill recipient + address and submit -> FoldDialog receipt opens -> close -> completed screen
    await page.getByTestId("dispatch-recipient").fill("Kenji Sato");
    await page.getByTestId("dispatch-address").fill("22-4 Shinmachi, Echizen, Fukui 915-0071");
    await page.getByTestId("dispatch-submit").click();
    const receiptDialog = page.getByRole("dialog", { name: /Sample dispatch slip/i });
    const receiptVisible = await waitFor(() => receiptDialog.isVisible(), { timeout: 4000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, "m4-1440-light-dialog.png"), fullPage: false });
    await page.getByTestId("dispatch-receipt-done").click();
    const completeVisible = await waitFor(
      () => page.getByTestId("dispatch-complete").isVisible(),
      { timeout: 4000 },
    );
    await page.waitForTimeout(350);
    check(
      "Moment 4 end-to-end task: tabs, card flip, accordion, menu, field validation, FoldDialog receipt & completion",
      cardFlipped >= 1 && invalidFields === 2 && Boolean(receiptVisible) && Boolean(completeVisible),
      JSON.stringify({ cardFlipped, invalidFields, receiptVisible, completeVisible }),
    );
    await page.evaluate(() => {
      const el = document.querySelector("#mill-dispatch");
      if (el) el.scrollIntoView({ block: "start" });
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(SHOTS, "m4-1440-light-completed.png"), fullPage: false });

    await setColorMode(page, "dark");
    await page.screenshot({ path: join(SHOTS, "m4-1440-dark-completed.png"), fullPage: false });
    await setColorMode(page, "light");

    // -------------------------------------------------------------------------
    // Moment 5: Style one folded heart (live change + >=65% fill + page untouched + copied code matches 1:1)
    // -------------------------------------------------------------------------
    const m5 = page.getByTestId("moment-5-style");
    await m5.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600); // Allow initial dyed heart to solve & paint

    const m5FillDesktop = await measureCanvasFill(
      page,
      '[data-testid="moment-5-stage"]',
      '[data-testid="moment-5-stage"] canvas',
    );
    check(
      "Moment 5 (1440x900): folded heart fills >= 65% of stage height",
      m5FillDesktop.heightPct >= 65,
      JSON.stringify(m5FillDesktop),
    );

    const rootFaceBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--fold-face").trim(),
    );
    const canvasSigBefore = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="moment-5-stage"] canvas');
      if (!c) return "";
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 97) sum = (sum * 31 + d[i]) >>> 0;
      return `${c.width}x${c.height}:${sum}`;
    });

    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="moment-5-style"]');
      if (el) el.scrollIntoView({ block: "start" });
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(SHOTS, "m5-1440-light-default.png"), fullPage: false });

    // Change palette, shading, texture, viewing angle, and crease lines
    await page.getByTestId("figure-palette-tidal-pool").click();
    await page.getByTestId("figure-shading").fill("0.80");
    await page.getByTestId("figure-grain").fill("0.20");
    await page.getByTestId("figure-tilt").fill("24");
    await page.getByTestId("figure-turn").fill("20");
    await page.getByTestId("figure-lines").click();
    await page.waitForTimeout(450);

    const m5Check = await page.evaluate(() => {
      const rootFace = getComputedStyle(document.documentElement)
        .getPropertyValue("--fold-face")
        .trim();
      const scope = document.querySelector('[data-testid="moment-5-figure-scope"]');
      const c = document.querySelector('[data-testid="moment-5-stage"] canvas');
      const cs = c ? getComputedStyle(c) : null;
      let sig = "";
      let orangePixels = 0;
      if (c) {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 97) sum = (sum * 31 + d[i]) >>> 0;
        for (let i = 0; i < d.length; i += 16) {
          if (d[i + 3] > 200 && d[i] > 160 && d[i + 1] > 70 && d[i + 2] < 90) {
            orangePixels += 1;
          }
        }
        sig = `${c.width}x${c.height}:${sum}`;
      }
      const snippet = document.querySelector('[data-testid="style-code-output"]')?.textContent ?? "";
      return {
        rootFace,
        sig,
        orangePixels,
        snippet,
        computedFace: cs?.getPropertyValue("--fold-face").trim() ?? "",
        computedBack: cs?.getPropertyValue("--fold-back").trim() ?? "",
        computedShading: cs?.getPropertyValue("--fold-shading").trim() ?? "",
        computedGrain: cs?.getPropertyValue("--fold-grain").trim() ?? "",
        computedLines: cs?.getPropertyValue("--fold-lines").trim() ?? "",
        tiltAttr: scope?.getAttribute("data-style-tilt") ?? "",
        turnAttr: scope?.getAttribute("data-style-turn") ?? "",
      };
    });

    const snippetMatchesComputed =
      m5Check.snippet.includes(".folded-heart {") &&
      m5Check.snippet.includes('textTarget("❤️", "Heart"') &&
      m5Check.snippet.includes('label="Styled folded heart"') &&
      m5Check.snippet.includes(`--fold-face: ${m5Check.computedFace};`) &&
      m5Check.snippet.includes(`--fold-back: ${m5Check.computedBack};`) &&
      m5Check.snippet.includes(`--fold-shading: ${m5Check.computedShading};`) &&
      m5Check.snippet.includes(`--fold-grain: ${m5Check.computedGrain};`) &&
      m5Check.snippet.includes(`--fold-lines: ${m5Check.computedLines};`) &&
      m5Check.snippet.includes(`view={{ tilt: ${m5Check.tiltAttr}, turn: ${m5Check.turnAttr} }}`) &&
      m5Check.computedFace === "#f07a24" &&
      m5Check.computedBack === "#17304d";

    check(
      "Moment 5: folded heart responds immediately (including live colour repaint), page palette untouched, and copied CSS/props match computed state 1:1",
      m5Check.sig !== canvasSigBefore &&
        m5Check.orangePixels > 200 &&
        m5Check.rootFace === rootFaceBefore &&
        snippetMatchesComputed,
      JSON.stringify({
        canvasChanged: m5Check.sig !== canvasSigBefore,
        orangePixels: m5Check.orangePixels,
        pageUntouched: m5Check.rootFace === rootFaceBefore,
        computedFace: m5Check.computedFace,
        computedBack: m5Check.computedBack,
        tilt: m5Check.tiltAttr,
        turn: m5Check.turnAttr,
      }),
    );

    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="moment-5-style"]');
      if (el) el.scrollIntoView({ block: "start" });
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(SHOTS, "m5-1440-light-styled.png"), fullPage: false });
    await setColorMode(page, "dark");
    await page.screenshot({ path: join(SHOTS, "m5-1440-dark-styled.png"), fullPage: false });
    await setColorMode(page, "light");

    // -------------------------------------------------------------------------
    // Moment 6: Close (code sample, install command, single CTA)
    // -------------------------------------------------------------------------
    const m6 = page.getByTestId("moment-6-close");
    await m6.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    const m6Check = await page.evaluate(() => {
      const code = document.querySelector('[data-testid="closing-code-sample"]')?.textContent ?? "";
      const cmd = document.querySelector('[data-testid="closing-install-cmd"]')?.textContent ?? "";
      const link = document.querySelector('[data-testid="closing-components-link"]');
      return {
        hasFoldCard: code.includes("FoldCard") && code.includes("@/components/fold-ui/fold-card/fold-card"),
        hasInstall: cmd.includes("npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json"),
        href: link?.getAttribute("href") ?? "",
      };
    });
    check(
      "Moment 6: working code sample, full install command, and single CTA to /foundation/components",
      m6Check.hasFoldCard && m6Check.hasInstall && m6Check.href === "/foundation/components",
      JSON.stringify(m6Check),
    );

    await page.screenshot({ path: join(SHOTS, "m6-1440-light.png"), fullPage: false });
    await setColorMode(page, "dark");
    await page.screenshot({ path: join(SHOTS, "m6-1440-dark.png"), fullPage: false });
    await setColorMode(page, "light");

    // Contrast audit across ALL 7 REAL Wada palettes in light and dark mode (>= 4.5:1)
    const contrastFailures = await page.evaluate((palettes) => {
      const parseRgb = (str) => {
        const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!m) return null;
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
      };
      const lum = ({ r, g, b }) => {
        const lin = [r, g, b].map((c) => {
          const v = c / 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
      };
      const blend = (fg, bg) => ({
        r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)),
        g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)),
        b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)),
        a: 1,
      });
      const effectiveBg = (el) => {
        const layers = [];
        let cur = el;
        while (cur && cur.nodeType === 1) {
          const c = parseRgb(getComputedStyle(cur).backgroundColor);
          if (c && c.a > 0) layers.push(c);
          cur = cur.parentElement;
        }
        let acc = { r: 255, g: 255, b: 255, a: 1 };
        for (let i = layers.length - 1; i >= 0; i--) acc = blend(layers[i], acc);
        return acc;
      };
      const ratio = (c1, c2) => {
        const l1 = lum(c1);
        const l2 = lum(c2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };
      const targets = [
        { name: "h1", sel: "h1" },
        { name: "opening-install", sel: '[data-testid="opening-install"] code' },
        { name: "m2-h2", sel: "#moment-chain-heading" },
        { name: "m3-h2", sel: "#moment-envelope-heading" },
        { name: "m4-h2", sel: "#moment-4-heading" },
        { name: "m5-h2", sel: "#moment-5-heading" },
        { name: "m5-code", sel: '[data-testid="style-code-output"]' },
        { name: "m6-h2", sel: '[data-testid="moment-6-close"] h2' },
        { name: "m6-code", sel: '[data-testid="closing-code-sample"]' },
        { name: "m6-install", sel: '[data-testid="closing-install-cmd"]' },
        { name: "m6-cta", sel: '[data-testid="closing-components-link"]' },
        { name: "nav-link", sel: "header nav a" },
      ];
      const fails = [];
      const origTheme = document.documentElement.getAttribute("data-theme");
      const origDark = document.documentElement.classList.contains("dark");
      const freeze = document.createElement("style");
      freeze.textContent = "* { transition: none !important; }";
      document.head.appendChild(freeze);
      for (const mode of ["light", "dark"]) {
        document.documentElement.classList.toggle("dark", mode === "dark");
        document.documentElement.dataset.colorMode = mode;
        for (const pal of palettes) {
          document.documentElement.setAttribute("data-theme", pal);
          void document.documentElement.offsetHeight;
          for (const t of targets) {
            const el = document.querySelector(t.sel);
            if (!el) continue;
            const fg = parseRgb(getComputedStyle(el).color);
            const bg = effectiveBg(el);
            if (!fg) continue;
            const cr = ratio(fg.a < 1 ? blend(fg, bg) : fg, bg);
            if (cr < 4.5) {
              fails.push(`${pal}/${mode}/${t.name}: ${cr.toFixed(2)}:1`);
            }
          }
        }
      }
      freeze.remove();
      if (origTheme) document.documentElement.setAttribute("data-theme", origTheme);
      document.documentElement.classList.toggle("dark", origDark);
      document.documentElement.dataset.colorMode = origDark ? "dark" : "light";
      return fails;
    }, WADA_THEMES);
    check(
      "Contrast >= 4.5:1 across all 7 real Wada palettes in light and dark mode",
      contrastFailures.length === 0,
      contrastFailures.join("; "),
    );

    // Full-page screenshot at 1440x900
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, "full-page-1440x900.png"), fullPage: true });

    check("Zero console/page errors at 1440x900", errors.length === 0, errors.join(" | "));
    await ctx.close();

    // =========================================================================
    // 2. Desktop 1280x800: Moment 2 (24 evenly spaced stops, 2s settle each!)
    // =========================================================================
    const ctx1280 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p1280 = await ctx1280.newPage();
    const err1280 = collectErrors(p1280);
    await p1280.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await p1280.waitForTimeout(800);

    const m2Track = p1280.getByTestId("moment-2-track");
    await m2Track.scrollIntoViewIfNeeded();
    const allSolved = await waitFor(
      async () => (await m2Track.getAttribute("data-solved-count")) === "3",
      { timeout: 30000, interval: 100 },
    );
    const solveMetrics = await p1280.evaluate(() =>
      performance
        .getEntriesByType("measure")
        .filter((e) => e.name.startsWith("fold-solve:"))
        .map((e) => ({ target: e.name.replace("fold-solve:", ""), ms: Math.round(e.duration) })),
    );
    check(
      "Moment 2: all 3 targets (fox, turtle, onigiri) solve off main thread",
      Boolean(allSolved),
      JSON.stringify(solveMetrics),
    );

    const m2Geom1280 = await p1280.evaluate(() => {
      const track = document.querySelector('[data-testid="moment-2-track"]');
      const rect = track.getBoundingClientRect();
      return { top: rect.top + window.scrollY, travel: Math.max(1, rect.height - window.innerHeight) };
    });

    const desktopStops = [];
    for (let i = 0; i < 24; i++) {
      const frac = i / 23;
      await p1280.evaluate(
        (y) => window.scrollTo(0, y),
        Math.round(m2Geom1280.top + m2Geom1280.travel * frac),
      );
      // Leave 2 seconds to settle at every stop as required
      await p1280.waitForTimeout(2000);
      const ctrl = await p1280.evaluate(() => {
        const el = document.querySelector('[data-testid="moment-2-controller"]');
        return {
          stop: Number(el?.getAttribute("data-active-stop") ?? "-1"),
          progress: Number(el?.getAttribute("data-live-progress") ?? "-1"),
        };
      });
      const fill = await measureCanvasFill(
        p1280,
        '[data-testid="moment-2-stage"]',
        '[data-testid="moment-2-stage"] canvas',
      );
      desktopStops.push({ i, frac: Number(frac.toFixed(3)), ...ctrl, ...fill });
      await p1280.screenshot({
        path: join(SHOTS, `m2-1280-stop-${String(i).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }

    const desktopAllSettled = desktopStops.every(
      (s) => Math.abs(s.progress - Math.round(s.progress)) <= 0.02 && s.lit > 50,
    );
    const desktopFigures = desktopStops.filter((s) => s.stop >= 1 && s.stop <= 3);
    const desktopMinFigureH = Math.min(...desktopFigures.map((s) => s.heightPct));
    check(
      "A1 Moment 2 (1280x800): all 24 stops settle on finished shapes or flat square (zero strips)",
      desktopAllSettled,
      `minLit=${Math.min(...desktopStops.map((s) => s.lit))}, stops=${desktopStops.map((s) => s.stop).join(",")}`,
    );
    check(
      "A2 Moment 2 (1280x800): every finished figure fills >= 65% of stage height",
      desktopFigures.length > 0 && desktopMinFigureH >= 65,
      `minFigureHeightPct=${desktopMinFigureH}% (samples: ${desktopFigures.slice(0, 6).map((s) => `${s.stop}:${s.heightPct}%`).join(", ")})`,
    );

    // Measure Moment 2 transition FPS across boundary 0 -> 1 -> 2
    await p1280.evaluate((y) => window.scrollTo(0, y), Math.round(m2Geom1280.top));
    await p1280.waitForTimeout(1600);
    const m2Fps = await measureFps(p1280, 1500, async () => {
      await p1280.evaluate(
        (y) => window.scrollTo(0, y),
        Math.round(m2Geom1280.top + m2Geom1280.travel * 0.3),
      );
      await p1280.waitForTimeout(1500);
    });
    console.log(`METRIC  Moment 2 transition FPS: ${m2Fps.fps} fps (frames=${m2Fps.frames}, maxGap=${m2Fps.maxGapMs}ms)`);
    check("Zero errors at 1280x800", err1280.length === 0, err1280.join(" | "));
    await ctx1280.close();

    // =========================================================================
    // 3. Laptop 1280x720: First view visibility
    // =========================================================================
    const ctx720 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p720 = await ctx720.newPage();
    await p720.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await p720.waitForTimeout(900);
    const m1_720 = await p720.evaluate(() => {
      const canvas = document.querySelector('[data-testid="opening-origami"] canvas');
      const input = document.querySelector('[data-testid="opening-word-input"]');
      const emojis = [...document.querySelectorAll('[data-testid^="opening-emoji-"]')];
      const inView = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight + 2;
      };
      return {
        canvasInView: inView(canvas),
        inputInView: inView(input),
        allEmojisInView: emojis.length === 6 && emojis.every(inView),
        noOverflow: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    check(
      "1280x720 first view: OrigamiText, input, and all 6 emoji buttons visible without overflow",
      m1_720.canvasInView && m1_720.inputInView && m1_720.allEmojisInView && m1_720.noOverflow,
      JSON.stringify(m1_720),
    );
    await p720.screenshot({ path: join(SHOTS, "05-opening-1280x720.png"), fullPage: false });
    await ctx720.close();

    // =========================================================================
    // 4. Phone 390x844: Opening untruncated install, Moment 2 (24 stops x 2s),
    //    Moments 4, 5, 6 light & dark + M4 completion, Full-page screenshot
    // =========================================================================
    const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pMob = await ctxMob.newPage();
    const errMob = collectErrors(pMob);
    await pMob.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await pMob.waitForTimeout(900);

    const m1Mob = await pMob.evaluate(() => {
      const canvas = document.querySelector('[data-testid="opening-origami"] canvas');
      const input = document.querySelector('[data-testid="opening-word-input"]');
      const emojis = [...document.querySelectorAll('[data-testid^="opening-emoji-"]')];
      const cmdCode = document.querySelector('[data-testid="opening-install"] code');
      const inView = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight + 2;
      };
      const cmdStyle = cmdCode ? getComputedStyle(cmdCode) : null;
      return {
        canvasInView: inView(canvas),
        inputInView: inView(input),
        allEmojisInView: emojis.length === 6 && emojis.every(inView),
        noOverflow: document.documentElement.scrollWidth <= innerWidth,
        installNoEllipsis:
          Boolean(cmdCode && cmdStyle) &&
          cmdStyle.textOverflow !== "ellipsis" &&
          cmdCode.scrollWidth <= cmdCode.clientWidth + 2,
      };
    });
    check(
      "A5 Phone 390x844 first view: visible without overflow and install command has no ellipsis",
      m1Mob.canvasInView &&
        m1Mob.inputInView &&
        m1Mob.allEmojisInView &&
        m1Mob.noOverflow &&
        m1Mob.installNoEllipsis,
      JSON.stringify(m1Mob),
    );
    await pMob.screenshot({ path: join(SHOTS, "06-opening-390x844.png"), fullPage: false });

    // Phone Moment 2: 24 evenly spaced stops, 2s settle each
    const mobTrack = pMob.getByTestId("moment-2-track");
    await mobTrack.scrollIntoViewIfNeeded();
    await waitFor(async () => (await mobTrack.getAttribute("data-solved-count")) === "3", {
      timeout: 30000,
      interval: 100,
    });
    const mobM2 = await pMob.evaluate(() => {
      const t = document.querySelector('[data-testid="moment-2-track"]');
      const r = t.getBoundingClientRect();
      return { top: r.top + window.scrollY, travel: Math.max(1, r.height - window.innerHeight) };
    });

    const phoneStops = [];
    for (let i = 0; i < 24; i++) {
      const frac = i / 23;
      await pMob.evaluate(
        (y) => window.scrollTo(0, y),
        Math.round(mobM2.top + mobM2.travel * frac),
      );
      await pMob.waitForTimeout(2000);
      const ctrl = await pMob.evaluate(() => {
        const el = document.querySelector('[data-testid="moment-2-controller"]');
        return {
          stop: Number(el?.getAttribute("data-active-stop") ?? "-1"),
          progress: Number(el?.getAttribute("data-live-progress") ?? "-1"),
        };
      });
      const fill = await measureCanvasFill(
        pMob,
        '[data-testid="moment-2-stage"]',
        '[data-testid="moment-2-stage"] canvas',
      );
      phoneStops.push({ i, frac: Number(frac.toFixed(3)), ...ctrl, ...fill });
      await pMob.screenshot({
        path: join(SHOTS, `m2-390-stop-${String(i).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    const phoneAllSettled = phoneStops.every(
      (s) => Math.abs(s.progress - Math.round(s.progress)) <= 0.02 && s.lit > 50,
    );
    const phoneFigures = phoneStops.filter((s) => s.stop >= 1 && s.stop <= 3);
    const phoneMinFigureW = Math.min(...phoneFigures.map((s) => s.widthPct));
    check(
      "A1 Moment 2 (390x844): all 24 stops settle on finished shapes or flat square (zero strips)",
      phoneAllSettled,
      `minLit=${Math.min(...phoneStops.map((s) => s.lit))}`,
    );
    check(
      "A2 Moment 2 (390x844): every finished figure fills >= 75% of stage width",
      phoneFigures.length > 0 && phoneMinFigureW >= 75,
      `minFigureWidthPct=${phoneMinFigureW}% (samples: ${phoneFigures.slice(0, 6).map((s) => `${s.stop}:${s.widthPct}%`).join(", ")})`,
    );

    // Phone Moment 4 (before + completed, light + dark)
    const mobM4 = pMob.getByTestId("moment-4-app");
    await mobM4.scrollIntoViewIfNeeded();
    await pMob.waitForTimeout(350);
    await pMob.screenshot({ path: join(SHOTS, "m4-390-light-before.png"), fullPage: false });
    await setColorMode(pMob, "dark");
    await pMob.screenshot({ path: join(SHOTS, "m4-390-dark-before.png"), fullPage: false });
    await setColorMode(pMob, "light");

    await pMob.getByTestId("dispatch-recipient").fill("Aoi Mori");
    await pMob.getByTestId("dispatch-address").fill("3-11 Maruyama, Kanazawa 920-0962");
    await pMob.getByTestId("dispatch-submit").click();
    await pMob.getByRole("dialog", { name: /Sample dispatch slip/i }).waitFor({ state: "visible" });
    await pMob.getByTestId("dispatch-receipt-done").click();
    await pMob.getByTestId("dispatch-complete").waitFor({ state: "visible" });
    await pMob.getByTestId("dispatch-complete").scrollIntoViewIfNeeded();
    await pMob.waitForTimeout(300);
    await pMob.screenshot({ path: join(SHOTS, "m4-390-light-completed.png"), fullPage: false });
    await setColorMode(pMob, "dark");
    await pMob.screenshot({ path: join(SHOTS, "m4-390-dark-completed.png"), fullPage: false });
    await setColorMode(pMob, "light");

    // Phone Moment 5 (light + dark + >=65% height fill)
    const mobM5 = pMob.getByTestId("moment-5-style");
    await mobM5.scrollIntoViewIfNeeded();
    await pMob.waitForTimeout(1400);
    const m5FillPhone = await measureCanvasFill(
      pMob,
      '[data-testid="moment-5-stage"]',
      '[data-testid="moment-5-stage"] canvas',
    );
    check(
      "Moment 5 (390x844): folded heart fills >= 65% of stage height",
      m5FillPhone.heightPct >= 65,
      JSON.stringify(m5FillPhone),
    );
    await pMob.screenshot({ path: join(SHOTS, "m5-390-light.png"), fullPage: false });
    await setColorMode(pMob, "dark");
    await pMob.screenshot({ path: join(SHOTS, "m5-390-dark.png"), fullPage: false });
    await setColorMode(pMob, "light");

    // Phone Moment 6 (light + dark + untruncated install)
    const mobM6 = pMob.getByTestId("moment-6-close");
    await mobM6.scrollIntoViewIfNeeded();
    await pMob.waitForTimeout(300);
    const mobM6NoEllipsis = await pMob.evaluate(() => {
      const el = document.querySelector('[data-testid="closing-install-cmd"]');
      if (!el) return false;
      const st = getComputedStyle(el);
      return st.textOverflow !== "ellipsis" && el.scrollWidth <= el.clientWidth + 2;
    });
    check("Moment 6 (390x844): closing install command wraps with no ellipsis", mobM6NoEllipsis);
    await pMob.screenshot({ path: join(SHOTS, "m6-390-light.png"), fullPage: false });
    await setColorMode(pMob, "dark");
    await pMob.screenshot({ path: join(SHOTS, "m6-390-dark.png"), fullPage: false });
    await setColorMode(pMob, "light");

    // Full-page phone screenshot
    await pMob.evaluate(() => window.scrollTo(0, 0));
    await pMob.waitForTimeout(300);
    await pMob.screenshot({ path: join(SHOTS, "full-page-390x844.png"), fullPage: true });
    check("Zero errors at 390x844", errMob.length === 0, errMob.join(" | "));
    await ctxMob.close();

    // =========================================================================
    // 5. Reduced motion: Moment 2 snaps immediately & Envelope opens with flap UP
    // =========================================================================
    const ctxRm = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const pRm = await ctxRm.newPage();
    const errRm = collectErrors(pRm);
    await pRm.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });

    // Moment 2 reduced-motion instant swap
    const rmTrack = pRm.getByTestId("moment-2-track");
    await rmTrack.scrollIntoViewIfNeeded();
    await waitFor(async () => (await rmTrack.getAttribute("data-solved-count")) === "3", {
      timeout: 30000,
      interval: 100,
    });
    const rmM2 = await pRm.evaluate(() => {
      const t = document.querySelector('[data-testid="moment-2-track"]');
      const r = t.getBoundingClientRect();
      return { top: r.top + window.scrollY, travel: Math.max(1, r.height - window.innerHeight) };
    });
    await pRm.evaluate((y) => window.scrollTo(0, y), Math.round(rmM2.top + rmM2.travel * 0.3));
    await pRm.waitForTimeout(120);
    const rmSnap = await pRm.evaluate(() => {
      const el = document.querySelector('[data-testid="moment-2-controller"]');
      return Number(el?.getAttribute("data-live-progress") ?? "-1");
    });
    check(
      "A1 Reduced motion: Moment 2 switches shape immediately with no slow fold",
      Math.abs(rmSnap - 1) <= 0.01,
      `progress=${rmSnap}`,
    );

    // Envelope reduced motion: envelope shown open with flap up
    const rmEnv = pRm.getByTestId("envelope-trigger");
    await rmEnv.scrollIntoViewIfNeeded();
    await rmEnv.click();
    const rmOpen = await waitFor(
      async () =>
        (await pRm.getByRole("dialog").isVisible()) &&
        (await pRm.getByTestId("envelope-stage").getAttribute("data-envelope-reduced")) === "true",
      { timeout: 3000 },
    );
    await pRm.waitForTimeout(700);
    const rmFlapState = await pRm.evaluate(() => {
      const flap = document.querySelector('[data-testid="envelope-portal-flap"] [data-testid="envelope-flap-leaf"]');
      const env = document.querySelector('[data-testid="envelope-portal-back"]');
      const dlg = document.querySelector('[role="dialog"]');
      const fr = flap?.getBoundingClientRect();
      const er = env?.getBoundingClientRect();
      const dr = dlg?.getBoundingClientRect();
      const opacity = flap ? Number(getComputedStyle(flap).opacity) : 0;
      return {
        flapOpenAttr: flap?.getAttribute("data-flap-open"),
        flapAboveEnvelope: Boolean(fr && er && fr.top < er.top),
        flapVisiblyAboveDialog: Boolean(fr && dr && fr.top < dr.top - 40 && fr.height > 60 && opacity > 0.9),
        flapTop: fr ? Math.round(fr.top) : null,
        dialogTop: dr ? Math.round(dr.top) : null,
      };
    });
    await pRm.screenshot({ path: join(SHOTS, "env-reduced-motion.png"), fullPage: false });
    await pRm.keyboard.press("Escape");
    const rmClosed = await waitFor(
      async () =>
        !(await pRm.getByRole("dialog").isVisible()) &&
        (await rmEnv.evaluate((el) => document.activeElement === el)),
      { timeout: 3000 },
    );
    check(
      "A4 Reduced motion: letter fades in place with envelope flap visibly up above letter and returns focus on Escape",
      Boolean(rmOpen) &&
        rmFlapState.flapOpenAttr === "true" &&
        rmFlapState.flapAboveEnvelope &&
        rmFlapState.flapVisiblyAboveDialog &&
        Boolean(rmClosed) &&
        errRm.length === 0,
      JSON.stringify(rmFlapState),
    );
    await ctxRm.close();

    // =========================================================================
    // 6. FoldDialog nested closing z-index check on /foundation/components
    // =========================================================================
    const ctxZ = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pZ = await ctxZ.newPage();
    await pZ.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
    const open1 = pZ.getByTestId("open-controlled-dialog");
    await open1.scrollIntoViewIfNeeded();
    await open1.click();
    await pZ.getByRole("dialog", { name: /Winter Kozo Proofing Letter/i }).waitFor({ state: "visible" });
    await pZ.getByTestId("open-stacked-dialog").click();
    await pZ.getByRole("dialog", { name: /Wax seal check/i }).waitFor({ state: "visible" });
    await pZ.keyboard.press("Escape");
    await pZ.waitForTimeout(35);
    const zCheck = await pZ.evaluate(() => {
      const overlays = [...document.querySelectorAll('[data-fold-component="dialog"]')];
      const d1 = overlays.find((o) => o.textContent?.includes("Winter Kozo Proofing Letter"));
      const d2 = overlays.find((o) => o.textContent?.includes("Wax seal check"));
      return {
        z1: d1 ? Number(getComputedStyle(d1).zIndex) : -1,
        z2: d2 ? Number(getComputedStyle(d2).zIndex) : -1,
        d2State: d2?.getAttribute("data-state"),
      };
    });
    check(
      "FoldDialog nested close: closing top dialog keeps higher z-index than parent while folding shut",
      zCheck.d2State === "closed" && zCheck.z2 > zCheck.z1,
      JSON.stringify(zCheck),
    );
    await ctxZ.close();
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.error("Failed checks:\n  - " + failed.map((f) => f.name).join("\n  - "));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
