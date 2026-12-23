// Headless Chromium E2E test suite for the Round 2 Fold Foundation showcase
// (/foundation & /concept). Verifies:
// - Opening folded packet unfolds along nested hinged creases (3x2 desktop via native scroll,
//   1x4 phone via pointer drag) with all shared neighbouring panel corners staying within <= 1px
//   across >= 10 scrub points in BOTH directions
// - Live usability of embedded FoldCard, FoldField, FoldButton once the sheet lies flat
// - 9 uneven Object Index tiles and corner "Code and props" ReferencePanel drawers (hash-linkable)
// - Keyboard accessibility, focus return, ref-counted scroll locking, LIFO stacked dialogs,
//   sibling menus, inert hidden content, dynamic height while open, controlled/uncontrolled use
// - PaperControls: >= 2 Wada palettes restyling both html ground and FoldNav header,
//   dark mode, grain, and speed sliders
// - Zero origami solver chunk on initial /foundation load
// - Typography & copy rules: nothing under 14px visible on /foundation; zero test notes or
//   unsupported figures visible in scenes
// - Reduced motion & JS-disabled readability
// - Zero console/page errors, zero hydration warnings, zero duplicate DOM IDs,
//   zero horizontal overflow, zero demo-box spills at 1440, 768, and 390 px,
//   and 390 px total page height clearly shorter than the previous 15,912 px
// - Captures /tmp/ff/r2/ screenshots (opening 0/25/50/75/100%, first screen + full page
//   at 1440/768/390, second Wada palette, dark paper).
//
// Usage:
//   BASE_URL=http://127.0.0.1:3300 SHOTS_DIR=/tmp/ff/r2 node scripts/e2e-foundation.mjs

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3300").replace(/\/$/, "");
const SHOTS_DIR = process.env.SHOTS_DIR ?? "/tmp/ff/r2";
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
 * Measure the worst screen-space gap (px) across all shared neighbouring panel
 * corners in the active opening rig ("3x2" desktop or "1x4" phone).
 */
async function measureOpeningCornerGap(page, grid) {
  return page.evaluate((g) => {
    const root = document.querySelector(`[data-opening-grid="${g}"]`);
    if (!root) return { maxGap: Infinity, worstPair: "missing rig" };
    const pairs =
      g === "3x2"
        ? [
            // Horizontal seam between row 0 and row 1
            ["p10-bl", "p11-tl"],
            ["p10-br", "p11-tr"],
            ["p00-bl", "p01-tl"],
            ["p00-br", "p01-tr"],
            ["p20-bl", "p21-tl"],
            ["p20-br", "p21-tr"],
            // Vertical seam between col 0 and col 1
            ["p00-tr", "p10-tl"],
            ["p00-br", "p10-bl"],
            ["p01-tr", "p11-tl"],
            ["p01-br", "p11-bl"],
            // Vertical seam between col 1 and col 2
            ["p10-tr", "p20-tl"],
            ["p10-br", "p20-bl"],
            ["p11-tr", "p21-tl"],
            ["p11-br", "p21-bl"],
          ]
        : [
            ["m0-bl", "m1-tl"],
            ["m0-br", "m1-tr"],
            ["m1-bl", "m2-tl"],
            ["m1-br", "m2-tr"],
            ["m2-bl", "m3-tl"],
            ["m2-br", "m3-tr"],
          ];

    let maxGap = 0;
    let worstPair = "";
    for (const [aName, bName] of pairs) {
      const a = root.querySelector(`[data-opening-corner="${aName}"]`);
      const b = root.querySelector(`[data-opening-corner="${bName}"]`);
      if (!a || !b) return { maxGap: Infinity, worstPair: `missing ${aName}/${bName}` };
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const dx = ra.left + ra.width / 2 - (rb.left + rb.width / 2);
      const dy = ra.top + ra.height / 2 - (rb.top + rb.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > maxGap) {
        maxGap = dist;
        worstPair = `${aName}<->${bName}`;
      }
    }
    return { maxGap, worstPair };
  }, grid);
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

/**
 * Audit visible text on /foundation:
 * - Nothing under 14px (excluding sr-only and hidden/inert elements).
 * - Zero test notes or unsupported claims visible in scenes.
 */
async function auditTypographyAndCopy(page) {
  return page.evaluate(() => {
    const smallNodes = [];
    const bannedPatterns = [
      /Tests ResizeObserver/i,
      /Long wrapping title check/i,
      /\bHidden leaf\b/i,
      /\bUNCONTROLLED\b/,
      /\bCONTROLLED\b/,
      /\bLIFO ESCAPE\b/i,
      /\bREF-COUNTED\b/i,
      /\bREAL FOLDCARD\b/i,
      /solver deferred/i,
      /3,200 cycles/i,
    ];

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seenEl = new Set();
    let visibleText = "";
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = (node.textContent ?? "").trim();
      if (!text) continue;
      const el = node.parentElement;
      if (!el || seenEl.has(el)) continue;
      seenEl.add(el);
      if (el.closest("[inert], .sr-only, [aria-hidden='true'], script, style")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      visibleText += " " + text;
      const px = parseFloat(cs.fontSize);
      if (px < 13.95) {
        smallNodes.push(`${px.toFixed(1)}px <${el.tagName.toLowerCase()}> "${text.slice(0, 36)}"`);
      }
    }

    const bannedHits = [];
    for (const pat of bannedPatterns) {
      const m = visibleText.match(pat);
      if (m) bannedHits.push(m[0]);
    }
    return { smallNodes: smallNodes.slice(0, 8), bannedHits };
  });
}

function parseRgb(str) {
  const m = (str ?? "").match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function contrastRatio(rgbA, rgbB) {
  const lum = ([r, g, b]) => {
    const ch = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const l1 = lum(rgbA);
  const l2 = lum(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Check opening section (#top) containment against #index top:
 * - No visible descendant of #top extends below #index top
 * - Also inspects folded/hidden layers ([data-opening-live], [data-opening-rig]) so nothing
 *   overflows #index even before unfolding (scroll 0)
 * - No inner scrollbar on opening containers
 */
async function measureOpeningVsIndex(page) {
  return page.evaluate(() => {
    const topEl = document.getElementById("top");
    const indexEl = document.getElementById("index");
    if (!topEl || !indexEl) return { error: "missing #top or #index" };
    const indexTop = indexEl.getBoundingClientRect().top;

    let maxVisiblePast = 0;
    let worstVisible = "";
    let maxAnyPast = 0;
    let worstAny = "";

    const describeEl = (el) =>
      el.dataset?.testid ||
      el.getAttribute("aria-label") ||
      (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 36) ||
      el.tagName.toLowerCase();

    for (const el of topEl.querySelectorAll("*")) {
      if (!(el instanceof HTMLElement)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none") continue;
      // Skip 3D-rotated invisible off-panel tile wrappers inside overflow:hidden PaperTileFace
      if (el.closest('[data-panel-face="paper"] > div')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const past = r.bottom - indexTop;
      const isVisible =
        cs.visibility !== "hidden" &&
        parseFloat(cs.opacity) > 0.01 &&
        !el.closest('[aria-hidden="true"], [inert]');

      if (past > maxAnyPast) {
        maxAnyPast = past;
        worstAny = `${describeEl(el)} (+${past.toFixed(1)}px)`;
      }
      if (isVisible && past > maxVisiblePast) {
        maxVisiblePast = past;
        worstVisible = `${describeEl(el)} (+${past.toFixed(1)}px)`;
      }
    }

    // Check for inner vertical scrollbar inside opening
    let hasInnerScroll = false;
    for (const sel of ['#top', '[data-testid="opening-sheet"]', '[data-opening-live]']) {
      const node = document.querySelector(sel);
      if (!(node instanceof HTMLElement)) continue;
      const cs = getComputedStyle(node);
      if (
        (cs.overflowY === "auto" || cs.overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight + 2
      ) {
        hasInnerScroll = true;
      }
    }

    return {
      indexTop,
      maxVisiblePast,
      worstVisible,
      maxAnyPast,
      worstAny,
      hasInnerScroll,
    };
  });
}

/**
 * Check that the opened sheet's border outline encloses all visible content and
 * has an unclipped bottom border.
 */
async function measureOpeningOutline(page) {
  return page.evaluate(() => {
    const live = document.querySelector("[data-opening-live]");
    if (!(live instanceof HTMLElement)) return { ok: false, detail: "missing [data-opening-live]" };
    const lr = live.getBoundingClientRect();
    const lcs = getComputedStyle(live);
    const liveVisible = lcs.visibility !== "hidden" && parseFloat(lcs.opacity) > 0.5;
    const bottomBorder = parseFloat(lcs.borderBottomWidth) || 0;

    let maxOverBottom = 0;
    let worstChild = "";
    for (const el of live.querySelectorAll("*")) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.closest("[inert]")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) <= 0.01) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const over = r.bottom - lr.bottom;
      if (over > maxOverBottom) {
        maxOverBottom = over;
        worstChild =
          (el.dataset?.testid ||
            (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32) ||
            el.tagName.toLowerCase()) + ` (+${over.toFixed(1)}px)`;
      }
    }

    // Also confirm no ancestor clips the bottom edge of the outline
    let clippedByAncestor = false;
    let anc = live.parentElement;
    while (anc && anc !== document.body) {
      const acs = getComputedStyle(anc);
      if (acs.overflowY === "hidden" || acs.overflowY === "clip") {
        const ar = anc.getBoundingClientRect();
        if (lr.bottom > ar.bottom + 0.5) {
          clippedByAncestor = true;
          break;
        }
      }
      anc = anc.parentElement;
    }

    return {
      ok: liveVisible && bottomBorder >= 1 && maxOverBottom <= 0.5 && !clippedByAncestor,
      liveVisible,
      bottomBorder,
      maxOverBottom,
      worstChild,
      clippedByAncestor,
      outlineHeight: lr.height,
    };
  });
}

/**
 * Snapshot key element rects (relative to [data-testid="opening-sheet"]),
 * card face background colour, and icon counts inside either the folding copy
 * or the live interface.
 */
async function snapshotOpeningElements(page, source) {
  return page.evaluate((src) => {
    const stage = document.querySelector('[data-testid="opening-sheet"]');
    if (!stage) return { error: "missing stage" };
    const sr = stage.getBoundingClientRect();

    let root = null;
    if (src === "live") {
      root = stage.querySelector("[data-opening-live]");
    } else {
      const panel = src === "mirror-3x2" ? "p10" : "m0";
      root = stage.querySelector(`[data-opening-panel="${panel}"] [data-panel-face="paper"] > div`);
    }
    if (!root) return { error: `missing root for ${src}` };

    const relRect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: +(r.left - sr.left).toFixed(2),
        y: +(r.top - sr.top).toFixed(2),
        w: +r.width.toFixed(2),
        h: +r.height.toFixed(2),
      };
    };

    const findLeafByText = (exact) => {
      const candidates = [];
      for (const el of root.querySelectorAll("*")) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest('[data-side="back"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none") continue;
        const txt = (el.textContent ?? "").trim().replace(/\s+/g, " ");
        if (txt === exact) candidates.push(el);
      }
      // Return innermost element whose text equals exact
      return candidates.at(-1) ?? null;
    };

    const findControl = (label) => {
      for (const el of root.querySelectorAll("button, a, span")) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest('[data-side="back"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const txt = (el.textContent ?? "").trim().replace(/\s+/g, " ");
        if (txt === label) {
          // Prefer button over inner span
          const btn = el.closest("button");
          if (btn && root.contains(btn)) return btn;
          return el;
        }
      }
      return null;
    };

    const cardHeading = findLeafByText("Two faces on one uncut stock");
    const cardSurface = cardHeading ? cardHeading.closest(".fold-sheet") : null;
    const stampHeading = findLeafByText("Stamp an edition slip");
    const brandHeading = findLeafByText("Kamo Press");

    const turnOver = findControl("Turn over");
    const stampBtn = findControl("Stamp proof");
    const foldPacketBtn = findControl("Fold packet");
    const specimenBtn = findControl("Specimen");

    // Input field (live <input> or mirror placeholder box)
    let fieldBox = root.querySelector("input");
    if (!fieldBox) {
      fieldBox = findLeafByText("K-04");
    }

    const iconCount = (el) => (el ? el.querySelectorAll("svg").length : 0);

    return {
      card: relRect(cardSurface),
      cardBg: cardSurface ? getComputedStyle(cardSurface).backgroundColor : null,
      cardHeading: relRect(cardHeading),
      stampHeading: relRect(stampHeading),
      brandHeading: relRect(brandHeading),
      field: relRect(fieldBox),
      turnOver: relRect(turnOver),
      turnOverIcons: iconCount(turnOver),
      stampBtn: relRect(stampBtn),
      stampBtnIcons: iconCount(stampBtn),
      foldPacketBtn: relRect(foldPacketBtn),
      specimenBtn: relRect(specimenBtn),
      specimenBtnIcons: iconCount(specimenBtn),
    };
  }, source);
}

function diffSnapshots(before, after, keys) {
  const diffs = [];
  for (const key of keys) {
    const a = before[key];
    const b = after[key];
    if (!a && !b) continue;
    if (!a || !b) {
      diffs.push(`${key}: missing (${a ? "mirror ok" : "mirror null"} vs ${b ? "live ok" : "live null"})`);
      continue;
    }
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    const dw = Math.abs(a.w - b.w);
    const dh = Math.abs(a.h - b.h);
    const maxD = Math.max(dx, dy, dw, dh);
    if (maxD > 0.5) {
      diffs.push(
        `${key}: mirror(${a.x},${a.y} ${a.w}x${a.h}) vs live(${b.x},${b.y} ${b.w}x${b.h}) maxDelta=${maxD.toFixed(2)}px`,
      );
    }
  }
  return diffs;
}

// ---------------------------------------------------------------------------
// Fix round 1: contrast on stock shadcn themes, portaled dialog, overlay stack,
// card focus hand-off, tabs fallback, touch target, dog-ear rotation.
// Uses the noindex fixture route /fixtures/foundation (not linked from the nav).
// ---------------------------------------------------------------------------
import { readFileSync } from "node:fs";

const FX = `${BASE}/fixtures/foundation`;

const STOCK = {
  light: `--background:oklch(1 0 0);--foreground:oklch(0.145 0 0);--card:oklch(1 0 0);--primary:oklch(0.205 0 0);--primary-foreground:oklch(0.985 0 0);--accent:oklch(0.97 0 0);--muted:oklch(0.97 0 0);--muted-foreground:oklch(0.556 0 0);--border:oklch(0.922 0 0);`,
  dark: `--background:oklch(0.145 0 0);--foreground:oklch(0.985 0 0);--card:oklch(0.205 0 0);--primary:oklch(0.922 0 0);--primary-foreground:oklch(0.205 0 0);--accent:oklch(0.269 0 0);--muted:oklch(0.269 0 0);--muted-foreground:oklch(0.708 0 0);--border:oklch(1 0 0 / 10%);`,
};

async function runSheetTokenChecks(browser) {
  console.log("\n[fix-2] Registry CSS leaves shadcn tokens alone and draws no blurred shadow");
  const css = readFileSync(new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url), "utf8");
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><head><style>
    :root{--accent:rgb(1, 2, 3);--fold-accent:rgb(9, 8, 7)}
    ${css}
    </style></head><body>
    <div class="fold-sheet" id="s"><div class="fold-sheet" data-tone="accent" id="s2"><span id="in">x</span></div></div>
    </body></html>`);
  const got = await page.evaluate(() => ({
    outer: getComputedStyle(document.getElementById("s")).getPropertyValue("--accent").trim(),
    tone: getComputedStyle(document.getElementById("s2")).getPropertyValue("--accent").trim(),
    inner: getComputedStyle(document.getElementById("in")).getPropertyValue("--accent").trim(),
  }));
  check("Sheet does not redefine the user's --accent", got.outer === "rgb(1, 2, 3)" && got.tone === "rgb(1, 2, 3)" && got.inner === "rgb(1, 2, 3)", JSON.stringify(got));
  check("Registry CSS declares no shadcn colour token", !/^\s*--(accent|accent-foreground|primary|primary-foreground|background|foreground|border|muted|card)\s*:/m.test(css));
  const blurs = [...css.matchAll(/box-shadow\s*:([^;]*);/g)].filter(([, v]) => v.split(",").some((layer) => {
    const nums = layer.replace(/rgb\([^)]*\)/g, "").trim().split(/\s+/).filter((t) => /^-?[\d.]+(px|rem|em)?$/.test(t));
    return nums.length >= 3 && parseFloat(nums[2]) !== 0;
  }));
  check("No box-shadow in the registry CSS has a non-zero blur", blurs.length === 0, blurs.map((m) => m[1].trim()).join(" | "));
  const sheetShadow = await page.evaluate(() => getComputedStyle(document.getElementById("s")).boxShadow);
  check("Sheet box-shadow keeps two inset edges only", (sheetShadow.match(/inset/g) || []).length === 2 && !/\)\s+0px 1px 2px/.test(sheetShadow), sheetShadow);
  await ctx.close();
}

async function runOverlayChecks(browser) {
  console.log("\n[fix-3] Round 2: dialog inside nav drawer, stacked dialogs, dark OS with stock tokens");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const { errors } = attachErrorCollector(page);
  await page.goto(FX, { waitUntil: "networkidle" });
  const openDialogs = () => page.evaluate(() => document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]').length);
  const drawerBtn = page.locator('[data-fold-component="nav"] button[aria-controls][aria-expanded]').first();
  const drawerOpen = async () => (await drawerBtn.getAttribute("aria-expanded")) === "true";

  // Case 1: a dialog inside the drawer is not an outside click.
  await drawerBtn.click();
  await page.waitForTimeout(500);
  check("Drawer opens by click", await drawerOpen());
  await page.locator("#fx-drawer-dlg-trigger").click();
  await page.waitForTimeout(600);
  check("Dialog opens from inside the drawer and the drawer stays open", (await openDialogs()) === 1 && (await drawerOpen()));
  await page.locator("#fx-drawer-dlg-input").click();
  await page.waitForTimeout(300);
  check("Clicking an input in the drawer's dialog keeps the drawer open", await drawerOpen());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const afterEsc = await page.evaluate(() => ({ active: document.activeElement?.id, dialogs: document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]').length }));
  check("Escape closes the dialog; focus returns to its trigger, not body", afterEsc.dialogs === 0 && afterEsc.active === "fx-drawer-dlg-trigger", JSON.stringify(afterEsc));
  check("Drawer still open after the dialog's Escape", await drawerOpen());
  await page.locator("#fx-drawer-dlg-trigger").click();
  await page.waitForTimeout(600);
  await page.mouse.click(6, 6);
  await page.waitForTimeout(500);
  check("Closing the dialog by its backdrop leaves the drawer open", (await openDialogs()) === 0 && (await drawerOpen()));
  await page.locator("#fx-drawer-dlg-trigger").click();
  await page.waitForTimeout(600);
  await page.locator('[data-fold-component="dialog"][data-state="open"] button[aria-label="Close dialog"]').click();
  await page.waitForTimeout(500);
  check("Closing the dialog by its close button leaves the drawer open", (await openDialogs()) === 0 && (await drawerOpen()));
  await page.mouse.click(1000, 600);
  await page.waitForTimeout(400);
  check("A real outside click still closes the drawer", !(await drawerOpen()));

  // Case 2: stacked dialogs.
  await page.goto(FX, { waitUntil: "networkidle" });
  await page.locator("#fx-outer-trigger").click();
  await page.waitForTimeout(700);
  await page.locator("#fx-inner-trigger").click();
  await page.waitForTimeout(700);
  const top = await page.evaluate(() => {
    const i = document.getElementById("fx-inner-input");
    const r = i.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hitIsInner: hit === i, dialogs: document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]').length };
  });
  check("Nested dialog opens on top: its input is the element at its own centre", top.hitIsInner && top.dialogs === 2, JSON.stringify(top));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const afterInner = await page.evaluate(() => ({
    active: document.activeElement?.id,
    open: [...document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]')].length,
    overflow: getComputedStyle(document.documentElement).overflow,
    bodyOverflow: document.body.style.overflow,
  }));
  check("Closing the inner dialog returns focus to the inner trigger; outer stays open and scroll stays locked", afterInner.active === "fx-inner-trigger" && afterInner.open === 1 && afterInner.overflow === "hidden" && afterInner.bodyOverflow === "", JSON.stringify(afterInner));
  await page.keyboard.press("Tab");
  const wrapped = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  check("Outer dialog still traps Tab after the inner closes", wrapped === "Close dialog", String(wrapped));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const afterOuter = await page.evaluate(() => ({ active: document.activeElement?.id, open: document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]').length, overflow: getComputedStyle(document.documentElement).overflow, bodyOverflow: document.body.style.overflow }));
  check("Escape closes the outer dialog, focus returns to its trigger and scroll unlocks", afterOuter.active === "fx-outer-trigger" && afterOuter.open === 0 && afterOuter.overflow !== "hidden" && afterOuter.bodyOverflow === "", JSON.stringify(afterOuter));
  await page.locator("#fx-sib-trigger").click();
  await page.waitForTimeout(900);
  const sib = await page.evaluate(() => {
    const at = (id) => { const e = document.getElementById(id); const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; };
    return { a: at("fx-sib-a-input"), b: at("fx-sib-b-input") };
  });
  check("Sibling dialogs opened in reverse of mount order: the last opened is on top", sib.a && !sib.b, JSON.stringify(sib));
  // A backdrop press returns focus to the trigger, not body.
  const focusAfter = async (p) => {
    await p.waitForTimeout(700);
    return p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  };
  await page.goto(FX, { waitUntil: "networkidle" });
  await page.locator("#fx-plain-trigger").click();
  await page.waitForTimeout(700);
  await page.mouse.click(4, 4);
  let focused = await focusAfter(page);
  check("Backdrop press on a plain dialog returns focus to its trigger", focused === "fx-plain-trigger", String(focused));
  await page.locator("#fx-outer-trigger").click();
  await page.waitForTimeout(700);
  await page.locator("#fx-inner-trigger").click();
  await page.waitForTimeout(700);
  await page.mouse.click(4, 4);
  focused = await focusAfter(page);
  check("Backdrop press on the inner of two dialogs returns focus to the inner trigger", focused === "fx-inner-trigger" && (await openDialogs()) === 1, String(focused));
  await page.goto(FX, { waitUntil: "networkidle" });
  await drawerBtn.click();
  await page.waitForTimeout(500);
  await page.locator("#fx-drawer-dlg-trigger").click();
  await page.waitForTimeout(700);
  await page.mouse.click(4, 4);
  focused = await focusAfter(page);
  check("Backdrop press on the drawer's dialog returns focus to its trigger", focused === "fx-drawer-dlg-trigger" && (await drawerOpen()), String(focused));

  check("Fixture route: no console errors during overlay checks", errors.length === 0, errors.join("; "));
  await ctx.close();

  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tpage = await tctx.newPage();
  await tpage.goto(FX, { waitUntil: "networkidle" });
  await tpage.locator("#fx-plain-trigger").tap();
  await tpage.waitForTimeout(700);
  await tpage.touchscreen.tap(4, 4);
  const touched = await focusAfter(tpage);
  check("Backdrop tap on a plain dialog returns focus to its trigger", touched === "fx-plain-trigger", String(touched));
  await tctx.close();

  // Case 3: dark OS, stock shadcn tokens, no .dark class and no data-theme.
  const css = readFileSync(new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url), "utf8");
  const dctx = await browser.newContext({ colorScheme: "dark" });
  const dpage = await dctx.newPage();
  await dpage.setContent(`<!doctype html><html><head><style>
    :root{${STOCK.light}} .dark{${STOCK.dark}}
    ${css}
    </style></head><body>
    <div class="fold-sheet" id="sheet" style="padding:8px"><button class="fold-btn" id="btn" data-variant="primary">Primary</button></div>
    </body></html>`);
  const dark = await dpage.evaluate(() => {
    const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const rgb = (v) => { c.clearRect(0,0,1,1); c.fillStyle = "#000"; c.fillStyle = v; c.fillRect(0,0,1,1); const d = c.getImageData(0,0,1,1).data; return [d[0],d[1],d[2]]; };
    const lum = ([r,g,b]) => { const f = (x) => { x/=255; return x<=0.03928? x/12.92 : ((x+0.055)/1.055)**2.4; }; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
    const cr = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
    const btn = getComputedStyle(document.getElementById("btn"));
    const sheet = getComputedStyle(document.getElementById("sheet"));
    return { text: cr(rgb(btn.color), rgb(btn.backgroundColor)), edge: cr(rgb(btn.backgroundColor), rgb(sheet.backgroundColor)), sheet: sheet.backgroundColor };
  });
  check("Dark OS with stock tokens: sheet is dark", dark.sheet !== "rgb(255, 255, 255)" && !/^rgb\((2[0-9]{2}|1[5-9][0-9])/.test(dark.sheet), dark.sheet);
  check("Dark OS with stock tokens: button text >= 4.5:1", dark.text >= 4.5, `${dark.text.toFixed(2)}:1`);
  check("Dark OS with stock tokens: button against sheet >= 3:1", dark.edge >= 3, `${dark.edge.toFixed(2)}:1`);
  await dctx.close();
}

async function runStockContrast(browser) {
  console.log("\n[fix-1] Item 1: accent contrast on stock shadcn light + dark themes");
  const css = readFileSync(new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url), "utf8");
  for (const mode of ["light", "dark"]) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.setContent(`<!doctype html><html class="${mode === "dark" ? "dark" : ""}"><head><style>
      :root{${STOCK.light}} .dark{${STOCK.dark}}
      body{background:var(--background);color:var(--foreground)}
      ${css}
      </style></head><body>
      <button class="fold-btn" id="btn" data-variant="primary">Primary</button>
      <div class="fold-sheet" id="tone" data-tone="accent"><p id="tone-p">Accent sheet</p></div>
      <div id="slip" style="background:var(--fold-accent);color:var(--fold-accent-ink)">Error slip</div>
      <span id="star" style="color:var(--fold-accent)">*</span>
      <div id="surface" style="background:var(--fold-surface,var(--card))"><span id="star2" style="color:var(--fold-accent)">*</span></div>
      </body></html>`);
    const res = await page.evaluate(() => {
      const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgb = (v) => { c.clearRect(0,0,1,1); c.fillStyle = "#000"; c.fillStyle = v; c.fillRect(0,0,1,1); const d = c.getImageData(0,0,1,1).data; return [d[0],d[1],d[2]]; };
      const lum = ([r,g,b]) => { const f = (x) => { x/=255; return x<=0.03928? x/12.92 : ((x+0.055)/1.055)**2.4; }; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
      const cr = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
      const st = (id) => getComputedStyle(document.getElementById(id));
      const out = {};
      out.button = cr(rgb(st("btn").color), rgb(st("btn").backgroundColor));
      out.tone = cr(rgb(st("tone-p").color), rgb(st("tone").backgroundColor));
      out.slip = cr(rgb(st("slip").color), rgb(st("slip").backgroundColor));
      out.star = cr(rgb(st("star2").color), rgb(st("surface").backgroundColor));
      return out;
    });
    for (const [k, v] of Object.entries(res)) {
      check(`Stock shadcn ${mode}: ${k} contrast >= 4.5:1`, v >= 4.5, `${v.toFixed(2)}:1`);
    }
    await ctx.close();
  }
  const files = ["fold-button","fold-dialog","fold-field","fold-accordion","fold-nav","fold-card","fold-menu","fold-tabs","fold-section"];
  void files;
}

async function runFixtureChecks(browser) {
  console.log("\n[fix-2] Fixture route checks (items 2, 3, 4, 5, 8, 9)");
  const reduced = [false, true];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const { errors, hydrationWarnings } = attachErrorCollector(page);
  const html = await (await ctx.request.get(FX)).text();
  check("Fixture route server-renders dialog markup", html.includes('data-fold-component="dialog"'));
  await page.goto(FX, { waitUntil: "networkidle" });

  // Item 2: dialog inside an accordion panel is a full viewport overlay.
  await page.locator("#fx-nested-trigger").focus();
  await page.keyboard.press("Enter");
  const dlg = page.locator('[data-fold-component="dialog"][data-state="open"]').first();
  await dlg.waitFor({ state: "attached" });
  await page.waitForTimeout(600);
  const geo = await dlg.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height, parentIsBody: el.parentElement === document.body, overflow: document.documentElement.style.overflow || getComputedStyle(document.documentElement).overflow, bodyOverflow: document.body.style.overflow };
  });
  check("Nested dialog overlay covers the viewport (not trapped by hinge perspective)", Math.abs(geo.w - 1280) <= 2 && Math.abs(geo.h - 800) <= 2, `${geo.w}x${geo.h}`);
  check("Nested dialog is portaled to document.body", geo.parentIsBody);
  check("Nested dialog locks root scroll without locking body", geo.overflow === "hidden" && geo.bodyOverflow === "", JSON.stringify(geo));
  const focusInside = await page.evaluate(() => !!document.activeElement?.closest('[data-fold-component="dialog"]'));
  check("Nested dialog moves focus inside", focusInside);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Escape closes nested dialog and returns focus to its trigger", await page.evaluate(() => document.activeElement?.id === "fx-nested-trigger"));
  check("Root scroll lock released after nested dialog closes", await page.evaluate(() => getComputedStyle(document.documentElement).overflow !== "hidden" && document.body.style.overflow === ""));

  // Menu inside the accordion panel keeps its normal width.
  await page.locator("#fx-nested-menu button[aria-haspopup=menu]").click();
  await page.waitForTimeout(500);
  const menuW = await page.locator("#fx-nested-menu [role=menu]").evaluate((el) => el.getBoundingClientRect().width);
  check("Menu in accordion panel opens at normal width", menuW >= 250, `${menuW}px`);
  await page.keyboard.press("Escape");

  // Item 3: Escape layering, dialog holding a menu.
  await page.locator("#fx-dm-trigger").focus();
  await page.keyboard.press("Enter");
  const dm = page.locator('[data-fold-component="dialog"][data-state="open"]');
  await dm.waitFor({ state: "attached" });
  await page.waitForTimeout(500);
  await dm.locator("button[aria-haspopup=menu]").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const afterFirst = await page.evaluate(() => ({
    dialogs: document.querySelectorAll('[data-fold-component="dialog"][data-state="open"]').length,
    menuOpen: !!document.querySelector('[data-fold-component="menu"][data-state="open"]'),
  }));
  check("First Escape closes only the menu; dialog stays open", afterFirst.dialogs === 1 && !afterFirst.menuOpen, JSON.stringify(afterFirst));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Second Escape closes the dialog and returns focus to its opener", await page.evaluate(() => !document.querySelector('[data-fold-component="dialog"][data-state="open"]') && document.activeElement?.id === "fx-dm-trigger"));

  // Item 3: nav drawer under a dialog.
  const drawerBtn = page.locator('[data-fold-component="nav"] button[aria-controls][aria-expanded]').first();
  const hasDrawerBtn = await drawerBtn.count();
  if (hasDrawerBtn) {
    await drawerBtn.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const drawerOpened = (await drawerBtn.getAttribute("aria-expanded")) === "true";
    await page.locator("#fx-plain-trigger").focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-fold-component="dialog"][data-state="open"]').waitFor({ state: "attached" });
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    const st = await page.evaluate((sel) => ({
      dialogOpen: !!document.querySelector('[data-fold-component="dialog"][data-state="open"]'),
      drawer: document.querySelector(sel)?.getAttribute("aria-expanded"),
    }), '[data-fold-component="nav"] button[aria-controls][aria-expanded]');
    check("Nav drawer opened for overlay stacking test", drawerOpened);
    check("Escape over dialog closes the dialog only; nav drawer stays open", !st.dialogOpen && st.drawer === "true", JSON.stringify(st));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    check("Next Escape closes the nav drawer", (await drawerBtn.getAttribute("aria-expanded")) === "false");
  } else {
    check("Nav drawer button present", false);
  }

  // Item 8 and 9: button size and dog-ear transform.
  const sm = await page.locator("#fx-sm").boundingBox();
  check("Small button touch target >= 44px tall", sm && sm.height >= 43.9, `${sm?.height}px`);
  check("Small button touch target >= 44px wide", sm && sm.width >= 43.9, `${sm?.width}px`);
  const ear = await page.locator("#fx-sm").evaluate((el) => {
    const t = getComputedStyle(el, "::after").transform;
    return t;
  });
  const m = ear.match(/matrix\(([^)]+)\)/)?.[1].split(",").map(Number);
  const isRotation = !!m && Math.abs(Math.hypot(m[0], m[1]) - 1) < 0.01 && Math.abs(Math.hypot(m[2], m[3]) - 1) < 0.01;
  check("Button dog-ear at rest is a rotation (no scale)", isRotation, ear);
  await page.locator("#fx-sm").hover();
  await page.waitForTimeout(400);
  const earHover = await page.locator("#fx-sm").evaluate((el) => getComputedStyle(el, "::after").transform);
  const mh = earHover.match(/matrix\(([^)]+)\)/)?.[1].split(",").map(Number);
  check("Button dog-ear on hover is a rotation (no scale)", !!mh && Math.abs(Math.hypot(mh[0], mh[1]) - 1) < 0.01, earHover);
  const cssSrc = readFileSync(new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url), "utf8");
  const earBlock = cssSrc.match(/\.fold-btn::after\s*\{[^}]*\}/)?.[0] ?? "";
  check("Dog-ear CSS has no scale() and no blurred 1px shadow", !/scale\(/.test(earBlock) && !/(box-shadow|filter)\s*:[^;]*blur|0 1px [1-9]/.test(earBlock));

  // Item 4: card focus hand-off.
  for (const rm of reduced) {
    await page.emulateMedia({ reducedMotion: rm ? "reduce" : "no-preference" });
    await page.goto(FX, { waitUntil: "networkidle" });
    for (const name of ["Uncontrolled", "Controlled"]) {
      const card = page.locator(`[data-fold-component="card"][aria-label="${name}"]`);
      const tag = `${name}${rm ? " (reduced motion)" : ""}`;
      const frontBtn = card.getByRole("button", { name: new RegExp(`${name}$`) }).first();
      await card.locator("button:not([tabindex='-1'])").first().focus();
      await page.keyboard.press("Enter");
      const landedBack = await waitFor(() => page.evaluate((n) => {
        const c = document.querySelector(`[data-fold-component="card"][aria-label="${n}"]`);
        const a = document.activeElement;
        return !!a && c.contains(a) && !!a.closest('[data-side="back"]') && a !== document.body;
      }, name), { timeout: 3000 });
      check(`Card ${tag}: turning to back moves focus to a button on the back`, landedBack);
      await page.keyboard.press("Enter");
      const landedFront = await waitFor(() => page.evaluate((n) => {
        const c = document.querySelector(`[data-fold-component="card"][aria-label="${n}"]`);
        const a = document.activeElement;
        return !!a && c.contains(a) && !!a.closest('[data-side="front"]') && a !== document.body;
      }, name), { timeout: 3000 });
      check(`Card ${tag}: turning back to front returns focus to a front button`, landedFront);
      void frontBtn;
    }
    // Outside flip must not steal focus.
    await page.locator("#fx-card-ctl-outside").focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    check(`Controlled card ${rm ? "(reduced motion) " : ""}outside flip does not steal focus`, await page.evaluate(() => document.activeElement?.id === "fx-card-ctl-outside"));
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // Item 5: tabs fallback.
  await page.goto(FX, { waitUntil: "networkidle" });
  const tabState = () => page.evaluate(() => [...document.querySelectorAll('[role=tablist][aria-label="Fixture tabs"] [role=tab]')].map((t) => ({ sel: t.getAttribute("aria-selected"), ti: t.tabIndex, txt: t.textContent.trim() })));
  check("Empty tabs render without crashing", (await tabState()).length === 0 && errors.length === 0, errors.join("; "));
  await page.locator("#fx-tabs-load").click();
  let ts = await tabState();
  check("Items arriving after mount select the first tab with a single tab stop", ts.length === 3 && ts[0].sel === "true" && ts[0].ti === 0 && ts.slice(1).every((t) => t.sel === "false" && t.ti === -1), JSON.stringify(ts));
  await page.locator("#fx-tabs-drop-first").click();
  ts = await tabState();
  check("Removing the first tab falls back to the new first tab", ts.length === 2 && ts[0].sel === "true" && ts[0].ti === 0, JSON.stringify(ts));
  await page.locator("#fx-tabs-clear").click();
  check("Clearing tabs does not crash", (await tabState()).length === 0 && errors.length === 0, errors.join("; "));
  await page.locator("#fx-tabs-load").click();
  ts = await tabState();
  check("Reloading tabs after empty selects the first", ts[0]?.sel === "true" && ts[0]?.ti === 0, JSON.stringify(ts));

  check("Fixture route: zero console/page errors and hydration warnings", errors.length === 0 && hydrationWarnings.length === 0, [...errors, ...hydrationWarnings].join("; "));
  await ctx.close();
}

async function run() {
  const browser = await chromium.launch({ headless: true });

  try {
    if (process.env.FIX_ONLY) {
      await runStockContrast(browser);
      await runSheetTokenChecks(browser);
      await runOverlayChecks(browser);
      await runFixtureChecks(browser);
      console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
      await browser.close();
      process.exit(failed === 0 ? 0 : 1);
    }
    // 1. Desktop 1440px full showcase, scroll-scrub opening with corner-join check, palettes, keyboard & a11y
    console.log("\n[1/6] Desktop 1440px: opening packet scrub & corner join, index, all 9 scenes, palettes, a11y");
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const { errors, hydrationWarnings } = attachErrorCollector(page);

    const requestedUrls = [];
    page.on("request", (req) => requestedUrls.push(req.url()));

    await page.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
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

    const typoAudit = await auditTypographyAndCopy(page);
    check(
      "typography audit: zero visible text smaller than 14px on /foundation",
      typoAudit.smallNodes.length === 0,
      typoAudit.smallNodes.join("; "),
    );
    check(
      "copy audit: zero test notes or unsupported claims visible in scenes",
      typoAudit.bannedHits.length === 0,
      typoAudit.bannedHits.join(", "),
    );

    // Save 1440 first-screen & full-page screenshots
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-top.png"), fullPage: false });
    await page.screenshot({ path: join(SHOTS_DIR, "opening-0.png"), fullPage: false });
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-full.png"), fullPage: true });

    // Compute exact scroll travel for #top sticky unfolding track
    const openingStage = page.getByTestId("opening-sheet");
    const readProgress = () =>
      openingStage.evaluate((el) => Number(el.dataset.foldProgress ?? "0"));

    const trackMetrics = await page.evaluate(() => {
      const track = document.getElementById("top");
      const sticky = track?.firstElementChild;
      const rect = track.getBoundingClientRect();
      const stickyH = sticky instanceof HTMLElement ? sticky.offsetHeight : window.innerHeight - 64;
      return {
        topY: rect.top + window.scrollY - 64,
        travel: Math.max(120, rect.height - stickyH),
      };
    });

    // Scrub opening slowly forward (15 points, 0 -> 1) and measure ALL 14 shared corners
    const scrubForward = [];
    let worstForwardGap = 0;
    let worstForwardDetail = "";
    const shotTargets = new Map([
      [0.25, "opening-25.png"],
      [0.5, "opening-50.png"],
      [0.75, "opening-75.png"],
      [1.0, "opening-100.png"],
    ]);
    const captured = new Set();

    const STEPS = 14;
    for (let i = 0; i <= STEPS; i++) {
      const frac = i / STEPS;
      const y = Math.max(0, Math.round(trackMetrics.topY + frac * trackMetrics.travel));
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(45);
      const p = await readProgress();
      scrubForward.push(p);
      const { maxGap, worstPair } = await measureOpeningCornerGap(page, "3x2");
      if (maxGap > worstForwardGap) {
        worstForwardGap = maxGap;
        worstForwardDetail = `${maxGap.toFixed(2)}px (${worstPair} at p=${p.toFixed(2)})`;
      }
      for (const [target, file] of shotTargets) {
        if (!captured.has(file) && Math.abs(p - target) <= 0.06) {
          await page.screenshot({ path: join(SHOTS_DIR, file), fullPage: false });
          captured.add(file);
        }
      }
    }
    // Guarantee exact 25/50/75/100 stills if any step skipped them
    for (const [target, file] of shotTargets) {
      if (!captured.has(file)) {
        const y = Math.max(0, Math.round(trackMetrics.topY + target * trackMetrics.travel));
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(60);
        await page.screenshot({ path: join(SHOTS_DIR, file), fullPage: false });
      }
    }

    // Ensure settled at p=1 for live controls check & folded screenshot
    await page.evaluate((top) => window.scrollTo(0, top), Math.round(trackMetrics.topY + trackMetrics.travel));
    await page.waitForTimeout(80);
    await page.screenshot({ path: join(SHOTS_DIR, "redesign-1440-folded.png"), fullPage: false });

    const monotonicForward = scrubForward.every((v, i) => i === 0 || v >= scrubForward[i - 1] - 0.01);
    check(
      "desktop opening scrubs forward (0 -> 1) smoothly on native scroll",
      monotonicForward && scrubForward[0] <= 0.05 && scrubForward.at(-1) >= 0.95,
      `${scrubForward.length} pts: ${scrubForward[0].toFixed(2)} -> ${scrubForward.at(-1).toFixed(2)}`,
    );
    check(
      "desktop 3x2 joined panel corners stay within <= 1px across 15 forward scrub points",
      worstForwardGap <= 1.0,
      `worst=${worstForwardDetail}`,
    );

    // Verify embedded components inside the unfolded opening sheet are genuinely usable
    await page.getByTestId("opening-stamp-btn").click();
    check(
      "unfolded opening FoldField unfolds validation error when submitted empty",
      Boolean(
        await waitFor(
          async () => (await page.getByTestId("opening-field-input").getAttribute("aria-invalid")) === "true",
        ),
      ),
    );
    await page.getByTestId("opening-field-input").fill("K-09");
    await page.getByTestId("opening-stamp-btn").click();
    check(
      "unfolded opening FoldField + FoldButton stamps live proof",
      Boolean(await waitFor(() => page.getByTestId("opening-stamped-status").isVisible())),
    );

    const openingCard = openingStage.locator('[data-fold-component="card"]').first();
    await openingCard.getByRole("button", { name: /Turn over/i }).first().click();
    check(
      "unfolded opening FoldCard flips and marks front face inert",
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

    // Scrub opening slowly back to 0 (15 points) and verify corner join in reverse
    const scrubBackward = [];
    let worstBackwardGap = 0;
    let worstBackwardDetail = "";
    for (let i = STEPS; i >= 0; i--) {
      const frac = i / STEPS;
      const y = Math.max(0, Math.round(trackMetrics.topY + frac * trackMetrics.travel));
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(45);
      const p = await readProgress();
      scrubBackward.push(p);
      const { maxGap, worstPair } = await measureOpeningCornerGap(page, "3x2");
      if (maxGap > worstBackwardGap) {
        worstBackwardGap = maxGap;
        worstBackwardDetail = `${maxGap.toFixed(2)}px (${worstPair} at p=${p.toFixed(2)})`;
      }
    }
    const monotonicBackward = scrubBackward.every((v, i) => i === 0 || v <= scrubBackward[i - 1] + 0.01);
    check(
      "desktop opening scrubs back to folded packet (1 -> 0) smoothly",
      monotonicBackward && scrubBackward.at(-1) <= 0.05,
      `${scrubBackward.length} pts: ${scrubBackward[0].toFixed(2)} -> ${scrubBackward.at(-1).toFixed(2)}`,
    );
    check(
      "desktop 3x2 joined panel corners stay within <= 1px across 15 backward scrub points",
      worstBackwardGap <= 1.0,
      `worst=${worstBackwardDetail}`,
    );

    // Object Index: 9 folded-paper tiles
    const tileCount = await page.locator("[data-index-tile]").count();
    check("Object Index renders all 9 folded-paper tiles", tileCount === 9, `count=${tileCount}`);

    // Corner "Code and props" toggles: all 11 start closed by default
    const refToggles = page.locator('[data-testid^="ref-toggle-"]');
    const refCount = await refToggles.count();
    const allRefClosed = await refToggles.evaluateAll((els) =>
      els.every((el) => el.getAttribute("aria-expanded") === "false"),
    );
    check(
      "All 11 corner 'Code and props' controls start closed by default",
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

    // Scene 02: FoldCard (turn + inert swap + external controlled toggle + corner ReferenceToggle)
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
      "Scene 02 controlled FoldCard synchronizes with external toggle",
      Boolean(await waitFor(async () => /Turn to dyed back/i.test((await controlledToggle.textContent()) ?? ""))),
    );

    const cardRefBtn = page.getByTestId("ref-toggle-fold-card");
    await cardRefBtn.click();
    check(
      "Corner 'Code and props' control unfolds reference panel on click",
      Boolean(
        await waitFor(async () => (await cardRefBtn.getAttribute("aria-expanded")) === "true"),
      ),
    );
    await cardRefBtn.click();

    // Scene 03: FoldDialog (controlled envelope letter + dynamic postscript + stacked LIFO Escape + uncontrolled)
    const dialogSection = page.locator("#fold-dialog");
    await dialogSection.scrollIntoViewIfNeeded();
    const openControlled = page.getByTestId("open-controlled-dialog");
    await openControlled.click();
    const letterDialog = page.getByRole("dialog", { name: /Winter Kozo Proofing Letter/i });
    check(
      "Scene 03 controlled FoldDialog opens and locks root scroll without breaking sticky",
      Boolean(
        await waitFor(
          async () =>
            (await letterDialog.isVisible()) &&
            (await page.evaluate(
              () =>
                document.documentElement.style.overflow === "hidden" &&
                document.body.style.overflow === "",
            )),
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
    const stackedDialog = page.getByRole("dialog", { name: /Wax seal check/i });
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
            (await page.evaluate(
              () =>
                document.documentElement.style.overflow === "hidden" &&
                document.body.style.overflow === "",
            )),
        ),
      ),
    );
    await page.keyboard.press("Escape");
    check(
      "Second Escape closes letter dialog, restores root scroll, and returns focus",
      Boolean(
        await waitFor(async () => {
          const closed = !(await letterDialog.isVisible());
          const unlocked = await page.evaluate(
            () =>
              document.documentElement.style.overflow === "" &&
              document.body.style.overflow === "",
          );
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

    // Scene 05: FoldTabs (leporello ArrowRight / End / Home + inert panels)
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
    check("Scene 05 FoldTabs End selects Tengujo leaf", (await tabs.nth(3).getAttribute("aria-selected")) === "true");
    await page.keyboard.press("Home");
    check("Scene 05 FoldTabs Home selects Kozo leaf", (await tabs.nth(0).getAttribute("aria-selected")) === "true");

    // Scene 06: FoldAccordion (timetable dynamic height + inert collapsed row)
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

    // Scene 07: FoldField (single slip + folded-back error edge)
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

    // Scene 08: FoldButton (monumental button + press counter)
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
    await page.goto(`${BASE}/foundation/components#fold-card-reference`, { waitUntil: "networkidle" });
    check(
      "Hash link #fold-card-reference auto-opens FoldCard reference panel",
      Boolean(
        await waitFor(
          async () =>
            (await page.getByTestId("ref-toggle-fold-card").getAttribute("aria-expanded")) === "true",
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
    await rmPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
    await rmPage.getByTestId("opening-packet-trigger").click();
    check(
      "Reduced motion opening unfolds cleanly via cross-fade and reveals live controls",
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
    await noJsPage.goto(`${BASE}/foundation/components`, { waitUntil: "domcontentloaded" });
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
    await tabPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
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

    // 5. Phone 390px screenshots + 1x4 drag corner-join check + height budget + overflow & spill check
    console.log("\n[5/6] Phone 390px checks, 1x4 drag corner join, height budget & screenshots");
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    const mobErr = attachErrorCollector(mobPage);
    await mobPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
    const mobMetrics = await mobPage.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      height: document.documentElement.scrollHeight,
    }));
    check("390px: no horizontal overflow", mobMetrics.overflow <= 0, `overflow ${mobMetrics.overflow}px`);
    check(
      "390px: total height is clearly shorter than previous 15,912 px",
      mobMetrics.height < 13000,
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

    // Phone 1x4 drag scrub forward & backward across 12 points each, checking all 6 shared corners
    const mobStage = mobPage.getByTestId("opening-sheet");
    await mobStage.scrollIntoViewIfNeeded();
    const box = await mobStage.boundingBox();
    let worstMobGap = 0;
    let worstMobDetail = "";
    let mobMaxP = 0;
    if (box) {
      const startX = box.x + 36;
      const y = box.y + box.height * 0.5;
      const dragDist = Math.min(260, box.width - 60);
      await mobPage.mouse.move(startX, y);
      await mobPage.mouse.down();
      for (let i = 1; i <= 12; i++) {
        await mobPage.mouse.move(startX + (dragDist * i) / 12, y);
        await mobPage.waitForTimeout(25);
        const p = Number((await mobStage.getAttribute("data-fold-progress")) ?? "0");
        mobMaxP = Math.max(mobMaxP, p);
        const { maxGap, worstPair } = await measureOpeningCornerGap(mobPage, "1x4");
        if (maxGap > worstMobGap) {
          worstMobGap = maxGap;
          worstMobDetail = `${maxGap.toFixed(2)}px (${worstPair} fwd p=${p.toFixed(2)})`;
        }
      }
      for (let i = 11; i >= 0; i--) {
        await mobPage.mouse.move(startX + (dragDist * i) / 12, y);
        await mobPage.waitForTimeout(25);
        const p = Number((await mobStage.getAttribute("data-fold-progress")) ?? "0");
        const { maxGap, worstPair } = await measureOpeningCornerGap(mobPage, "1x4");
        if (maxGap > worstMobGap) {
          worstMobGap = maxGap;
          worstMobDetail = `${maxGap.toFixed(2)}px (${worstPair} rev p=${p.toFixed(2)})`;
        }
      }
      await mobPage.mouse.up();
    }
    check(
      "phone 1x4 packet drags open and keeps all 6 shared corners within <= 1px both ways",
      mobMaxP >= 0.7 && worstMobGap <= 1.0,
      `maxP=${mobMaxP.toFixed(2)}, worst=${worstMobDetail}`,
    );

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

    // 7. Opening containment across 6 widths, outline integrity, swap parity, & dark-theme lifted corner
    console.log(
      "\n[7/7] Opening vs #index containment (6 widths + error slip), outline integrity, swap parity & dark corner",
    );

    const SIX_VIEWPORTS = [
      { name: "360x740", width: 360, height: 740, phone: true },
      { name: "390x844", width: 390, height: 844, phone: true },
      { name: "430x932", width: 430, height: 932, phone: true },
      { name: "768x1024", width: 768, height: 1024, phone: false },
      { name: "1024x768", width: 1024, height: 768, phone: false },
      { name: "1440x900", width: 1440, height: 900, phone: false },
    ];

    for (const vp of SIX_VIEWPORTS) {
      const vCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const vPage = await vCtx.newPage();
      await vPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
      await vPage.getByTestId("opening-sheet").waitFor();

      // Measure scroll 0 (closed) — including folded/hidden layers!
      const atZero = await measureOpeningVsIndex(vPage);
      check(
        `${vp.name} scroll=0: no opening layer (visible or hidden/folded) passes top of #index`,
        atZero.maxAnyPast <= 0.5 && !atZero.hasInnerScroll,
        `visiblePast=${atZero.maxVisiblePast.toFixed(1)}px (${atZero.worstVisible || "none"}), anyPast=${atZero.maxAnyPast.toFixed(1)}px (${atZero.worstAny || "none"}), innerScroll=${atZero.hasInnerScroll}`,
      );

      // Walk every 300px of scroll through #top up to #index top
      const scrollEnd = await vPage.evaluate(() => {
        const idx = document.getElementById("index");
        return idx ? Math.max(0, Math.round(idx.getBoundingClientRect().top + window.scrollY)) : 1200;
      });
      let worstScrollVisible = 0;
      let worstScrollDetail = "";
      let innerScrollSeen = false;
      for (let y = 0; y <= scrollEnd; y += 300) {
        await vPage.evaluate((pos) => window.scrollTo(0, pos), y);
        await vPage.waitForTimeout(45);
        const m = await measureOpeningVsIndex(vPage);
        if (m.hasInnerScroll) innerScrollSeen = true;
        if (m.maxVisiblePast > worstScrollVisible) {
          worstScrollVisible = m.maxVisiblePast;
          worstScrollDetail = `y=${y}: ${m.worstVisible}`;
        }
      }
      check(
        `${vp.name} every 300px through opening: no visible content passes top of #index`,
        worstScrollVisible <= 0.5 && !innerScrollSeen,
        `maxVisiblePast=${worstScrollVisible.toFixed(1)}px (${worstScrollDetail || "clean"}), innerScroll=${innerScrollSeen}`,
      );

      // Unfold the sheet completely and check containment + outline
      if (vp.phone) {
        const readP = async () =>
          Number((await vPage.getByTestId("opening-sheet").getAttribute("data-fold-progress")) ?? "0");
        if ((await readP()) < 0.995) {
          const trig = vPage.getByTestId("opening-packet-trigger");
          if (await trig.isVisible()) {
            await trig.click({ force: true });
            await waitFor(async () => (await readP()) >= 0.995, { timeout: 1500 });
          }
        }
        if ((await readP()) < 0.995) {
          const box = await vPage.getByTestId("opening-sheet").boundingBox();
          if (box) {
            const span = Math.max(180, box.width * 0.38);
            const sx = box.x + 16;
            const sy = box.y + Math.min(box.height * 0.5, 220);
            await vPage.mouse.move(sx, sy);
            await vPage.mouse.down();
            await vPage.mouse.move(sx + span * 1.15, sy, { steps: 10 });
            await vPage.mouse.up();
          }
          await waitFor(async () => (await readP()) >= 0.995, { timeout: 2000 });
        }
        await vPage.waitForTimeout(80);
      } else {
        const endScroll = await vPage.evaluate(() => {
          const track = document.getElementById("top");
          const sticky = track?.firstElementChild;
          const rect = track.getBoundingClientRect();
          const stickyH = sticky instanceof HTMLElement ? sticky.offsetHeight : window.innerHeight - 64;
          const travel = Math.max(120, rect.height - stickyH);
          return Math.max(0, Math.round(rect.top + window.scrollY - 64 + travel));
        });
        await vPage.evaluate((pos) => window.scrollTo(0, pos), endScroll);
        await waitFor(
          async () =>
            Number((await vPage.getByTestId("opening-sheet").getAttribute("data-fold-progress")) ?? "0") >=
            0.995,
          { timeout: 3000 },
        );
        await vPage.waitForTimeout(80);
      }

      const openedMeasure = await measureOpeningVsIndex(vPage);
      const horizOverflow = await vPage.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      check(
        `${vp.name} opened sheet: stays above #index without inner scrollbar or horizontal overflow`,
        openedMeasure.maxVisiblePast <= 0.5 && !openedMeasure.hasInnerScroll && horizOverflow <= 0,
        `maxVisiblePast=${openedMeasure.maxVisiblePast.toFixed(1)}px (${openedMeasure.worstVisible || "clean"}), horizOverflow=${horizOverflow}px`,
      );

      const outline = await measureOpeningOutline(vPage);
      check(
        `${vp.name} opened sheet: outline encloses all content with bottom edge`,
        outline.ok,
        `borderBottom=${outline.bottomBorder}px, maxOver=${outline.maxOverBottom.toFixed(1)}px (${outline.worstChild || "none"}), clipped=${outline.clippedByAncestor}`,
      );

      // Tablet specific scroll=1300 check
      if (vp.width === 768) {
        await vPage.evaluate(() => window.scrollTo(0, 1300));
        await vPage.waitForTimeout(80);
        const tab1300 = await measureOpeningOutline(vPage);
        check(
          "768x1024 scroll=1300: opened sheet outline encloses form panel with bottom edge",
          tab1300.ok,
          `borderBottom=${tab1300.bottomBorder}px, maxOver=${tab1300.maxOverBottom.toFixed(1)}px (${tab1300.worstChild || "none"}), clipped=${tab1300.clippedByAncestor}`,
        );
        await vPage.screenshot({ path: join(SHOTS_DIR, "opened-768.png"), fullPage: false });
      }

      if (vp.width === 1440) {
        await vPage.screenshot({ path: join(SHOTS_DIR, "opened-1440.png"), fullPage: false });
      }

      // Phone widths: open empty-field error slip and verify sheet still stays above #index & enclosed
      if (vp.phone) {
        if (vp.width === 390) {
          // Scroll to show the opened sheet and the boundary with #index
          const sheetTop = await vPage.evaluate(() => {
            const s = document.querySelector('[data-testid="opening-sheet"]');
            return s ? Math.max(0, Math.round(s.getBoundingClientRect().top + window.scrollY - 72)) : 0;
          });
          await vPage.evaluate((y) => window.scrollTo(0, y), sheetTop);
          await vPage.waitForTimeout(60);
          await vPage.screenshot({ path: join(SHOTS_DIR, "opened-390.png"), fullPage: false });
        }

        const stampBtn = vPage.getByTestId("opening-stamp-btn");
        if (await stampBtn.isVisible()) {
          await stampBtn.click();
          await waitFor(
            async () => (await vPage.getByTestId("opening-field-input").getAttribute("aria-invalid")) === "true",
          );
          await vPage.waitForTimeout(350);
          const errMeasure = await measureOpeningVsIndex(vPage);
          const errOutline = await measureOpeningOutline(vPage);
          const phoneTypo = await auditTypographyAndCopy(vPage);
          check(
            `${vp.name} opened sheet with error slip: stays above #index, outline encloses all, text >= 14px`,
            errMeasure.maxVisiblePast <= 0.5 &&
              !errMeasure.hasInnerScroll &&
              errOutline.ok &&
              phoneTypo.smallNodes.length === 0,
            `past=${errMeasure.maxVisiblePast.toFixed(1)}px (${errMeasure.worstVisible || "clean"}), outlineOver=${errOutline.maxOverBottom.toFixed(1)}px, smallText=${phoneTypo.smallNodes.length}`,
          );
        } else {
          check(`${vp.name} opened sheet with error slip: stays above #index, outline encloses all, text >= 14px`, false, "stamp button not visible after unfold");
        }
      }

      await vCtx.close();
    }

    // Swap parity check at 1440x900 (desktop 3x2)
    {
      const sCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const sPage = await sCtx.newPage();
      await sPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
      const stage = sPage.getByTestId("opening-sheet");
      await stage.waitFor();

      const tm = await sPage.evaluate(() => {
        const track = document.getElementById("top");
        const sticky = track?.firstElementChild;
        const rect = track.getBoundingClientRect();
        const stickyH = sticky instanceof HTMLElement ? sticky.offsetHeight : window.innerHeight - 64;
        return {
          topY: rect.top + window.scrollY - 64,
          travel: Math.max(120, rect.height - stickyH),
        };
      });

      // Scroll to p ~ 0.96 (just before swap, all 3x2 panels at 0 deg)
      await sPage.evaluate((y) => window.scrollTo(0, y), Math.round(tm.topY + tm.travel * 0.96));
      await sPage.waitForTimeout(80);
      const pBefore = Number((await stage.getAttribute("data-fold-progress")) ?? "0");
      const beforeSnap = await snapshotOpeningElements(sPage, "mirror-3x2");

      // Scroll to p = 1.0 (just after swap to live)
      await sPage.evaluate((y) => window.scrollTo(0, y), Math.round(tm.topY + tm.travel));
      await sPage.waitForTimeout(80);
      const pAfter = Number((await stage.getAttribute("data-fold-progress")) ?? "0");
      const afterSnap = await snapshotOpeningElements(sPage, "live");

      const desktopKeys = [
        "card",
        "cardHeading",
        "stampHeading",
        "brandHeading",
        "field",
        "turnOver",
        "stampBtn",
        "foldPacketBtn",
        "specimenBtn",
      ];
      const desktopDiffs = diffSnapshots(beforeSnap, afterSnap, desktopKeys);
      const desktopBgMatch = Boolean(beforeSnap.cardBg && beforeSnap.cardBg === afterSnap.cardBg);
      const desktopIconsMatch =
        beforeSnap.turnOverIcons === afterSnap.turnOverIcons &&
        afterSnap.turnOverIcons >= 1 &&
        beforeSnap.specimenBtnIcons === afterSnap.specimenBtnIcons &&
        afterSnap.specimenBtnIcons >= 1;
      const desktopMin44 =
        (afterSnap.turnOver?.h ?? 0) >= 44 &&
        (afterSnap.stampBtn?.h ?? 0) >= 44 &&
        (afterSnap.foldPacketBtn?.h ?? 0) >= 44 &&
        (afterSnap.specimenBtn?.h ?? 0) >= 44 &&
        (afterSnap.field?.h ?? 0) >= 44;

      check(
        `1440x900 swap parity (p=${pBefore.toFixed(3)} -> ${pAfter.toFixed(3)}): rects within <= 0.5px`,
        desktopDiffs.length === 0,
        desktopDiffs.length ? desktopDiffs.join("; ") : "all 9 elements <= 0.5px",
      );
      check(
        "1440x900 swap parity: card face colour, icons (Turn over & Specimen), and live controls >= 44px match",
        desktopBgMatch && desktopIconsMatch && desktopMin44,
        `bg(${beforeSnap.cardBg} vs ${afterSnap.cardBg}), icons(turn=${beforeSnap.turnOverIcons}/${afterSnap.turnOverIcons}, spec=${beforeSnap.specimenBtnIcons}/${afterSnap.specimenBtnIcons}), heights(stamp=${afterSnap.stampBtn?.h}, turn=${afterSnap.turnOver?.h}, fold=${afterSnap.foldPacketBtn?.h}, spec=${afterSnap.specimenBtn?.h}, field=${afterSnap.field?.h})`,
      );
      await sCtx.close();
    }

    // Swap parity check at 390x844 (phone 1x4)
    {
      const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const mPage = await mCtx.newPage();
      await mPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
      const stage = mPage.getByTestId("opening-sheet");
      await stage.waitFor();
      await stage.scrollIntoViewIfNeeded();

      // Drag horizontally to p ~ 0.985 (all 1x4 panels flat at 0 deg, just before 0.992 swap)
      const box = await stage.boundingBox();
      let pBefore = 0;
      let beforeSnap = null;
      if (box) {
        const span = Math.max(180, box.width * 0.38);
        const startX = box.x + 24;
        const y = box.y + Math.min(box.height * 0.5, 220);
        await mPage.mouse.move(startX, y);
        await mPage.mouse.down();
        await mPage.mouse.move(startX + span * 0.985, y, { steps: 10 });
        await mPage.waitForTimeout(40);
        pBefore = Number((await stage.getAttribute("data-fold-progress")) ?? "0");
        beforeSnap = await snapshotOpeningElements(mPage, "mirror-1x4");
        await mPage.mouse.move(startX + span * 1.15, y, { steps: 4 });
        await mPage.mouse.up();
      }
      await waitFor(
        async () => Number((await stage.getAttribute("data-fold-progress")) ?? "0") >= 0.995,
        { timeout: 3000 },
      );
      await mPage.waitForTimeout(80);
      const pAfter = Number((await stage.getAttribute("data-fold-progress")) ?? "0");
      const afterSnap = await snapshotOpeningElements(mPage, "live");

      const mobileKeys = [
        "card",
        "cardHeading",
        "stampHeading",
        "brandHeading",
        "field",
        "turnOver",
        "stampBtn",
        "foldPacketBtn",
      ];
      const mobileDiffs = beforeSnap ? diffSnapshots(beforeSnap, afterSnap, mobileKeys) : ["drag failed"];
      const mobileBgMatch = Boolean(beforeSnap?.cardBg && beforeSnap.cardBg === afterSnap.cardBg);
      const mobileIconsMatch =
        beforeSnap?.turnOverIcons === afterSnap.turnOverIcons && afterSnap.turnOverIcons >= 1;
      const mobileMin44 =
        (afterSnap.turnOver?.h ?? 0) >= 44 &&
        (afterSnap.stampBtn?.h ?? 0) >= 44 &&
        (afterSnap.foldPacketBtn?.h ?? 0) >= 44 &&
        (afterSnap.field?.h ?? 0) >= 44;

      check(
        `390x844 swap parity (p=${pBefore.toFixed(3)} -> ${pAfter.toFixed(3)}): rects within <= 0.5px`,
        pBefore >= 0.96 && pBefore < 0.992 && mobileDiffs.length === 0,
        mobileDiffs.length ? mobileDiffs.join("; ") : "all 8 elements <= 0.5px",
      );
      check(
        "390x844 swap parity: card face colour, Turn over icon, and live controls >= 44px match",
        mobileBgMatch && mobileIconsMatch && mobileMin44,
        `bg(${beforeSnap?.cardBg} vs ${afterSnap.cardBg}), turnIcons=${beforeSnap?.turnOverIcons}/${afterSnap.turnOverIcons}, heights(stamp=${afterSnap.stampBtn?.h}, turn=${afterSnap.turnOver?.h}, fold=${afterSnap.foldPacketBtn?.h}, field=${afterSnap.field?.h})`,
      );
      await mCtx.close();
    }

    // Dark theme lifted corner contrast & screenshots at 1440, 768, 390
    for (const vp of [
      { width: 1440, height: 900, file: "dark-1440.png", grid: "3x2", panel: "p11" },
      { width: 768, height: 1024, file: "dark-768.png", grid: "3x2", panel: "p11" },
      { width: 390, height: 844, file: "dark-390.png", grid: "1x4", panel: "m3" },
    ]) {
      const dCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const dPage = await dCtx.newPage();
      await dPage.goto(`${BASE}/foundation/components`, { waitUntil: "networkidle" });
      await dPage.getByTestId("paper-controls-trigger").click();
      await dPage.getByTestId("color-mode-toggle").click();
      await dPage.keyboard.press("Escape");
      await waitFor(
        async () =>
          (await dPage.getByTestId("paper-controls-trigger").getAttribute("aria-expanded")) === "false" &&
          !(await dPage.getByTestId("paper-controls-panel").isVisible()),
      );
      await dPage.waitForTimeout(260);
      await dPage.screenshot({ path: join(SHOTS_DIR, vp.file), fullPage: false });

      if (vp.width === 1440) {
        const cornerInfo = await dPage.evaluate((panel) => {
          const cover = document.querySelector(`[data-opening-panel="${panel}"] [data-panel-face="dye"]`);
          if (!cover) return { error: "missing cover" };
          const bodyBg = getComputedStyle(cover).backgroundColor;
          // Lifted top-right corner span
          const corner =
            cover.querySelector("[data-packet-corner]") ||
            [...cover.querySelectorAll("span")].find((s) =>
              getComputedStyle(s).backgroundImage.includes("linear-gradient"),
            );
          if (!corner) return { error: "missing corner" };
          const bgImg = getComputedStyle(corner).backgroundImage;
          // Extract first rgb(...) stop from the 45deg gradient (the lifted underside flap)
          const matches = [...bgImg.matchAll(/rgba?\(\s*[\d.]+[,\s]+[\d.]+[,\s]+[\d.]+(?:\s*[,/]\s*[\d.]+)?\s*\)/g)];
          const flapColor = matches[0]?.[0] ?? getComputedStyle(corner).backgroundColor;
          return { bodyBg, flapColor, bgImg };
        }, vp.panel);
        const bodyRgb = parseRgb(cornerInfo.bodyBg);
        const flapRgb = parseRgb(cornerInfo.flapColor);
        const ratio = bodyRgb && flapRgb ? contrastRatio(bodyRgb, flapRgb) : 0;
        check(
          "Dark theme closed packet lifted corner is clearly readable (contrast >= 4.5:1)",
          ratio >= 4.5,
          `contrast=${ratio.toFixed(2)}:1 (body=${cornerInfo.bodyBg}, corner=${cornerInfo.flapColor})`,
        );
      }
      await dCtx.close();
    }
    await runStockContrast(browser);
    await runSheetTokenChecks(browser);
    await runOverlayChecks(browser);
    await runFixtureChecks(browser);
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
