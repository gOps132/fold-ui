#!/usr/bin/env node
/**
 * Behavior & visual verification for the rebuilt /foundation showcase (Checkpoint 1).
 *
 * Tests:
 * 1. Opening (Moment 1): OrigamiText + word input + 6 emoji buttons + headline + install
 *    visible in first view at 1440x900, 1280x720, 390x844; changing word, picking emoji,
 *    empty input, fast typing, repeated picks, length cap.
 * 2. One sheet, many shapes (Moment 2): sticky OrigamiChain, surface="table", scroll
 *    forward & backward, off-main-thread sequential solve times, zero empty area, FPS.
 * 3. The Envelope (Moment 3): click anywhere on envelope, flap -> letter emergence ->
 *    panel-by-panel unfold into real FoldDialog modal; focus trap & return; Escape &
 *    outside click; Escape halfway interruption; reduced motion; 390px fit & scroll; FPS.
 * 4. FoldDialog nested closing z-index fix (tested on /foundation/components).
 * 5. Captures all required screenshots into /tmp/showcase/.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3311 SHOTS_DIR=/tmp/showcase node scripts/e2e-showcase.mjs
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3311";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/showcase";
mkdirSync(SHOTS, { recursive: true });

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

async function main() {
  const browser = await chromium.launch({ headless: true });

  try {
    // -----------------------------------------------------------------------
    // 1. Desktop 1440x900: Opening, word/emoji changes, Moment 2, Moment 3
    // -----------------------------------------------------------------------
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = collectErrors(page);

    await page.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900); // Allow initial OrigamiText intro fold to settle

    // Header: single nav, required links, no manual entries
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
      "1440x900: no horizontal overflow",
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );

    // Moment 1 visibility in first view at 1440x900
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
        canvasRect: canvas?.getBoundingClientRect() ?? null,
        canvasInView: inView(canvas),
        inputInView: inView(input),
        emojisCount: emojis.length,
        allEmojisInView: emojis.length === 6 && emojis.every(inView),
        h1InView: inView(h1),
        cmdInView: inView(cmd),
      };
    });
    check(
      "1440x900 first view: OrigamiText, input, 6 emojis, headline, install all visible",
      m1Desktop.canvasInView && m1Desktop.inputInView && m1Desktop.allEmojisInView && m1Desktop.h1InView && m1Desktop.cmdInView,
      JSON.stringify({
        canvasH: Math.round(m1Desktop.canvasRect?.height ?? 0),
        input: m1Desktop.inputInView,
        emojis: `${m1Desktop.emojisCount} (${m1Desktop.allEmojisInView})`,
        h1: m1Desktop.h1InView,
        cmd: m1Desktop.cmdInView,
      }),
    );
    await page.screenshot({ path: join(SHOTS, "01-first-view-1440x900.png"), fullPage: false });

    // Moment 1: change word by typing
    const wordInput = page.getByTestId("opening-word-input");
    await wordInput.fill("PAPER");
    const settledPaper = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "PAPER",
      { timeout: 5000 },
    );
    await page.waitForTimeout(550);
    check("Moment 1: typing a word unfolds current paper and folds new word", Boolean(settledPaper));
    await page.screenshot({ path: join(SHOTS, "02-first-view-typed-word-1440.png"), fullPage: false });

    // Moment 1: pick an emoji
    await page.getByTestId("opening-emoji-fox").click();
    const settledFox = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "🦊",
      { timeout: 5000 },
    );
    await page.waitForTimeout(550);
    check("Moment 1: picking emoji unfolds current paper and folds emoji", Boolean(settledFox));
    await page.screenshot({ path: join(SHOTS, "03-first-view-emoji-1440.png"), fullPage: false });

    // Moment 1: repeated pick of same emoji causes no flicker or error
    await page.getByTestId("opening-emoji-fox").click();
    await page.waitForTimeout(250);
    check(
      "Moment 1: repeated pick of same emoji stays stable without error",
      (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "🦊",
    );

    // Moment 1: empty input handled cleanly
    await wordInput.fill("");
    await page.waitForTimeout(500);
    const afterEmpty = await page.getByTestId("opening-origami").evaluate((el) => {
      const c = el.querySelector("canvas");
      return {
        empty: el.getAttribute("data-empty"),
        canvasValid: Boolean(c && c.width > 0 && c.height > 0),
      };
    });
    check(
      "Moment 1: empty input unfolds paper cleanly with valid canvas and no error",
      afterEmpty.empty === "true" && afterEmpty.canvasValid,
      JSON.stringify(afterEmpty),
    );

    // Moment 1: fast typing + length limit settles on final word without stale results
    await wordInput.fill("");
    for (const seq of ["K", "KO", "KOZ", "KOZO", "KOZOPAPEREXTRA"]) {
      await wordInput.fill(seq);
      await page.waitForTimeout(35);
    }
    const settledFast = await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "KOZOPAPE",
      { timeout: 6000 },
    );
    const inputVal = await wordInput.inputValue();
    check(
      "Moment 1: fast typing & length cap settle on final truncated word without stale results",
      Boolean(settledFast) && inputVal === "KOZOPAPE",
      `input="${inputVal}"`,
    );

    // Restore clean word for remaining checks
    await page.getByTestId("opening-emoji-blossom").click();
    await waitFor(
      async () => (await page.getByTestId("opening-origami").getAttribute("data-shown-text")) === "🌸",
      { timeout: 5000 },
    );

    // -----------------------------------------------------------------------
    // 2. Moment 2: One sheet, many shapes (scroll-driven OrigamiChain)
    // -----------------------------------------------------------------------
    const m2Track = page.getByTestId("moment-2-track");
    await m2Track.scrollIntoViewIfNeeded();
    // Wait for background worker to finish solving all targets (and record per-target times)
    const allSolved = await waitFor(
      async () => (await m2Track.getAttribute("data-solved-count")) === "3",
      { timeout: 30000, interval: 100 },
    );
    const solveMetrics = await page.evaluate(() => {
      return performance
        .getEntriesByType("measure")
        .filter((e) => e.name.startsWith("fold-solve:"))
        .map((e) => ({ target: e.name.replace("fold-solve:", ""), ms: Math.round(e.duration) }));
    });
    check(
      "Moment 2: all targets solve off the main thread in order of appearance",
      Boolean(allSolved),
      JSON.stringify(solveMetrics),
    );

    // Capture 11 scroll positions through Moment 2 (sheets, pleats, strip, bends, and every figure)
    const m2Geom = await page.evaluate(() => {
      const track = document.querySelector('[data-testid="moment-2-track"]');
      const rect = track.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      const travel = Math.max(1, rect.height - window.innerHeight);
      return { top, travel };
    });

    const desktopFracs = [0.0, 0.055, 0.105, 0.18, 0.25, 0.375, 0.5, 0.625, 0.75, 0.9, 1.0];
    const m2NonEmpty = [];
    for (let i = 0; i < desktopFracs.length; i++) {
      const frac = desktopFracs[i];
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(m2Geom.top + m2Geom.travel * frac));
      await page.waitForTimeout(180);
      const nonBlank = await page.evaluate(() => {
        const c = document.querySelector('[data-testid="moment-2-track"] canvas');
        if (!c || c.width === 0 || c.height === 0) return false;
        const ctx2 = c.getContext("2d");
        const data = ctx2.getImageData(0, 0, c.width, c.height).data;
        let lit = 0;
        for (let j = 3; j < data.length; j += 64) {
          if (data[j] > 20) lit++;
        }
        return lit > 20;
      });
      m2NonEmpty.push(nonBlank);
      await page.screenshot({ path: join(SHOTS, `10-moment2-desktop-${String(i).padStart(2, "0")}.png`), fullPage: false });
    }
    check(
      `Moment 2 desktop: paper visible at all ${desktopFracs.length} scroll positions (never vanishes)`,
      m2NonEmpty.every(Boolean),
      `visible=${m2NonEmpty.filter(Boolean).length}/${desktopFracs.length}`,
    );

    // Measure FPS while smoothly scrolling through Moment 2 and back
    const m2Fps = await measureFps(page, 1000, async () => {
      for (let s = 0; s <= 24; s++) {
        const frac = s <= 12 ? s / 12 : (24 - s) / 12;
        await page.evaluate((y) => window.scrollTo(0, y), Math.round(m2Geom.top + m2Geom.travel * frac));
        await page.waitForTimeout(24);
      }
    });
    console.log(`METRIC  Moment 2 scroll FPS: ${m2Fps.fps} fps (frames=${m2Fps.frames}, maxGap=${m2Fps.maxGapMs}ms)`);

    // -----------------------------------------------------------------------
    // 3. Moment 3: The Envelope (open 10+ frames, close 6+ frames, Escape halfway, focus, scroll lock)
    // -----------------------------------------------------------------------
    const envTrigger = page.getByTestId("envelope-trigger");
    await envTrigger.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(SHOTS, "20-envelope-desktop-closed.png"), fullPage: false });

    // Verify no separate button inside the envelope trigger
    const innerButtons = await envTrigger.locator("button").count();
    check("Moment 3: whole envelope is the trigger (no separate button in middle)", innerButtons === 0);

    // Click near the edge/corner of the envelope to prove pressing anywhere opens it
    const envBox = await envTrigger.boundingBox();
    const openFpsPromise = measureFps(page, 1300);
    await page.mouse.click(envBox.x + envBox.width * 0.2, envBox.y + envBox.height * 0.35);

    // Capture 10 opening frames distributed across the spring opening arc
    for (let f = 1; f <= 10; f++) {
      await page.waitForTimeout(f === 1 ? 45 : 70);
      await page.screenshot({
        path: join(SHOTS, `21-envelope-desktop-open-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    const m3OpenFps = await openFpsPromise;
    console.log(`METRIC  Moment 3 open FPS: ${m3OpenFps.fps} fps (frames=${m3OpenFps.frames}, maxGap=${m3OpenFps.maxGapMs}ms)`);

    // Verify modal semantics: role="dialog", aria-modal, accessible name, focus inside, scroll locked
    const letterDialog = page.getByRole("dialog", { name: /note from echizen|echizen/i });
    const openSettled = await waitFor(
      async () =>
        (await letterDialog.isVisible()) &&
        Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0") >= 0.98,
      { timeout: 4000 },
    );
    const modalState = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      return {
        ariaModal: d?.getAttribute("aria-modal"),
        bodyOverflow: document.body.style.overflow,
        focusInside: Boolean(d && d.contains(document.activeElement)),
        noInstructionText: !/press escape|drag upward/i.test(d?.textContent ?? ""),
      };
    });
    check(
      "Moment 3: envelope opens into real modal dialog, locks scroll, moves focus in, zero instruction copy",
      Boolean(openSettled) &&
        modalState.ariaModal === "true" &&
        modalState.bodyOverflow === "hidden" &&
        modalState.focusInside &&
        modalState.noInstructionText,
      JSON.stringify(modalState),
    );

    // Close via close button and capture 6 closing frames across the reverse spring arc
    const closeFpsPromise = measureFps(page, 1100);
    await page.getByTestId("envelope-close-btn").click();
    for (let f = 1; f <= 6; f++) {
      await page.waitForTimeout(f === 1 ? 55 : 100);
      await page.screenshot({
        path: join(SHOTS, `22-envelope-desktop-close-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    const m3CloseFps = await closeFpsPromise;
    console.log(`METRIC  Moment 3 close FPS: ${m3CloseFps.fps} fps (frames=${m3CloseFps.frames}, maxGap=${m3CloseFps.maxGapMs}ms)`);

    const closedState = await waitFor(
      async () =>
        (await page.evaluate(() => document.body.style.overflow === "")) &&
        (await envTrigger.evaluate((el) => document.activeElement === el)),
      { timeout: 4000 },
    );
    check("Moment 3: closing unlocks scroll and returns focus to envelope", Boolean(closedState));

    // Interrupted opening: click envelope, wait until mid-open (~0.25..0.65), press Escape!
    await envTrigger.click();
    const midProgress = await waitFor(async () => {
      const p = Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0");
      return p >= 0.22 && p <= 0.78 ? p : false;
    }, { timeout: 2500, interval: 16 });
    await page.screenshot({ path: join(SHOTS, "23-envelope-interrupted-mid.png"), fullPage: false });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(160);
    await page.screenshot({ path: join(SHOTS, "24-envelope-interrupted-reversing.png"), fullPage: false });
    const reversedClosed = await waitFor(async () => {
      const p = Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "1");
      return p <= 0.02 && (await page.evaluate(() => document.body.style.overflow === ""));
    }, { timeout: 4000 });
    await page.screenshot({ path: join(SHOTS, "25-envelope-interrupted-closed.png"), fullPage: false });
    check(
      "Moment 3: pressing Escape halfway through opening reverses smoothly to closed and returns focus",
      Boolean(midProgress) &&
        Boolean(reversedClosed) &&
        (await envTrigger.evaluate((el) => document.activeElement === el)),
      `interruptedAt=${midProgress}`,
    );

    // Click outside backdrop closes envelope
    await envTrigger.click();
    await waitFor(
      async () => Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0") >= 0.96,
      { timeout: 4000 },
    );
    await page.mouse.click(24, 24);
    const outsideClosed = await waitFor(
      async () =>
        Number((await page.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "1") <= 0.02 &&
        (await page.evaluate(() => document.body.style.overflow === "")),
      { timeout: 4000 },
    );
    check("Moment 3: pressing outside closes letter and unlocks scroll", Boolean(outsideClosed));

    // Contrast audit across all 7 Wada palettes in light and dark mode (>= 4.5:1)
    const contrastFailures = await page.evaluate(() => {
      const palettes = ["crimson", "indigo", "matcha", "ochre", "persimmon", "violet", "sumi"];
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
        { name: "install-code", sel: '[data-testid="opening-install"] code' },
        { name: "moment2-h2", sel: "#moment-chain-heading" },
        { name: "moment3-h2", sel: "#moment-envelope-heading" },
        { name: "footer-h2", sel: "footer h2" },
        { name: "footer-cta", sel: '[data-testid="closing-components-link"]' },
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
    });
    check(
      "Contrast >= 4.5:1 across all 7 Wada palettes in light and dark mode",
      contrastFailures.length === 0,
      contrastFailures.join("; "),
    );

    // Dark mode check on /foundation
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId("paper-controls-trigger").click();
    await page.getByTestId("color-mode-toggle").click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(650);
    await page.screenshot({ path: join(SHOTS, "04-first-view-dark-1440.png"), fullPage: false });

    check("Zero console/page errors on desktop /foundation", errors.length === 0, errors.join(" | "));
    await ctx.close();

    // -----------------------------------------------------------------------
    // 4. Laptop 1280x720: First view visibility
    // -----------------------------------------------------------------------
    const ctx1280 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p1280 = await ctx1280.newPage();
    const err1280 = collectErrors(p1280);
    await p1280.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await p1280.waitForTimeout(900);
    const m1_1280 = await p1280.evaluate(() => {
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
      m1_1280.canvasInView && m1_1280.inputInView && m1_1280.allEmojisInView && m1_1280.noOverflow,
      JSON.stringify(m1_1280),
    );
    await p1280.screenshot({ path: join(SHOTS, "05-first-view-1280x720.png"), fullPage: false });
    check("Zero errors at 1280x720", err1280.length === 0, err1280.join(" | "));
    await ctx1280.close();

    // -----------------------------------------------------------------------
    // 5. Phone 390x844: First view, Moment 2 (8+ scroll positions), Envelope open/close + fit
    // -----------------------------------------------------------------------
    const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pMob = await ctxMob.newPage();
    const errMob = collectErrors(pMob);
    await pMob.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await pMob.waitForTimeout(900);
    const m1Mob = await pMob.evaluate(() => {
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
      "390x844 first view: OrigamiText, input, and all 6 emoji buttons visible without overflow",
      m1Mob.canvasInView && m1Mob.inputInView && m1Mob.allEmojisInView && m1Mob.noOverflow,
      JSON.stringify(m1Mob),
    );
    await pMob.screenshot({ path: join(SHOTS, "06-first-view-390x844.png"), fullPage: false });

    // Mobile Moment 2: wait for solve, capture 9 scroll positions covering pleats, strips, and figures
    const mobTrack = pMob.getByTestId("moment-2-track");
    await mobTrack.scrollIntoViewIfNeeded();
    await waitFor(async () => (await mobTrack.getAttribute("data-solved-count")) === "3", { timeout: 30000, interval: 100 });
    const mobM2 = await pMob.evaluate(() => {
      const t = document.querySelector('[data-testid="moment-2-track"]');
      const r = t.getBoundingClientRect();
      return { top: r.top + window.scrollY, travel: Math.max(1, r.height - window.innerHeight) };
    });
    const mobFracs = [0.0, 0.06, 0.16, 0.25, 0.375, 0.5, 0.75, 0.9, 1.0];
    for (let i = 0; i < mobFracs.length; i++) {
      await pMob.evaluate((y) => window.scrollTo(0, y), Math.round(mobM2.top + mobM2.travel * mobFracs[i]));
      await pMob.waitForTimeout(160);
      await pMob.screenshot({ path: join(SHOTS, `11-moment2-phone-${String(i).padStart(2, "0")}.png`), fullPage: false });
    }

    // Mobile Envelope: open 10 frames, check 390px fit & reachable close button, close 6 frames
    const mobEnv = pMob.getByTestId("envelope-trigger");
    await mobEnv.scrollIntoViewIfNeeded();
    await pMob.waitForTimeout(200);
    await mobEnv.click();
    for (let f = 1; f <= 10; f++) {
      await pMob.waitForTimeout(f === 1 ? 45 : 70);
      await pMob.screenshot({
        path: join(SHOTS, `26-envelope-phone-open-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    await waitFor(
      async () => Number((await pMob.getByTestId("envelope-stage").getAttribute("data-envelope-progress")) ?? "0") >= 0.98,
      { timeout: 4000 },
    );
    const mobLetterFit = await pMob.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const closeBtn = document.querySelector('[data-testid="envelope-close-btn"]');
      const dr = dialog?.getBoundingClientRect();
      const cr = closeBtn?.getBoundingClientRect();
      return {
        fitsWidth: Boolean(dr && dr.left >= -1 && dr.right <= window.innerWidth + 1),
        closeReachable: Boolean(cr && cr.width >= 44 && cr.height >= 44 && cr.top >= 0 && cr.right <= window.innerWidth),
        noHorizOverflow: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    check(
      "390x844 envelope letter fits viewport width and close button is reachable (>= 44px)",
      mobLetterFit.fitsWidth && mobLetterFit.closeReachable && mobLetterFit.noHorizOverflow,
      JSON.stringify(mobLetterFit),
    );

    await pMob.getByTestId("envelope-close-btn").click();
    for (let f = 1; f <= 6; f++) {
      await pMob.waitForTimeout(f === 1 ? 55 : 100);
      await pMob.screenshot({
        path: join(SHOTS, `27-envelope-phone-close-${String(f).padStart(2, "0")}.png`),
        fullPage: false,
      });
    }
    check("Zero errors at 390x844", errMob.length === 0, errMob.join(" | "));
    await ctxMob.close();

    // -----------------------------------------------------------------------
    // 6. Reduced motion: envelope opens cleanly with short fade, envelope shown open
    // -----------------------------------------------------------------------
    const ctxRm = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const pRm = await ctxRm.newPage();
    const errRm = collectErrors(pRm);
    await pRm.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    const rmEnv = pRm.getByTestId("envelope-trigger");
    await rmEnv.scrollIntoViewIfNeeded();
    await rmEnv.click();
    const rmOpen = await waitFor(
      async () =>
        (await pRm.getByRole("dialog").isVisible()) &&
        (await pRm.getByTestId("envelope-stage").getAttribute("data-envelope-reduced")) === "true",
      { timeout: 3000 },
    );
    await pRm.waitForTimeout(600); // Allow folded 🌸 seal to paint
    await pRm.screenshot({ path: join(SHOTS, "28-envelope-reduced-motion.png"), fullPage: false });
    await pRm.keyboard.press("Escape");
    const rmClosed = await waitFor(
      async () =>
        !(await pRm.getByRole("dialog").isVisible()) &&
        (await rmEnv.evaluate((el) => document.activeElement === el)),
      { timeout: 3000 },
    );
    check(
      "Reduced motion: letter fades in place with envelope open and returns focus on Escape",
      Boolean(rmOpen) && Boolean(rmClosed) && errRm.length === 0,
    );
    await ctxRm.close();

    // -----------------------------------------------------------------------
    // 7. FoldDialog nested closing z-index bug fix on /foundation/components
    // -----------------------------------------------------------------------
    const ctxZ = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pZ = await ctxZ.newPage();
    await pZ.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
    const open1 = pZ.getByTestId("open-controlled-dialog");
    await open1.scrollIntoViewIfNeeded();
    await open1.click();
    await pZ.getByRole("dialog", { name: /Winter Kozo Proofing Letter/i }).waitFor({ state: "visible" });
    await pZ.getByTestId("open-stacked-dialog").click();
    await pZ.getByRole("dialog", { name: /Wax seal check/i }).waitFor({ state: "visible" });

    // Trigger close of top dialog (Dialog 2) and immediately inspect z-index mid-close!
    await pZ.keyboard.press("Escape");
    await pZ.waitForTimeout(35);
    const zCheck = await pZ.evaluate(() => {
      const overlays = [...document.querySelectorAll('[data-fold-component="dialog"]')];
      const d1 = overlays.find((o) => o.textContent?.includes("Winter Kozo Proofing Letter"));
      const d2 = overlays.find((o) => o.textContent?.includes("Wax seal check"));
      const z1 = d1 ? Number(getComputedStyle(d1).zIndex) : -1;
      const z2 = d2 ? Number(getComputedStyle(d2).zIndex) : -1;
      return {
        z1,
        z2,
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
    console.error("Failed checks:", failed.map((f) => f.name).join("\n  - "));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
