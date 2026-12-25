// Nested Escape on /fixtures/nesting, with real key presses: one Escape closes
// only the topmost layer and focus goes back to that layer's trigger.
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
  tooltip: { trigger: "[data-inner-trigger]", key: null, open: '[data-state="open"] > [role="tooltip"], [role="tooltip"][data-state="open"]' },
};

// The sidebar renders its content twice, the desktop copy hidden: act on the one on screen.
const shown = (page, selector) => page.locator(selector).filter({ visible: true }).first();
const isFocused = (page, selector) => shown(page, selector).evaluate((el) => document.activeElement === el);
// A closing layer stays visible while it folds, so read its state, not its box.
const outerOpen = (page, outer) =>
  outer === "drawer"
    ? page.locator('[data-outer-trigger][aria-expanded="true"]').count()
    : page.evaluate(() => [...document.querySelectorAll('[aria-modal="true"]')].filter((el) => el.closest("[data-state]")?.dataset.state === "open").length);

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

const browser = await chromium.launch();
let failed = 0;
for (const outer of OUTERS.filter((o) => !onlyOuter || o === onlyOuter)) {
  // The sidebar is only a modal layer on a narrow screen.
  const viewport = outer === "sidebar" ? { width: 390, height: 780 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  for (const inner of Object.keys(INNERS).filter((i) => !onlyInner || i === onlyInner)) {
    const fails = await run(page, outer, inner).catch((e) => [`error: ${e.message.split("\n")[0]}`]);
    if (fails.length) failed += 1;
    console.log(`${fails.length ? "FAIL" : "ok  "} ${inner} inside ${outer}${fails.length ? `: ${fails.join("; ")}` : ""}`);
  }
  await context.close();
}
await browser.close();
console.log(`${failed} failing`);
process.exit(failed ? 1 : 0);
