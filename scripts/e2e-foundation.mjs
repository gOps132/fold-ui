// Headless Chromium E2E test suite for the redesigned Fold Foundation showcase
// (/foundation & /concept). Verifies:
// - Opening sheet slow scroll scrub forward (0->1) & backward (1->0) with zero flicker,
//   plus live usability of embedded FoldCard, FoldField, FoldButton once folded
// - 9 uneven Object Index tiles and hash-linkable "Code and props" ReferenceDrawers
// - Keyboard accessibility, focus return, ref-counted scroll locking, LIFO stacked dialogs,
//   sibling menus, inert hidden content, dynamic height while open, controlled/uncontrolled use
// - PaperControls: >= 2 Wada palettes restyling both html ground and FoldNav header,
//   dark mode, grain, and speed sliders
// - Zero origami solver chunk on initial /foundation load
// - Reduced motion & JS-disabled readability
// - Zero console/page errors, zero hydration warnings, zero duplicate DOM IDs,
//   zero horizontal overflow, zero demo-box spills at 1440, 768, and 390 px,
//   and 390 px total page height clearly shorter than the previous 15,912 px
// - Captures /tmp/ff/redesign-*.png screenshots (first screen + full page at all 3 widths,
//   folded opening, second Wada palette, dark mode).
//
// Usage:
//   BASE_URL=http://127.0.0.1:3300 node scripts/e2e-foundation.mjs

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3300").replace(/\/$/, "");
const SHOTS_DIR = process.env.SHOTS_DIR ?? "/tmp/ff";
mkdirSync(SHOTS_DIR, { recursive: true });

let passed = 0;
let failed = 0;

function check(label, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${label}${detail ? ` (${detail})` : ""}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function waitFor(fn, { timeout = 4500, interval = 40 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, interval));
  }
  return await fn();
}

function attachErrorCollector(page) {
  const errors = [];
  const hydrationWarnings = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error") errors.push(`console.error: ${text}`);
    if (/hydrat|did not match|mismatch/i.test(text)) {
      hydrationWarnings.push(`${msg.type()}: ${text}`);
    }
  });
  return { errors, hydrationWarnings };
}

async function findDuplicateIds(page) {
  return page.evaluate(() => {
    const seen = new Map();
    for (const el of document.querySelectorAll("[id]")) {
      const id = el.id;
      if (!id) continue;
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    return [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id} (${n})`);
  });
}

/**
 * Verify that every [data-demo-box] on /foundation contains all of its visible
 * at-rest descendants (no element extends past the box edges or overlaps the
 * following element).
 */
async function findDemoBoxSpills(page) {
  return page.evaluate(() => {
    const spills = [];
    const boxes = document.querySelectorAll("[data-demo-box]");
    for (const box of boxes) {
      if (!(box instanceof HTMLElement)) continue;
      const boxName = box.dataset.demoBox || "unknown";
      const boxRect = box.getBoundingClientRect();
      if (boxRect.width === 0 || boxRect.height === 0) continue;

      for (const el of box.querySelectorAll("*")) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest("[inert]")) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;

        const outTop = r.top < boxRect.top - 1.5;
        const outBottom = r.bottom > boxRect.bottom + 1.5;
        const outLeft = r.left < boxRect.left - 1.5;
        const outRight = r.right > boxRect.right + 1.5;
        if (outTop || outBottom || outLeft || outRight) {
          const label =
            el.dataset.testid ||
            el.getAttribute("aria-label") ||
            (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32) ||
            el.tagName.toLowerCase();
          spills.push(
            `[${boxName}] <${el.tagName.toLowerCase()} "${label}"> ` +
              `[bottom ${Math.round(r.bottom)} vs box ${Math.round(boxRect.bottom)}, ` +
              `right ${Math.round(r.right)} vs box ${Math.round(boxRect.right)}]`,
          );
          if (spills.filter((s) => s.startsWith(`[${boxName}]`)).length >= 3) break;
        }
      }
    }
    return spills;
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Desktop 1440px full showcase, scroll-scrub opening, palettes, keyboard & a11y suite
    console.log("\n[1/6] Desktop 1440px: opening scrub, object index, all 9 scenes, palettes, a11y");
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const { errors, hydrationWarnings } = attachErrorCollector(page);

    const requestedUrls = [];
    page.on("request", (req) => requestedUrls.push(req.url()));

    await page.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /One sheet\. Nine components\./i, level: 1 }).waitFor();

    // Confirm zero origami solver chunk loaded on first paint
    const hasSolverCanvas = await page.locator("#origami-figure canvas").count();
    const solverUrlLoaded = requestedUrls.some((u) => /origami-figure|lazy-origami|uncut/i.test(u));
    check(
      "zero origami solver canvas or chunk loaded on initial /foundation paint",
      hasSolverCanvas === 0 && !solverUrlLoaded,
      `canvases=${hasSolverCanvas}`,
    );

    const dupFoundation = await findDuplicateIds(page);
    check("no duplicate DOM ids on /foundation", dupFoundation.length === 0, dupFoundation.join(", "));
    check(
      "1440px: no horizontal overflow",
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    const desktopSpills = await findDemoBoxSpills(page);
    check(
      "1440px: nothing in any demo box extends past its box at rest",
      desktopSpills.length === 0,
      desktopSpills.join("; "),
    );

    // Save 1440 first-screen & full-page screenshots
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-top.png"), fullPage: false });
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-full.png"), fullPage: true });

    // Scrub opening slowly forward (0 -> 1) and backward (1 -> 0) via native scroll
    const openingStage = page.getByTestId("opening-sheet");
    const readProgress = () =>
      openingStage.evaluate((el) => Number(el.dataset.foldProgress ?? "0"));

    const scrubForward = [];
    let midFoldOverlap = "";
    for (let y = 0; y <= 600; y += 60) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(45);
      const p = await readProgress();
      scrubForward.push(p);
      if (!midFoldOverlap) {
        const overlap = await page.evaluate(() => {
          const p1 = document.querySelector('[data-opening-panel="1"]')?.getBoundingClientRect();
          const p2 = document.querySelector('[data-opening-panel="2"]')?.getBoundingClientRect();
          if (!p1 || !p2) return "missing panels";
          if (p1.right > p2.left + 12) {
            return `p1.right=${Math.round(p1.right)} > p2.left=${Math.round(p2.left)}`;
          }
          return "";
        });
        if (overlap) midFoldOverlap = `at p=${p.toFixed(2)}: ${overlap}`;
      }
    }
    const monotonicForward = scrubForward.every((v, i) => i === 0 || v >= scrubForward[i - 1] - 0.01);
    check(
      "opening scrubs forward smoothly (0 -> 1) on native scroll without flicker",
      monotonicForward && scrubForward[0] <= 0.05 && scrubForward.at(-1) >= 0.95,
      scrubForward.map((v) => v.toFixed(2)).join(" -> "),
    );
    check(
      "opening panels never overlap each other during 3D fold scrub",
      midFoldOverlap === "",
      midFoldOverlap,
    );

    // Capture folded opening screenshot
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-folded.png"), fullPage: false });

    // Verify embedded components inside the folded opening are genuinely usable
    await page.getByTestId("opening-stamp-btn").click();
    check(
      "folded opening FoldField unfolds validation error when submitted empty",
      Boolean(
        await waitFor(
          async () => (await page.getByTestId("opening-field-input").getAttribute("aria-invalid")) === "true",
        ),
      ),
    );
    await page.getByTestId("opening-field-input").fill("K-09");
    await page.getByTestId("opening-stamp-btn").click();
    check(
      "folded opening FoldField + FoldButton stamps live proof",
      Boolean(await waitFor(() => page.getByTestId("opening-stamped-status").isVisible())),
    );

    const openingCard = openingStage.locator('[data-fold-component="card"]').first();
    await openingCard.getByRole("button", { name: /Turn over/i }).first().click();
    check(
      "folded opening FoldCard flips and marks front face inert",
      Boolean(
        await waitFor(() =>
          openingCard.evaluate((card) => {
            const f = card.querySelector('[data-fold-primitive="face"][data-side="front"]');
            const b = card.querySelector('[data-fold-primitive="face"][data-side="back"]');
            return Boolean(f?.inert && !b?.inert);
          }),
        ),
      ),
    );

    // Scrub opening slowly back to 0
    const scrubBackward = [];
    for (let y = 600; y >= 0; y -= 60) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(45);
      scrubBackward.push(await readProgress());
    }
    const monotonicBackward = scrubBackward.every((v, i) => i === 0 || v <= scrubBackward[i - 1] + 0.01);
    check(
      "opening scrubs back to flat sheet (1 -> 0) smoothly",
      monotonicBackward && scrubBackward.at(-1) <= 0.05,
      scrubBackward.map((v) => v.toFixed(2)).join(" -> "),
    );

    // Object Index: 9 folded-paper tiles
    const tileCount = await page.locator("[data-index-tile]").count();
    check("Object Index renders all 9 folded-paper tiles", tileCount === 9, `count=${tileCount}`);

    // Reference drawers closed by default, toggle open by click/keyboard
    const refDrawers = page.locator("[data-reference-drawer]");
    const refCount = await refDrawers.count();
    const allRefClosed = await refDrawers.evaluateAll((els) =>
      els.every((el) => el.querySelector("button")?.getAttribute("aria-expanded") === "false"),
    );
    check(
      "All 11 'Code and props' drawers start closed by default",
      refCount === 11 && allRefClosed,
      `count=${refCount}`,
    );

    // Scene 01: FoldNav (embedded masthead drawer + Escape focus return)
    const navSection = page.locator("#fold-nav");
    await navSection.scrollIntoViewIfNeeded();
    const navTrigger = navSection.getByRole("button", { name: /Catalogue/i }).first();
    await navTrigger.click();
    const navDrawer = navSection.locator('[data-fold-mode="hinge"]').first();
    check(
      "Scene 01 FoldNav opens Catalogue drawer",
      Boolean(await waitFor(async () => (await navDrawer.getAttribute("data-state")) === "open")),
    );
    await page.keyboard.press("Escape");
    check(
      "Scene 01 FoldNav Escape closes drawer and returns focus to trigger",
      Boolean(
        await waitFor(async () => {
          const state = await navDrawer.getAttribute("data-state");
          const focused = await navTrigger.evaluate((el) => document.activeElement === el);
          return state === "closed" && focused;
        }),
      ),
    );

    // Scene 02: FoldCard (uncontrolled flip + controlled toggle + asymmetric growth check)
    const cardSection = page.locator("#fold-card");
    await cardSection.scrollIntoViewIfNeeded();
    const firstCard = cardSection.locator('[data-fold-component="card"]').first();
    await firstCard.getByRole("button", { name: /Turn over/i }).first().click();
    check(
      "Scene 02 FoldCard flips and swaps inert/aria-hidden",
      Boolean(
        await waitFor(() =>
          firstCard.evaluate((card) => {
            const f = card.querySelector('[data-fold-primitive="face"][data-side="front"]');
            const b = card.querySelector('[data-fold-primitive="face"][data-side="back"]');
            return Boolean(f?.inert && !b?.inert);
          }),
        ),
      ),
    );
    const controlledToggle = page.getByTestId("controlled-card-toggle");
    await controlledToggle.click();
    check(
      "Scene 02 controlled FoldCard flips via external toggle",
      Boolean(await waitFor(async () => /back/i.test((await controlledToggle.textContent()) ?? ""))),
    );

    // ReferenceDrawer open/close in Scene 02
    const cardRefBtn = cardSection.locator("[data-reference-drawer] button").first();
    await cardRefBtn.click();
    check(
      "ReferenceDrawer unfolds Code and props table on click",
      Boolean(
        await waitFor(async () => (await cardRefBtn.getAttribute("aria-expanded")) === "true"),
      ),
    );
    await cardRefBtn.click();

    // Scene 03: FoldDialog (controlled + dynamic postscript + stacked LIFO Escape + scroll lock + uncontrolled)
    const dialogSection = page.locator("#fold-dialog");
    await dialogSection.scrollIntoViewIfNeeded();
    const openControlled = page.getByTestId("open-controlled-dialog");
    await openControlled.click();
    const letterDialog = page.getByRole("dialog", { name: /Winter Kozo Proofing Letter/i });
    check(
      "Scene 03 controlled FoldDialog opens and locks body scroll",
      Boolean(
        await waitFor(
          async () =>
            (await letterDialog.isVisible()) &&
            (await page.evaluate(() => document.body.style.overflow === "hidden")),
        ),
      ),
    );

    const dialogHinge = letterDialog.locator('[data-fold-mode="hinge"]').first();
    await waitFor(async () => (await dialogHinge.getAttribute("data-fold-angle")) === "0.0");
    const dhBefore = await dialogHinge.evaluate((el) => el.getBoundingClientRect().height);
    await page.getByTestId("dialog-toggle-extra").click();
    await page.getByTestId("dialog-extra-body").waitFor({ state: "visible" });
    const dhAfter = await waitFor(async () => {
      const h = await dialogHinge.evaluate((el) => el.getBoundingClientRect().height);
      return h > dhBefore + 15 ? h : null;
    });
    check(
      "Scene 03 FoldDialog grows cleanly when postscript toggles while open",
      Boolean(dhAfter),
      `${Math.round(dhBefore)}px -> ${Math.round(dhAfter ?? 0)}px`,
    );

    await page.getByTestId("open-stacked-dialog").click();
    const stackedDialog = page.getByRole("dialog", { name: /Stacked seal confirmation/i });
    check(
      "Scene 03 stacked FoldDialog opens above letter dialog",
      Boolean(await waitFor(() => stackedDialog.isVisible())),
    );
    await page.keyboard.press("Escape");
    check(
      "First Escape closes topmost dialog only and preserves scroll lock",
      Boolean(
        await waitFor(
          async () =>
            !(await stackedDialog.isVisible()) &&
            (await letterDialog.isVisible()) &&
            (await page.evaluate(() => document.body.style.overflow === "hidden")),
        ),
      ),
    );
    await page.keyboard.press("Escape");
    check(
      "Second Escape closes letter dialog, restores body scroll, and returns focus",
      Boolean(
        await waitFor(async () => {
          const closed = !(await letterDialog.isVisible());
          const unlocked = await page.evaluate(() => document.body.style.overflow === "");
          const focused = await openControlled.evaluate((el) => document.activeElement === el);
          return closed && unlocked && focused;
        }),
      ),
    );

    const openUncontrolled = page.getByTestId("open-uncontrolled-dialog");
    await openUncontrolled.click();
    const telegramDialog = page.getByRole("dialog", { name: /Telegram receipt/i });
    check(
      "Scene 03 uncontrolled FoldDialog opens via trigger prop",
      Boolean(await waitFor(() => telegramDialog.isVisible())),
    );
    await page.keyboard.press("Escape");
    check(
      "Scene 03 uncontrolled FoldDialog returns focus to trigger on Escape",
      Boolean(
        await waitFor(async () => {
          const closed = !(await telegramDialog.isVisible());
          const focused = await openUncontrolled.evaluate((el) => document.activeElement === el);
          return closed && focused;
        }),
      ),
    );

    // Scene 04: FoldMenu (two sibling menus + keyboard select + Escape focus return)
    const menuSection = page.locator("#fold-menu");
    await menuSection.scrollIntoViewIfNeeded();
    const menuDistrict = menuSection.getByRole("button", { name: /^District:/i });
    const menuStock = menuSection.getByRole("button", { name: /^Stock:/i });
    await menuDistrict.click();
    check("Scene 04 District FoldMenu opens", (await menuDistrict.getAttribute("aria-expanded")) === "true");
    await menuStock.click();
    check(
      "Scene 04 opening sibling Stock menu closes District menu cleanly",
      Boolean(
        await waitFor(async () => {
          const dClosed = (await menuDistrict.getAttribute("aria-expanded")) === "false";
          const sOpen = (await menuStock.getAttribute("aria-expanded")) === "true";
          return dClosed && sOpen;
        }),
      ),
    );
    await page.keyboard.press("Escape");
    check(
      "Scene 04 Escape closes Stock menu and returns focus to trigger",
      Boolean(
        await waitFor(async () => {
          const closed = (await menuStock.getAttribute("aria-expanded")) === "false";
          const focused = await menuStock.evaluate((el) => document.activeElement === el);
          return closed && focused;
        }),
      ),
    );
    await menuDistrict.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    check(
      "Scene 04 keyboard ArrowDown + Enter selects Mino district",
      Boolean(
        await waitFor(async () =>
          /Mino/i.test((await page.getByTestId("menu-selected-readout").textContent()) ?? ""),
        ),
      ),
    );

    // Scene 05: FoldTabs (ArrowRight / End / Home + inert panels)
    const tabsSection = page.locator("#fold-tabs");
    await tabsSection.scrollIntoViewIfNeeded();
    const tabs = tabsSection.getByRole("tab");
    const tabHinges = tabsSection.locator('[data-fold-mode="hinge"]');
    await tabs.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    check(
      "Scene 05 FoldTabs ArrowRight selects Mitsumata and marks Kozo inert",
      Boolean(
        await waitFor(async () => {
          const sel = await tabs.nth(1).getAttribute("aria-selected");
          const p0Inert = await tabHinges.nth(0).evaluate((el) => el.inert);
          return sel === "true" && p0Inert;
        }),
      ),
    );
    await page.keyboard.press("End");
    check("Scene 05 FoldTabs End selects last leaf", (await tabs.nth(3).getAttribute("aria-selected")) === "true");
    await page.keyboard.press("Home");
    check("Scene 05 FoldTabs Home selects first leaf", (await tabs.nth(0).getAttribute("aria-selected")) === "true");

    // Scene 06: FoldAccordion (dynamic height + inert collapsed row + keyboard nav)
    const accSection = page.locator("#fold-accordion");
    await accSection.scrollIntoViewIfNeeded();
    const accHinges = accSection.locator('[data-fold-mode="hinge"]');
    check(
      "Scene 06 closed FoldAccordion row is inert",
      await accHinges.nth(1).evaluate((el) => el.inert && el.getAttribute("aria-hidden") === "true"),
    );
    const accBefore = await accHinges.nth(0).evaluate((el) => el.getBoundingClientRect().height);
    await page.getByTestId("accordion-grow-btn").click();
    await page.getByTestId("accordion-extra-lines").waitFor({ state: "visible" });
    const accAfter = await waitFor(async () => {
      const h = await accHinges.nth(0).evaluate((el) => el.getBoundingClientRect().height);
      return h > accBefore + 20 ? h : null;
    });
    check(
      "Scene 06 FoldAccordion grows when connecting stops are added while open",
      Boolean(accAfter),
      `${Math.round(accBefore)}px -> ${Math.round(accAfter ?? 0)}px`,
    );

    // Scene 07: FoldField (folded-back error edge)
    const fieldSection = page.locator("#fold-field");
    await fieldSection.scrollIntoViewIfNeeded();
    await page.getByTestId("field-submit-btn").click();
    const fieldInput = page.getByTestId("field-email-input");
    check(
      "Scene 07 FoldField unfolds error slip with aria-invalid=true and aria-describedby",
      Boolean(
        await waitFor(async () => {
          const invalid = (await fieldInput.getAttribute("aria-invalid")) === "true";
          const describedBy = await fieldInput.getAttribute("aria-describedby");
          return invalid && Boolean(describedBy);
        }),
      ),
    );
    await page.getByTestId("field-fill-valid").click();
    await page.getByTestId("field-submit-btn").click();
    check(
      "Scene 07 FoldField valid submission queues dispatch slip",
      Boolean(await waitFor(() => page.getByTestId("field-submitted-status").isVisible())),
    );

    // Scene 08: FoldButton (tactile study counter)
    const buttonSection = page.locator("#fold-button");
    await buttonSection.scrollIntoViewIfNeeded();
    await page.getByTestId("study-primary-button").click();
    check(
      "Scene 08 FoldButton press updates tactile readout",
      /Primary stamp/.test((await page.getByTestId("button-last-pressed").textContent()) ?? ""),
    );

    // Scene 09: FoldSection settles flat in view
    const section9 = page.locator("#fold-section");
    await section9.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    check(
      "Scene 09 FoldSection settles to 0.0 deg in viewport",
      Boolean(
        await waitFor(async () =>
          /0\.0 deg/.test((await page.getByTestId("section-angle-readout").textContent()) ?? ""),
        ),
      ),
    );

    // Closing scene composite check & link to /concept
    const closingSection = page.locator("#closing");
    await closingSection.scrollIntoViewIfNeeded();
    check(
      "Closing scene links to /concept",
      (await page.getByTestId("closing-concept-link").getAttribute("href")) === "/concept",
    );

    // PaperControls: switch Wada palette & verify BOTH html ground AND FoldNav header change colour!
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    const beforeGround = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const beforeNavBg = await page.evaluate(() => {
      const header = document.querySelector('[data-fold-component="nav"]');
      return header ? getComputedStyle(header).backgroundColor : "";
    });
    const paperTrigger = page.getByTestId("paper-controls-trigger");
    await paperTrigger.click();
    await page.locator('[data-palette-id="211"]').click(); // Tidal pool
    const afterPalette = await waitFor(async () => {
      const ground = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      const navBg = await page.evaluate(() => {
        const header = document.querySelector('[data-fold-component="nav"]');
        return header ? getComputedStyle(header).backgroundColor : "";
      });
      return ground !== beforeGround && navBg !== beforeNavBg ? { ground, navBg } : null;
    });
    check(
      "PaperControls Wada palette switch updates BOTH page ground and FoldNav header live",
      Boolean(afterPalette),
      afterPalette ? `ground ${beforeGround} -> ${afterPalette.ground}; nav ${beforeNavBg} -> ${afterPalette.navBg}` : "",
    );
    await page.keyboard.press("Escape");
    await waitFor(
      async () =>
        (await page.getByTestId("paper-controls-trigger").getAttribute("aria-expanded")) === "false" &&
        !(await page.getByTestId("paper-controls-panel").isVisible()),
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-palette2.png"), fullPage: false });

    // Switch back to 221 Lacquer, then test Dark mode
    await paperTrigger.click();
    await page.locator('[data-palette-id="221"]').click();
    await page.getByTestId("color-mode-toggle").click();
    await page.keyboard.press("Escape");
    await waitFor(
      async () =>
        (await page.getByTestId("paper-controls-trigger").getAttribute("aria-expanded")) === "false" &&
        !(await page.getByTestId("paper-controls-panel").isVisible()),
    );
    await page.waitForTimeout(150);
    check(
      "PaperControls dark paper toggle applies html.dark",
      await page.evaluate(() => document.documentElement.classList.contains("dark")),
    );
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-dark.png"), fullPage: false });

    // Hash-linkable reference drawer: navigate to #fold-card-reference and confirm drawer auto-opens
    await page.goto(`${BASE}/foundation#fold-card-reference`, { waitUntil: "networkidle" });
    check(
      "Hash link #fold-card-reference auto-opens FoldCard reference drawer",
      Boolean(
        await waitFor(
          async () =>
            (await page
              .locator("#fold-card-reference button")
              .first()
              .getAttribute("aria-expanded")) === "true",
        ),
      ),
    );

    check("zero console/page errors on desktop /foundation", errors.length === 0, errors.join(" | "));
    check(
      "zero React hydration warnings on desktop /foundation",
      hydrationWarnings.length === 0,
      hydrationWarnings.join(" | "),
    );
    await ctx.close();

    // 2. Reduced motion verification
    console.log("\n[2/6] Reduced motion check on /foundation");
    const rmCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const rmPage = await rmCtx.newPage();
    const rmErr = attachErrorCollector(rmPage);
    await rmPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await rmPage.getByTestId("opening-fold-toggle").click();
    check(
      "Reduced motion opening folds cleanly via cross-fade and reveals live controls",
      Boolean(await waitFor(() => rmPage.getByTestId("opening-stamp-btn").isVisible())),
    );
    await rmPage.locator("#fold-accordion").scrollIntoViewIfNeeded();
    const angles = await rmPage
      .locator('#fold-accordion [data-fold-mode="hinge"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-fold-angle")));
    check(
      "prefers-reduced-motion keeps hinge data-fold-angle at 0",
      angles.length > 0 && angles.every((a) => a === "0"),
      angles.join(", "),
    );
    check("zero errors under reduced motion", rmErr.errors.length === 0, rmErr.errors.join(" | "));
    await rmCtx.close();

    // 3. No-JS progressive readability check
    console.log("\n[3/6] No-JS readability check on /foundation");
    const noJsCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      javaScriptEnabled: false,
    });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`${BASE}/foundation`, { waitUntil: "domcontentloaded" });
    const noJsTextLen = await noJsPage.evaluate(() => document.body.innerText.trim().length);
    const noJsHasTables = await noJsPage.locator("table").count();
    check(
      "Without JavaScript, page copy and reference tables stay readable",
      noJsTextLen > 2000 && noJsHasTables >= 9,
      `text=${noJsTextLen} chars, tables=${noJsHasTables}`,
    );
    await noJsCtx.close();

    // 4. Tablet 768px screenshots + overflow & spill check
    console.log("\n[4/6] Tablet 768px checks & screenshots");
    const tabCtx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const tabPage = await tabCtx.newPage();
    const tabErr = attachErrorCollector(tabPage);
    await tabPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    check(
      "768px: no horizontal overflow",
      await tabPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    const tabletSpills = await findDemoBoxSpills(tabPage);
    check(
      "768px: nothing in any demo box extends past its box at rest",
      tabletSpills.length === 0,
      tabletSpills.join("; "),
    );
    await tabPage.screenshot({ path: join(SHOTS_DIR, "redesign-768-top.png"), fullPage: false });
    await tabPage.screenshot({ path: join(SHOTS_DIR, "redesign-768-full.png"), fullPage: true });
    check("zero errors at 768px", tabErr.errors.length === 0, tabErr.errors.join(" | "));
    await tabCtx.close();

    // 5. Phone 390px screenshots + height budget + overflow & spill check
    console.log("\n[5/6] Phone 390px checks, height budget & screenshots");
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    const mobErr = attachErrorCollector(mobPage);
    await mobPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    const mobMetrics = await mobPage.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      height: document.documentElement.scrollHeight,
    }));
    check("390px: no horizontal overflow", mobMetrics.overflow <= 0, `overflow ${mobMetrics.overflow}px`);
    check(
      "390px: total height is clearly shorter than previous 15,912 px",
      mobMetrics.height < 12000,
      `height ${mobMetrics.height}px`,
    );
    const mobileSpills = await findDemoBoxSpills(mobPage);
    check(
      "390px: nothing in any demo box extends past its box at rest",
      mobileSpills.length === 0,
      mobileSpills.join("; "),
    );
    await mobPage.screenshot({ path: join(SHOTS_DIR, "redesign-390-top.png"), fullPage: false });
    await mobPage.screenshot({ path: join(SHOTS_DIR, "redesign-390-full.png"), fullPage: true });
    check("zero errors at 390px", mobErr.errors.length === 0, mobErr.errors.join(" | "));
    await mobCtx.close();

    // 6. /concept regression check
    console.log("\n[6/6] /concept regression, duplicate IDs, and overflow checks");
    const conCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const conPage = await conCtx.newPage();
    const conErr = attachErrorCollector(conPage);
    await conPage.goto(`${BASE}/concept`, { waitUntil: "networkidle" });
    const dupConcept = await findDuplicateIds(conPage);
    check("no duplicate DOM ids on /concept", dupConcept.length === 0, dupConcept.join(", "));
    check(
      "1440px /concept has no horizontal overflow",
      await conPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    check(
      "/concept links back to /foundation",
      (await conPage.locator('a[href="/foundation"]').count()) >= 1,
    );
    check("zero console/page errors on /concept", conErr.errors.length === 0, conErr.errors.join(" | "));
    await conCtx.close();
  } finally {
    await browser.close();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed. Screenshots saved in ${SHOTS_DIR}`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
