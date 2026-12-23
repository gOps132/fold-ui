// Headless Chromium E2E test suite for Fold Foundation (/foundation & /concept).
// Tests keyboard accessibility, focus return, ref-counted scroll locking,
// LIFO stacked dialogs, sibling menus, inert hidden content, dynamic height
// changes while open, controlled/uncontrolled usage, unmount cleanup, reduced
// motion, hydration hygiene, duplicate IDs, responsive widths, and captures
// screenshots in /tmp/fold-foundation-shots/ for visual review.
//
// Usage:
//   BASE_URL=http://127.0.0.1:3300 node scripts/e2e-foundation.mjs

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3300").replace(/\/$/, "");
const SHOTS_DIR = process.env.SHOTS_DIR ?? "/tmp/fold-foundation-shots";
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

async function waitFor(fn, { timeout = 4000, interval = 40 } = {}) {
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
 * Verify that every component demo box on /foundation contains all of its
 * visible at-rest descendants (no element extends past the box edges and
 * nothing spills over the following props table).
 */
async function findDemoBoxSpills(page) {
  return page.evaluate(() => {
    const spills = [];
    const sections = document.querySelectorAll("section[id]");
    for (const section of sections) {
      const tableRegion = section.querySelector('div[role="region"]:has(table)');
      const box =
        section.querySelector("[data-demo-box]") ??
        (tableRegion ? tableRegion.previousElementSibling : null);
      if (!(box instanceof HTMLElement)) continue;

      const boxRect = box.getBoundingClientRect();
      if (boxRect.width === 0 || boxRect.height === 0) continue;

      if (tableRegion instanceof HTMLElement) {
        const tableRect = tableRegion.getBoundingClientRect();
        if (boxRect.bottom > tableRect.top + 1) {
          spills.push(
            `#${section.id}: demo box bottom (${Math.round(boxRect.bottom)}) overlaps props table top (${Math.round(tableRect.top)})`,
          );
        }
      }

      for (const el of box.querySelectorAll("*")) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest("[inert]")) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;

        const outTop = r.top < boxRect.top - 1;
        const outBottom = r.bottom > boxRect.bottom + 1;
        const outLeft = r.left < boxRect.left - 1;
        const outRight = r.right > boxRect.right + 1;
        if (outTop || outBottom || outLeft || outRight) {
          const label =
            el.dataset.testid ||
            el.getAttribute("aria-label") ||
            (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32) ||
            el.tagName.toLowerCase();
          spills.push(
            `#${section.id} <${el.tagName.toLowerCase()} "${label}"> ` +
              `[bottom ${Math.round(r.bottom)} > box ${Math.round(boxRect.bottom)}, ` +
              `right ${Math.round(r.right)} vs box ${Math.round(boxRect.right)}]`,
          );
          // Cap per-section spam while still naming the offending elements
          if (spills.filter((s) => s.startsWith(`#${section.id} `)).length >= 3) break;
        }
      }
    }
    return spills;
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Desktop 1440px interactive & accessibility suite on /foundation
    console.log("\n[1/5] Desktop /foundation interactions, focus, stacking, inert, dynamic height");
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const { errors, hydrationWarnings } = attachErrorCollector(page);

    await page.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Fold Foundation", level: 1 }).waitFor();

    const dupFoundation = await findDuplicateIds(page);
    check("no duplicate DOM ids on /foundation", dupFoundation.length === 0, dupFoundation.join(", "));
    check(
      "desktop 1440px has no horizontal overflow on /foundation",
      (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)),
    );
    const desktopSpills = await findDemoBoxSpills(page);
    check(
      "1440px: nothing in any demo box extends past its box at rest",
      desktopSpills.length === 0,
      desktopSpills.join("; "),
    );

    // Screenshot 1440 light
    await page.screenshot({ path: join(SHOTS_DIR, "foundation-1440-light.png"), fullPage: false });

    // FoldNav: open drawer & Escape returns focus to trigger
    const navSection = page.locator("#fold-nav");
    await navSection.scrollIntoViewIfNeeded();
    const navTrigger = navSection.getByRole("button", { name: /Index/i }).first();
    await navTrigger.click();
    const navDrawer = navSection.locator('[data-fold-mode="hinge"]').first();
    check(
      "FoldNav opens drawer on click",
      Boolean(await waitFor(async () => (await navDrawer.getAttribute("data-state")) === "open")),
    );
    await page.keyboard.press("Escape");
    check(
      "FoldNav closes on Escape and returns focus to trigger",
      Boolean(
        await waitFor(async () => {
          const state = await navDrawer.getAttribute("data-state");
          const focused = await navTrigger.evaluate((el) => document.activeElement === el);
          return state === "closed" && focused;
        }),
      ),
    );

    // FoldCard: uncontrolled flip + inert swap & controlled external toggle
    const cardSection = page.locator("#fold-card");
    await cardSection.scrollIntoViewIfNeeded();
    await cardSection.screenshot({ path: join(SHOTS_DIR, "foundation-card-1440.png") });
    const firstCard = cardSection.locator('[data-fold-component="card"]').first();
    const frontFace = firstCard.locator('[data-fold-primitive="face"][data-side="front"]');
    const backFace = firstCard.locator('[data-fold-primitive="face"][data-side="back"]');
    check(
      "FoldCard starts with back face inert + aria-hidden=true",
      (await backFace.evaluate((el) => el.inert && el.getAttribute("aria-hidden") === "true")) &&
        (await frontFace.evaluate((el) => !el.inert && el.getAttribute("aria-hidden") === null)),
    );
    await firstCard.getByRole("button", { name: /Turn over/i }).first().click();
    check(
      "FoldCard flips to back and swaps inert/aria-hidden",
      Boolean(
        await waitFor(async () =>
          firstCard.evaluate((card) => {
            const f = card.querySelector('[data-fold-primitive="face"][data-side="front"]');
            const b = card.querySelector('[data-fold-primitive="face"][data-side="back"]');
            return Boolean(
              f?.inert &&
                !b?.inert &&
                f.getAttribute("aria-hidden") === "true" &&
                b.getAttribute("aria-hidden") === null,
            );
          }),
        ),
      ),
    );

    const controlledToggle = page.getByTestId("controlled-card-toggle");
    await controlledToggle.click();
    check(
      "Controlled FoldCard flips via external state toggle",
      Boolean(await waitFor(async () => /back/i.test((await controlledToggle.textContent()) ?? ""))),
    );

    // Wait for the 180deg turn spring to settle so 3D perspective projection is flat before measuring.
    await waitFor(async () =>
      cardSection.evaluate(() => {
        const card = document.querySelectorAll('#fold-card [data-fold-component="card"]')[1];
        const leaf = card?.querySelector(".fold-turn-leaf");
        const back = card?.querySelector('[data-fold-primitive="face"][data-side="back"]');
        return Boolean(
          leaf instanceof HTMLElement &&
            back?.getAttribute("data-active") === "true" &&
            leaf.style.willChange === "",
        );
      }),
    );

    // FoldCard asymmetric height check: taller back face & taller front face must grow the card
    // and never spill past the demo box or cover the following button / props table.
    const asymmetricResult = await cardSection.evaluate(() => {
      const controlledCard = document.querySelectorAll('#fold-card [data-fold-component="card"]')[1];
      const toggleBtn = document.querySelector('[data-testid="controlled-card-toggle"]');
      const tableRegion = document.querySelector('#fold-card div[role="region"]:has(table)');
      const demoBox = tableRegion?.previousElementSibling;
      if (
        !(controlledCard instanceof HTMLElement) ||
        !(toggleBtn instanceof HTMLElement) ||
        !(demoBox instanceof HTMLElement) ||
        !(tableRegion instanceof HTMLElement)
      ) {
        return { ok: false, detail: "missing FoldCard test elements" };
      }

      const frontBody = controlledCard.querySelector('[data-fold-primitive="face"][data-side="front"] [data-fold-primitive="sheet"] > div');
      const backBody = controlledCard.querySelector('[data-fold-primitive="face"][data-side="back"] [data-fold-primitive="sheet"] > div');
      if (!(frontBody instanceof HTMLElement) || !(backBody instanceof HTMLElement)) {
        return { ok: false, detail: "missing face sheet bodies" };
      }

      const checkNoOverlap = (label) => {
        const cardR = controlledCard.getBoundingClientRect();
        const frontSheetR = controlledCard
          .querySelector('[data-fold-primitive="face"][data-side="front"] [data-fold-primitive="sheet"]')
          .getBoundingClientRect();
        const backSheetR = controlledCard
          .querySelector('[data-fold-primitive="face"][data-side="back"] [data-fold-primitive="sheet"]')
          .getBoundingClientRect();
        const btnR = toggleBtn.getBoundingClientRect();
        const boxR = demoBox.getBoundingClientRect();
        const tblR = tableRegion.getBoundingClientRect();
        const issues = [];
        if (frontSheetR.bottom > cardR.bottom + 1) {
          issues.push(`${label}: front sheet (${Math.round(frontSheetR.bottom)}) > card (${Math.round(cardR.bottom)})`);
        }
        if (backSheetR.bottom > cardR.bottom + 1) {
          issues.push(`${label}: back sheet (${Math.round(backSheetR.bottom)}) > card (${Math.round(cardR.bottom)})`);
        }
        if (cardR.bottom > btnR.top + 1) {
          issues.push(`${label}: card (${Math.round(cardR.bottom)}) overlaps button (${Math.round(btnR.top)})`);
        }
        if (btnR.bottom > boxR.bottom + 1) {
          issues.push(`${label}: button (${Math.round(btnR.bottom)}) > box (${Math.round(boxR.bottom)})`);
        }
        if (btnR.bottom > tblR.top + 1) {
          issues.push(`${label}: button (${Math.round(btnR.bottom)}) overlaps table (${Math.round(tblR.top)})`);
        }
        return issues;
      };

      const issues = [];
      const baseHeight = controlledCard.getBoundingClientRect().height;

      // 1) Make back face much taller than front face
      const backSpacer = document.createElement("div");
      backSpacer.style.height = "260px";
      backBody.appendChild(backSpacer);
      const tallBackHeight = controlledCard.getBoundingClientRect().height;
      if (tallBackHeight < baseHeight + 120) {
        issues.push(`tall-back did not grow card (${Math.round(baseHeight)}px -> ${Math.round(tallBackHeight)}px)`);
      }
      issues.push(...checkNoOverlap("tall-back"));
      backSpacer.remove();

      // 2) Make front face much taller than back face
      const frontSpacer = document.createElement("div");
      frontSpacer.style.height = "260px";
      frontBody.appendChild(frontSpacer);
      const tallFrontHeight = controlledCard.getBoundingClientRect().height;
      if (tallFrontHeight < baseHeight + 120) {
        issues.push(`tall-front did not grow card (${Math.round(baseHeight)}px -> ${Math.round(tallFrontHeight)}px)`);
      }
      issues.push(...checkNoOverlap("tall-front"));
      frontSpacer.remove();

      return {
        ok: issues.length === 0,
        detail:
          issues.length === 0
            ? `base ${Math.round(baseHeight)}px, tall-back ${Math.round(tallBackHeight)}px, tall-front ${Math.round(tallFrontHeight)}px`
            : issues.join("; "),
      };
    });
    check(
      "FoldCard grows to fit taller front or back face without covering sibling or props table",
      asymmetricResult.ok,
      asymmetricResult.detail,
    );

    // FoldDialog: two stacked dialogs, ref-counted scroll lock, LIFO Escape, dynamic height, focus return
    const dialogSection = page.locator("#fold-dialog");
    await dialogSection.scrollIntoViewIfNeeded();
    const openDialog1 = page.getByTestId("open-dialog-1");
    await openDialog1.click();
    const dialog1 = page.getByRole("dialog", { name: "Specimen press sheet" });
    check("Dialog 1 opens", Boolean(await waitFor(() => dialog1.isVisible())));
    check(
      "Dialog 1 locks body scroll",
      (await page.evaluate(() => document.body.style.overflow)) === "hidden",
    );

    // Dynamic height inside open dialog (wait for open fold to settle first)
    const dialogHinge = dialog1.locator('[data-fold-mode="hinge"]').first();
    await waitFor(async () => (await dialogHinge.getAttribute("data-fold-angle")) === "0.0");
    const heightBeforeDialog = await dialogHinge.evaluate((el) => el.getBoundingClientRect().height);
    await page.getByTestId("dialog-toggle-height").click();
    await page.getByTestId("dialog-dynamic-block").waitFor({ state: "visible" });
    const heightAfterDialog = await waitFor(async () => {
      const h = await dialogHinge.evaluate((el) => el.getBoundingClientRect().height);
      return h > heightBeforeDialog + 15 ? h : null;
    });
    check(
      "FoldDialog grows smoothly when content height changes while open",
      Boolean(heightAfterDialog),
      `${Math.round(heightBeforeDialog)}px -> ${Math.round(heightAfterDialog ?? 0)}px`,
    );

    // Tab focus trap inside Dialog 1
    await page.keyboard.press("Tab");
    const focusInsideDialog1 = await dialog1.evaluate((el) => el.contains(document.activeElement));
    check("Tab keeps focus trapped inside FoldDialog", focusInsideDialog1);

    // Open stacked Dialog 2
    await page.getByTestId("open-dialog-2").click();
    const dialog2 = page.getByRole("dialog", { name: "Stacked confirmation" });
    check("Stacked Dialog 2 opens over Dialog 1", Boolean(await waitFor(() => dialog2.isVisible())));
    check(
      "Body scroll remains locked with 2 dialogs open",
      (await page.evaluate(() => document.body.style.overflow)) === "hidden",
    );

    // First Escape closes Dialog 2 ONLY, keeping Dialog 1 open and scroll locked
    await page.keyboard.press("Escape");
    check(
      "First Escape closes topmost Dialog 2 while keeping Dialog 1 open",
      Boolean(
        await waitFor(async () => !(await dialog2.isVisible()) && (await dialog1.isVisible())),
      ),
    );
    check(
      "Body scroll stays locked while Dialog 1 is still open",
      (await page.evaluate(() => document.body.style.overflow)) === "hidden",
    );

    // Second Escape closes Dialog 1, restores body scroll, returns focus to trigger
    await page.keyboard.press("Escape");
    check(
      "Second Escape closes Dialog 1, unlocks body scroll, and returns focus to trigger",
      Boolean(
        await waitFor(async () => {
          const closed = !(await dialog1.isVisible());
          const unlocked = await page.evaluate(() => document.body.style.overflow === "");
          const focused = await openDialog1.evaluate((el) => document.activeElement === el);
          return closed && unlocked && focused;
        }),
      ),
    );

    // Uncontrolled dialog focus return
    const openUncontrolled = page.getByTestId("open-dialog-uncontrolled");
    await openUncontrolled.click();
    const uncontrolledDialog = page.getByRole("dialog", { name: "Quick paper note" });
    check(
      "Uncontrolled FoldDialog opens via trigger prop",
      Boolean(await waitFor(() => uncontrolledDialog.isVisible())),
    );
    await page.keyboard.press("Escape");
    check(
      "Uncontrolled FoldDialog returns focus to trigger on Escape",
      Boolean(
        await waitFor(async () => {
          const closed = !(await uncontrolledDialog.isVisible());
          const focused = await openUncontrolled.evaluate((el) => document.activeElement === el);
          return closed && focused;
        }),
      ),
    );

    // FoldAccordion: dynamic height while open, inert closed panels, Arrow/Home/End keyboard nav
    const accSection = page.locator("#fold-accordion");
    await accSection.scrollIntoViewIfNeeded();
    const accHinges = accSection.locator('[data-fold-mode="hinge"]');
    check(
      "Closed FoldAccordion panels are marked inert + aria-hidden=true",
      await accHinges.nth(1).evaluate((el) => el.inert && el.getAttribute("aria-hidden") === "true"),
    );

    const accHeightBefore = await accHinges.nth(0).evaluate((el) => el.getBoundingClientRect().height);
    await page.getByTestId("accordion-toggle-extra").click();
    await page.getByTestId("accordion-extra-content").waitFor({ state: "visible" });
    const accHeightAfter = await waitFor(async () => {
      const h = await accHinges.nth(0).evaluate((el) => el.getBoundingClientRect().height);
      return h > accHeightBefore + 25 ? h : null;
    });
    check(
      "FoldAccordion grows smoothly when content changes while open",
      Boolean(accHeightAfter),
      `${Math.round(accHeightBefore)}px -> ${Math.round(accHeightAfter ?? 0)}px`,
    );

    const accButtons = accSection.locator('[data-fold-component="accordion"] h3 button');
    await accButtons.nth(0).focus();
    await page.keyboard.press("ArrowDown");
    const onSecond = await accButtons.nth(1).evaluate((el) => document.activeElement === el);
    await page.keyboard.press("End");
    const onLast = await accButtons.nth(2).evaluate((el) => document.activeElement === el);
    await page.keyboard.press("Home");
    const onFirst = await accButtons.nth(0).evaluate((el) => document.activeElement === el);
    check("FoldAccordion supports ArrowDown, End, Home keyboard navigation", onSecond && onLast && onFirst);

    // FoldTabs: ArrowRight/Left/Home/End + inert inactive panels
    const tabsSection = page.locator("#fold-tabs");
    await tabsSection.scrollIntoViewIfNeeded();
    const tabs = tabsSection.getByRole("tab");
    const tabHinges = tabsSection.locator('[data-fold-mode="hinge"]');
    await tabs.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    check(
      "FoldTabs ArrowRight activates tab 2 and marks tab 1 panel inert",
      Boolean(
        await waitFor(async () => {
          const sel = await tabs.nth(1).getAttribute("aria-selected");
          const p0Inert = await tabHinges
            .nth(0)
            .evaluate((el) => el.inert && el.getAttribute("aria-hidden") === "true");
          const p1Active = await tabHinges
            .nth(1)
            .evaluate((el) => !el.inert && el.getAttribute("aria-hidden") === null);
          return sel === "true" && p0Inert && p1Active;
        }),
      ),
    );
    await page.keyboard.press("End");
    check("FoldTabs End selects last tab", (await tabs.nth(2).getAttribute("aria-selected")) === "true");
    await page.keyboard.press("Home");
    check("FoldTabs Home selects first tab", (await tabs.nth(0).getAttribute("aria-selected")) === "true");

    // FoldMenu: two menus on one page, keyboard nav, Escape focus return
    const menuSection = page.locator("#fold-menu");
    await menuSection.scrollIntoViewIfNeeded();
    const menuBtnA = menuSection.getByRole("button", { name: "Paper weight" });
    const menuBtnB = menuSection.getByRole("button", { name: "Export sheet" });
    await menuBtnA.click();
    check("Menu A opens", (await menuBtnA.getAttribute("aria-expanded")) === "true");

    // Clicking Menu B while Menu A is open closes Menu A and opens Menu B without stealing focus back to Menu A
    await menuBtnB.click();
    check(
      "Opening Menu B closes Menu A cleanly without stealing focus back to Menu A",
      Boolean(
        await waitFor(async () => {
          const aClosed = (await menuBtnA.getAttribute("aria-expanded")) === "false";
          const bOpen = (await menuBtnB.getAttribute("aria-expanded")) === "true";
          const aFocused = await menuBtnA.evaluate((el) => document.activeElement === el);
          return aClosed && bOpen && !aFocused;
        }),
      ),
    );
    await page.keyboard.press("Escape");
    check(
      "Escape closes Menu B and returns focus to Menu B trigger",
      Boolean(
        await waitFor(async () => {
          const bClosed = (await menuBtnB.getAttribute("aria-expanded")) === "false";
          const bFocused = await menuBtnB.evaluate((el) => document.activeElement === el);
          return bClosed && bFocused;
        }),
      ),
    );

    // Keyboard select inside Menu A
    await menuBtnA.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    check(
      "Menu A keyboard ArrowDown + Enter selects item and returns focus",
      Boolean(
        await waitFor(async () => {
          const readout = (await page.getByTestId("menu-selection-readout").textContent()) ?? "";
          const closed = (await menuBtnA.getAttribute("aria-expanded")) === "false";
          const focused = await menuBtnA.evaluate((el) => document.activeElement === el);
          return readout.includes("90 gsm storm stock") && closed && focused;
        }),
      ),
    );

    // FoldField: error slip unfolds with aria-invalid and aria-describedby
    const fieldSection = page.locator("#fold-field");
    await fieldSection.scrollIntoViewIfNeeded();
    await page.getByTestId("field-validate-btn").click();
    const emailInput = fieldSection.locator('input[type="email"]');
    check(
      "FoldField unfolds error with aria-invalid=true and wired aria-describedby",
      Boolean(
        await waitFor(async () => {
          const invalid = (await emailInput.getAttribute("aria-invalid")) === "true";
          const describedBy = await emailInput.getAttribute("aria-describedby");
          if (!invalid || !describedBy) return false;
          return fieldSection.evaluate((sec, ids) => {
            return ids
              .split(/\s+/)
              .some((id) => /Enter an address/i.test(sec.ownerDocument.getElementById(id)?.textContent ?? ""));
          }, describedBy);
        }),
      ),
    );

    // Dark mode screenshot at 1440px
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId("color-mode-toggle").click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(SHOTS_DIR, "foundation-1440-dark.png"), fullPage: false });

    // Unmount mid-fold cleanup: open Dialog 1 then immediately navigate away to /
    await dialogSection.scrollIntoViewIfNeeded();
    await openDialog1.click();
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    check(
      "Navigating away mid-dialog releases body scroll lock with zero errors",
      (await page.evaluate(() => document.body.style.overflow === "")) && errors.length === 0,
    );

    check("zero console/page errors on /foundation", errors.length === 0, errors.join(" | "));
    check(
      "zero React hydration warnings on /foundation",
      hydrationWarnings.length === 0,
      hydrationWarnings.join(" | "),
    );
    await ctx.close();

    // 2. Reduced motion verification
    console.log("\n[2/5] Reduced motion check on /foundation");
    const rmCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const rmPage = await rmCtx.newPage();
    const rmErr = attachErrorCollector(rmPage);
    await rmPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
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

    // 3. Tablet 768px light & dark screenshots + overflow check
    console.log("\n[3/5] Tablet 768px light & dark checks");
    const tabCtx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const tabPage = await tabCtx.newPage();
    const tabErr = attachErrorCollector(tabPage);
    await tabPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    check(
      "768px /foundation has no horizontal overflow",
      await tabPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    const tabletSpills = await findDemoBoxSpills(tabPage);
    check(
      "768px: nothing in any demo box extends past its box at rest",
      tabletSpills.length === 0,
      tabletSpills.join("; "),
    );
    await tabPage.screenshot({ path: join(SHOTS_DIR, "foundation-768-light.png"), fullPage: false });
    await tabPage.getByTestId("color-mode-toggle").click();
    await tabPage.evaluate(() => window.scrollTo(0, 0));
    await tabPage.waitForTimeout(150);
    await tabPage.screenshot({ path: join(SHOTS_DIR, "foundation-768-dark.png"), fullPage: false });
    check("zero errors at 768px", tabErr.errors.length === 0, tabErr.errors.join(" | "));
    await tabCtx.close();

    // 4. Mobile 390px light & dark screenshots + overflow check
    console.log("\n[4/5] Mobile 390px light & dark checks");
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    const mobErr = attachErrorCollector(mobPage);
    await mobPage.goto(`${BASE}/foundation`, { waitUntil: "networkidle" });
    const mobOverflow = await mobPage.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    check("390px /foundation has no horizontal overflow", mobOverflow <= 0, `overflow ${mobOverflow}px`);
    const mobileSpills = await findDemoBoxSpills(mobPage);
    check(
      "390px: nothing in any demo box extends past its box at rest",
      mobileSpills.length === 0,
      mobileSpills.join("; "),
    );
    await mobPage.screenshot({ path: join(SHOTS_DIR, "foundation-390-light.png"), fullPage: false });
    await mobPage.getByTestId("color-mode-toggle").click();
    await mobPage.evaluate(() => window.scrollTo(0, 0));
    await mobPage.waitForTimeout(150);
    await mobPage.screenshot({ path: join(SHOTS_DIR, "foundation-390-dark.png"), fullPage: false });
    check("zero errors at 390px", mobErr.errors.length === 0, mobErr.errors.join(" | "));
    await mobCtx.close();

    // 5. /concept page regression & screenshots (1440px and 390px)
    console.log("\n[5/5] /concept regression, duplicate IDs, and overflow checks");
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
      "/concept footer links to /foundation",
      (await conPage.locator('a[href="/foundation"]').count()) >= 1,
    );
    await conPage.screenshot({ path: join(SHOTS_DIR, "concept-1440.png"), fullPage: false });

    await conPage.setViewportSize({ width: 390, height: 844 });
    await conPage.waitForTimeout(150);
    const conMobOverflow = await conPage.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    check("390px /concept has no horizontal overflow", conMobOverflow <= 0, `overflow ${conMobOverflow}px`);
    await conPage.screenshot({ path: join(SHOTS_DIR, "concept-390.png"), fullPage: false });
    check("zero console/page errors on /concept", conErr.errors.length === 0, conErr.errors.join(" | "));
    check(
      "zero React hydration warnings on /concept",
      conErr.hydrationWarnings.length === 0,
      conErr.hydrationWarnings.join(" | "),
    );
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
