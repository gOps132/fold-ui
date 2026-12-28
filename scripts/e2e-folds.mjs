// Real-browser verification of the playground's Folds group: stepping, marking and retiming folds.
//
//   BASE_URL=http://localhost:3456 node scripts/e2e-folds.mjs
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3456").replace(/\/$/, "");
const KEY = "fold-ui:canvas";
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};

const browser = await chromium.launch();

/** The playground with one new piece selected and its Folds group open. */
async function piece(kind, { width = 1280, height = 900, theme } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  if (theme) await page.addInitScript((id) => localStorage.setItem("fold-ui:theme", id), theme);
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/playground`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: kind[0].toUpperCase() + kind.slice(1), exact: true }).click();
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  const group = page.getByRole("button", { name: "Folds", exact: true });
  if (!(await group.isVisible().catch(() => false)) && (await settings.count())) await settings.first().click();
  await group.waitFor();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  return { page, errors, context, group, rows: page.locator(".c-fold-row") };
}
const ready = (rows) => rows.first().waitFor({ timeout: 30_000 });
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage[key]).items.find((item) => item.folds)?.folds, KEY);
const eventually = async (read, want) => {
  for (let i = 0; i < 40; i++) {
    if (want(await read())) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
};
/** The pixels of the piece last added. */
const paper = (page) => page.locator("canvas").last().evaluate((canvas) => canvas.toDataURL());

// 1. A shape: every fold is listed, stepped through, marked and retimed.
async function stepping() {
  const { page, errors, context, group, rows } = await piece("shape");
  await ready(rows);
  const count = await rows.count();
  check(count > 1, `shape: lists its folds (${count})`);
  const next = page.getByRole("button", { name: "Next fold" });
  const previous = page.getByRole("button", { name: "Previous fold" });
  await next.click();
  await next.click();
  check((await rows.nth(1).getAttribute("aria-current")) === "true", "shape: Next fold steps to the second fold");
  await previous.click();
  check((await rows.nth(0).getAttribute("aria-current")) === "true", "shape: Previous fold steps back");
  check(await previous.isDisabled(), "shape: Previous fold stops at the first");
  await rows.first().focus();
  await page.keyboard.press("End");
  check((await rows.last().getAttribute("aria-current")) === "true" && (await next.isDisabled()), "shape: End goes to the last fold");

  await rows.nth(1).click();
  await page.waitForTimeout(300);
  const marked = await paper(page);
  await group.click();
  check(await eventually(() => paper(page), (now) => now !== marked), "shape: closing the group takes the mark off the paper");
  await group.click();
  await ready(rows);

  const take = page.getByRole("button", { name: "Take it with you", exact: true });
  if ((await take.getAttribute("aria-expanded")) !== "true") await take.click();
  const picture = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save picture" }).click()]);
    return (await readFile(await file.path())).toString("base64");
  };
  await rows.nth(1).click();
  await page.waitForTimeout(300);
  const chosen = await picture();
  check((await rows.nth(1).getAttribute("aria-current")) === null, "shape: saving a picture lets go of the chosen fold");
  check(chosen === (await picture()), "shape: a saved picture leaves the mark out");

  await rows.nth(1).click();
  const start = page.getByLabel("Starts at");
  const usual = Number(await start.inputValue());
  await start.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  check(await eventually(() => saved(page), (folds) => folds?.[1]), "shape: a moved fold is saved");
  check(await eventually(() => rows.nth(1).getAttribute("aria-label"), (name) => /changed/.test(name)), "shape: a moved fold says so");
  await page.reload({ waitUntil: "networkidle" });
  check(Boolean((await saved(page))?.[1]), "shape: timings survive a reload");
  check(usual > 0, `shape: the usual start was read (${usual})`);
  check(errors.length === 0, `shape: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 2. A timing that would push paper through paper is held, and undo and reset take changes back.
async function limits() {
  const { page, errors, context, rows } = await piece("shape");
  await ready(rows);
  const status = page.locator(".c-step-editor [role=status]");
  let held = false;
  const count = await rows.count();
  for (let i = count - 1; i > 0 && !held; i -= 3) {
    await rows.nth(i).click();
    await page.getByLabel("Starts at").focus();
    await page.keyboard.press("Home");
    await page.waitForTimeout(250);
    held = /Held at the nearest/.test(await status.innerText());
  }
  check(held, "held: a fold that would run into the paper is held, and says so");
  const before = JSON.stringify(await saved(page));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  check(await eventually(async () => JSON.stringify(await saved(page)), (now) => now !== before), "undo: takes back a changed fold");
  check(errors.length === 0, `held: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 3. A sequence: each shape has its own folds.
async function sequence() {
  const { page, errors, context, rows } = await piece("sequence");
  await ready(rows);
  const letter = await rows.count();
  await page.getByRole("group", { name: "Folds of" }).getByRole("button", { name: /^2\./ }).click();
  check(await eventually(() => rows.count(), (n) => n > 0 && n !== letter), `sequence: another shape lists its own folds (${letter}, then ${await rows.count()})`);
  await rows.nth(1).click();
  await page.getByLabel("Starts at").focus();
  await page.keyboard.press("ArrowRight");
  check(await eventually(() => saved(page), (folds) => folds?.[1] && !folds?.[2]), "sequence: only the chosen shape is retimed");
  check(errors.length === 0, `sequence: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 4. Paper without separate folds says so.
async function plain() {
  const { page, errors, context, rows } = await piece("text");
  const none = page.getByText("This paper folds all at once.");
  await none.waitFor({ timeout: 15_000 });
  check((await rows.count()) === 0, "text strips: say there are no separate folds");
  check(errors.length === 0, `text strips: no console errors ${errors.join(" | ")}`);
  await context.close();
}

// 5. A phone, on the usual palette and the darkest one: nothing runs off the side.
async function phone(theme) {
  const { page, errors, context, rows } = await piece("shape", { width: 390, height: 844, theme });
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === theme, `390 ${theme}: palette is on`);
  await ready(rows);
  await rows.nth(1).click();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `390 ${theme}: no sideways scroll (${wide})`);
  const spill = await page.locator(".c-folds, .c-step-editor").evaluateAll((els) => els.filter((el) => {
    const { left, right } = el.getBoundingClientRect();
    return left < 0 || right > innerWidth;
  }).length);
  check(spill === 0, `390 ${theme}: the folds fit`);
  if (process.env.SHOTS) {
    await page.locator(".c-step-editor").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SHOTS}/folds-390-${theme}.png` });
  }
  check(errors.length === 0, `390 ${theme}: no console errors ${errors.join(" | ")}`);
  await context.close();
}

const runs = await Promise.allSettled([stepping(), limits(), sequence(), plain(), phone("221"), phone("219")]);
for (const run of runs) if (run.status === "rejected") check(false, String(run.reason).split("\n")[0]);

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nAll folds E2E checks passed.");
