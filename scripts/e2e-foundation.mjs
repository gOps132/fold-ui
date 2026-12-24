#!/usr/bin/env node
// Checks for the registry components on the noindex fixture route
// /fixtures/foundation: stock shadcn themes, portaled and stacked dialogs,
// card focus, tabs fallback and touch targets.
//
//   BASE_URL=http://localhost:3300 node scripts/e2e-foundation.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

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
  await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body><button class="fold-btn" id="b">Plain</button></body></html>`);
  for (const state of ["at rest", "on hover"]) {
    if (state === "on hover") {
      await page.locator("#b").hover();
      await page.waitForTimeout(400);
    }
    const ear = await page.locator("#b").evaluate((el) => getComputedStyle(el, "::after").transform);
    const m = ear.match(/matrix\(([^)]+)\)/)?.[1].split(",").map(Number);
    check(`CSS button dog-ear ${state} is a rotation (no scale)`, !!m && Math.abs(Math.hypot(m[0], m[1]) - 1) < 0.01, ear);
  }
  await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body><div class="fold-sheet" id="s">x</div></body></html>`);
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
  // The React button lifts a corner; the CSS-only button keeps the dog-ear.
  const peel = () => page.locator("#fx-sm").evaluate((el) => {
    const flap = el.closest("[data-fold-peel]") ?? el;
    const svg = flap.parentElement.querySelector("svg");
    return { peel: el.hasAttribute("data-fold-peel"), shown: !!svg && getComputedStyle(svg).visibility === "visible" };
  });
  const rest = await peel();
  check("Button corner lies flat at rest", rest.peel && !rest.shown, JSON.stringify(rest));
  await page.locator("#fx-sm").hover();
  await page.waitForTimeout(600);
  const lifted = await peel();
  check("Button corner lifts on hover", lifted.shown, JSON.stringify(lifted));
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

// Inverted paper (tooltip, chosen option, toast) stays readable in dark.
// The landing page is light only, so this runs on the fixtures, which keep the dark paper.
async function runInvertedPaperContrast(browser) {
  console.log("\n[dark] Inverted paper contrast");
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto(FX, { waitUntil: "networkidle" });
    const surface = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--fold-surface").trim());
    const light = await surface();
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    check(`${width} .dark changes the paper`, (await surface()) !== light, light);
    for (const [name, show, selector] of [
      ["tooltip", () => page.locator("#fx-tip-trigger").focus(), '[role="tooltip"]'],
      ["select", () => page.getByRole("button", { name: /Fixture paper/ }).press("ArrowDown"), '[role="option"][aria-selected="true"]'],
      ["toast", () => page.locator("#fx-toast-trigger").press("Enter"), "[data-fold-toast]"],
    ]) {
      await show();
      await page.waitForTimeout(1500);
      const ratio = await page.evaluate((selector) => {
        const luminance = (rgb) =>
          rgb.match(/[\d.]+/g).slice(0, 3)
            .map((v) => v / 255)
            .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
            .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const painted = (n) => getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)";
        // Every painted surface that holds its own text.
        const seen = [...document.querySelectorAll(selector)]
          .flatMap((root) => [root, ...root.querySelectorAll("*")])
          .filter((n) => n.checkVisibility({ visibilityProperty: true }) && [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()))
          .map((n) => {
            let under = n;
            while (under && !painted(under)) under = under.parentElement;
            const [a, b] = [luminance(getComputedStyle(n).color), luminance(getComputedStyle(under).backgroundColor)];
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          });
        return seen.length ? Math.min(...seen) : 0;
      }, selector);
      check(`${width} dark ${name}: text contrast >= 4.5:1`, ratio >= 4.5, `${ratio.toFixed(2)}:1`);
      await page.keyboard.press("Escape");
    }
    await ctx.close();
  }
}

async function run() {
  const browser = await chromium.launch({ headless: true });

  try {
    await runStockContrast(browser);
    await runSheetTokenChecks(browser);
    await runOverlayChecks(browser);
    await runFixtureChecks(browser);
    await runInvertedPaperContrast(browser);
  } finally {
    await browser.close();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
