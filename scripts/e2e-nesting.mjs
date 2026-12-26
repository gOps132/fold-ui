// Nested layers on /fixtures/nesting.
// Keyboard: one Escape closes only the topmost layer and focus goes back to that layer's trigger.
// Mouse, with motion on and reduced: every inner layer can be picked from, a plain click leaves
// the outer layer where it was, and the sheet and drawer still drag to close.
//
//   BASE_URL=http://localhost:3300 node scripts/e2e-nesting.mjs [outer] [inner]
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3300").replace(/\/$/, "");
const [onlyOuter, onlyInner] = process.argv.slice(2);

/** Outer layers. The drawer is a disclosure panel: Escape never closes it. */
const OUTERS = ["dialog", "controlled-dialog", "sheet", "drawer", "alert-dialog", "command-dialog", "sidebar"];
const expanded = '[data-inner] [aria-expanded="true"]';
/** For each inner overlay: its trigger, the key that opens it, and what shows it is open. */
const INNERS = {
  popover: { trigger: "[data-inner-trigger]", key: "Enter", open: expanded },
  "date-picker": { trigger: '[data-inner] [data-slot="date-picker-trigger"]', key: "Enter", open: expanded },
  menu: { trigger: "[data-inner] button[aria-expanded]", key: "Enter", open: expanded },
  "context-menu": { trigger: "[data-inner-trigger]", key: "Shift+F10", open: expanded },
  menubar: { trigger: '[data-inner] [data-slot="menubar-trigger"]', key: "Enter", open: expanded },
  "navigation-menu": { trigger: '[data-inner] [data-slot="navigation-menu-trigger"]', key: "ArrowDown", open: expanded },
  select: { trigger: "[data-inner] button[aria-expanded]", key: "ArrowDown", open: expanded },
  combobox: { trigger: '[data-inner] input[role="combobox"]', key: "ArrowDown", open: expanded },
  "hover-card": { trigger: "[data-inner-trigger]", key: null, open: expanded },
  breadcrumb: { trigger: "[data-inner] button[aria-expanded]", key: "Enter", open: expanded },
  tooltip: { trigger: "[data-inner-trigger]", key: null, open: '[data-state="open"] > [role="tooltip"], [role="tooltip"][data-state="open"]' },
};

// The sidebar renders its content twice, the desktop copy hidden: act on the one on screen.
const shown = (page, selector) => page.locator(selector).filter({ visible: true }).first();
const isFocused = (page, selector) => shown(page, selector).evaluate((el) => document.activeElement === el);
// A closing layer stays visible while it folds, so read its state, not its box.
const outerOpen = (page, outer) =>
  outer.startsWith("drawer")
    ? page.locator('[data-outer-trigger][aria-expanded="true"]').count()
    : page.evaluate(() => [...document.querySelectorAll('[aria-modal="true"]')].filter((el) => el.closest("[data-state]")?.dataset.state === "open").length);

async function report(name, check) {
  const fails = await check().catch((e) => [`error: ${e.message.split("\n")[0]}`]);
  if (fails.length) failed += 1;
  console.log(`${fails.length ? "FAIL" : "ok  "} ${name}${fails.length ? `: ${fails.join("; ")}` : ""}`);
}

async function run(page, outer, inner) {
  const spec = INNERS[inner];
  await page.goto(`${BASE}/fixtures/nesting?outer=${outer}&inner=${inner}`);
  await page.locator("main[data-ready]").waitFor();
  await page.locator("[data-outer-trigger]").focus();
  await page.keyboard.press("Enter");
  const field = shown(page, "[data-outer-field]");
  await field.waitFor();
  await page.waitForTimeout(400);
  await field.focus();
  await page.keyboard.type("kept");
  await shown(page, spec.trigger).focus();
  if (spec.key) await page.keyboard.press(spec.key);
  await page.locator(spec.open).first().waitFor({ state: "attached", timeout: 3000 });
  await page.waitForTimeout(400);

  const fails = [];
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  if (await page.locator(spec.open).count()) fails.push("inner stayed open");
  if (!(await outerOpen(page, outer))) fails.push("first Escape closed the outer layer too");
  else {
    if ((await field.inputValue()) !== "kept") fails.push("typed text lost");
    if (!(await isFocused(page, spec.trigger))) fails.push("focus not on the inner trigger");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    if (outer !== "drawer") {
      if (await outerOpen(page, outer)) fails.push("second Escape left the outer layer open");
      else if (!(await isFocused(page, "[data-outer-trigger]"))) fails.push("focus not on the outer trigger");
    }
  }
  return fails;
}

/** Inner layers that are picked from with the mouse, and what shows the pick landed. */
const picked = (page, name) => page.locator(`main[data-picked="${name}"]`).count();
const PICKS = {
  select: { item: '[role="option"]:has-text("Gampi")', done: async (page) => /Gampi/.test(await shown(page, "[data-inner] button[aria-expanded]").innerText()) },
  combobox: { item: '[role="option"]:has-text("Gampi")', done: async (page) => (await shown(page, INNERS.combobox.trigger).inputValue()) === "Gampi" },
  menu: { item: '[role="menuitem"]:has-text("Duplicate")', done: (page) => picked(page, "menu") },
  menubar: { item: '[role="menuitem"]:has-text("New sheet")', done: (page) => picked(page, "menubar") },
  "date-picker": { item: '[role="grid"] button:text-is("20")', done: async (page) => /20/.test((await shown(page, INNERS["date-picker"].trigger).innerText()).replace(/2026/g, "")) },
  "context-menu": { item: '[role="menuitem"]:has-text("Duplicate")', button: "right", done: (page) => picked(page, "context-menu") },
};

const flapMoved = (page) =>
  page.locator(".fold-sidesheet-flap").first().evaluate((el) => {
    const m = getComputedStyle(el).transform;
    return !(m === "none" || new DOMMatrix(m).isIdentity);
  });

async function openOuter(page, outer, inner) {
  await page.goto(`${BASE}/fixtures/nesting?outer=${outer}&inner=${inner}`);
  await page.locator("main[data-ready]").waitFor();
  await page.locator("[data-outer-trigger]").click();
  await shown(page, "[data-outer-field]").waitFor();
  await page.waitForTimeout(700);
}

async function pick(page, outer, inner) {
  const spec = PICKS[inner];
  await openOuter(page, outer, inner);
  await shown(page, INNERS[inner].trigger).click({ button: spec.button ?? "left", timeout: 3000 });
  const item = shown(page, spec.item);
  await item.waitFor({ timeout: 3000 });
  await page.waitForTimeout(500);
  // A real click where the item is drawn, scrolled to first if it is below the fold.
  await item.click({ timeout: 3000 });
  await page.waitForTimeout(600);
  const fails = [];
  if (!(await spec.done(page))) fails.push("the pick did not land");
  if (await page.locator(expanded).count()) fails.push("inner stayed open");
  if (!(await outerOpen(page, outer))) fails.push("outer layer closed");
  if (outer === "sheet" && (await flapMoved(page))) fails.push("sheet moved");
  return fails;
}

/** Drag from the middle of `from` by (dx, dy), with the mouse or with one finger. */
async function drag(page, from, dx, dy, input) {
  const box = await from.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (input === "mouse") {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
  } else {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await touch("touchStart", [{ x, y }]);
    for (let i = 1; i <= 8; i += 1) await touch("touchMove", [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }]);
    await touch("touchEnd", []);
  }
  await page.waitForTimeout(700);
}

/** Drag-to-close: far enough closes, a click or a short drag does not. */
const DRAGS = {
  sheet: {
    handle: '[data-slot="sheet-title"]',
    cases: [
      { name: "click", dx: 0, dy: 0, open: true },
      { name: "3px wobble", dx: 3, dy: 0, open: true },
      { name: "short drag", dx: 40, dy: 0, open: true },
      { name: "far drag", dx: 200, dy: 0, open: false },
      { name: "released past the window edge", dx: 900, dy: 0, open: false },
      // The sheet is on the right: this ends on the backdrop, outside the sheet.
      { name: "released on the backdrop", dx: -700, dy: 0, open: true },
    ],
  },
  "drawer-pull": {
    handle: ".fold-drawer-pull",
    // A press on the handle is its toggle, so only drags are checked.
    cases: [
      { name: "short drag", dx: 0, dy: -6, open: true },
      { name: "far drag", dx: 0, dy: -400, open: false },
    ],
  },
};

async function dragCase(page, outer, spec, c, input) {
  await openOuter(page, outer, "select");
  await drag(page, shown(page, spec.handle), c.dx, c.dy, input);
  const open = Boolean(await outerOpen(page, outer));
  if (open !== c.open) return [c.open ? "closed the outer layer" : "left the outer layer open"];
  if (open && outer === "sheet" && (await flapMoved(page))) return ["sheet left out of place"];
  return [];
}

const browser = await chromium.launch();
let failed = 0;
for (const outer of OUTERS.filter((o) => !onlyOuter || o === onlyOuter)) {
  // The sidebar is only a modal layer on a narrow screen.
  const viewport = outer === "sidebar" ? { width: 390, height: 780 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  for (const inner of Object.keys(INNERS).filter((i) => !onlyInner || i === onlyInner)) {
    await report(`${inner} inside ${outer}`, () => run(page, outer, inner));
  }
  await context.close();

  for (const motion of ["no-preference", "reduce"]) {
    const mouse = await browser.newContext({ viewport, reducedMotion: motion, hasTouch: false });
    const mousePage = await mouse.newPage();
    const label = motion === "reduce" ? "reduced" : "motion";
    for (const inner of Object.keys(PICKS).filter((i) => !onlyInner || i === onlyInner)) {
      await report(`mouse ${inner} inside ${outer} (${label})`, () => pick(mousePage, outer, inner));
    }
    await mouse.close();

  }
}

// Panels portaled to the body must be drawn above the layer they were opened from.
const STACKED = {
  "hover-card": { open: (t) => t.hover(), item: '[data-slot="hover-card-content"] .fold-hovercard-face' },
  "navigation-menu": { open: (t) => t.click(), item: '[data-slot="navigation-menu-content"] a' },
  breadcrumb: { open: (t) => t.click(), item: '[data-slot="breadcrumb-ellipsis-menu"] [role="menuitem"]', trigger: "[data-inner] button[aria-expanded]" },
};

async function onTop(page, outer, inner) {
  const spec = STACKED[inner];
  await page.goto(`${BASE}/fixtures/nesting?outer=${outer}&inner=${inner}`);
  await page.locator("main[data-ready]").waitFor();
  await page.locator("[data-outer-trigger]").click();
  if (outer === "popover-in-alert-dialog") {
    await page.waitForTimeout(700);
    await page.locator("[data-middle-trigger]").click();
  }
  await shown(page, "[data-outer-field]").waitFor();
  await page.waitForTimeout(700);
  await spec.open(shown(page, spec.trigger ?? INNERS[inner].trigger));
  const item = shown(page, spec.item);
  await item.waitFor({ timeout: 3000 });
  await page.waitForTimeout(900);
  // The middle and near each corner, as far as they are on screen.
  const hit = await item.evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (const [x, y] of [[0.5, 0.5], [0.05, 0.1], [0.95, 0.1], [0.05, 0.9], [0.95, 0.9]]) {
      const top = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (top && !el.contains(top)) return (top.getAttribute("class") ?? top.tagName).slice(0, 60);
    }
    return "";
  });
  return hit ? [`painted under ${hit}`] : [];
}

const STACK_OUTERS = ["popover", "popover-in-alert-dialog", "alert-dialog", "command-dialog", "dialog", "sheet"];
for (const motion of ["no-preference", "reduce"]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: motion });
  const page = await context.newPage();
  for (const outer of STACK_OUTERS.filter((o) => !onlyOuter || o === onlyOuter)) {
    for (const inner of Object.keys(STACKED).filter((i) => !onlyInner || i === onlyInner)) {
      await report(`${inner} on top of ${outer} (${motion === "reduce" ? "reduced" : "motion"})`, () => onTop(page, outer, inner));
    }
  }
  await context.close();
}

for (const [outer, spec] of Object.entries(DRAGS)) {
  if ((onlyOuter && onlyOuter !== outer) || (onlyInner && onlyInner !== "drag")) continue;
  for (const motion of ["no-preference", "reduce"]) {
    // Reduced motion turns the sheet's drag off.
    if (outer === "sheet" && motion === "reduce") continue;
    const label = motion === "reduce" ? "reduced" : "motion";
    for (const input of ["mouse", "touch"]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: motion, hasTouch: input === "touch" });
      const page = await context.newPage();
      for (const c of spec.cases) {
        await report(`${input} ${c.name} on ${outer} (${label})`, () => dragCase(page, outer, spec, c, input));
      }
      await context.close();
    }
  }
}
await browser.close();
console.log(`${failed} failing`);
process.exit(failed ? 1 : 0);
