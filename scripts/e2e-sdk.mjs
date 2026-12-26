// Browser checks for the page at /: every component opens and works by keyboard and
// by pointer, stays centred and inside the screen, and the stage settles. Also hash
// links and /sdk, the hero docking into the nav, the word "or", the agent letter and the settings list. Run against a production build.
//
//   BASE_URL=http://localhost:3300 SHOTS=.verification/sdk node scripts/e2e-sdk.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3300";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const IDS = "button menu tooltip field select checkbox switch number calendar card dialog drawer toast tabs accordion progress text figure".split(" ");

const tabId = (id) => `${["text", "figure"].includes(id) ? "origami" : "fold"}-${id}`;

const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};

const browser = await chromium.launch();

async function open(width, { reduced = false, hash = "", height = width < 600 ? 844 : 900 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  // Headless GPUs warn about their own speed when a screenshot reads the canvas back.
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GL Driver Message") && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/${hash}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  return { page, errors, context };
}

/** No fold overlay left, not loading a lazy demo, and only the live face on the stage. */
const settled = (page) =>
  page
    .waitForFunction(() => {
      const stage = document.querySelector("#stage");
      const scene = document.querySelector(".d-scene");
      return (
        Boolean(stage && scene) &&
        stage.getAttribute("aria-busy") !== "true" &&
        scene.children.length === 1 &&
        !scene.firstElementChild.style.opacity
      );
    }, null, { timeout: 10000 })
    .then(() => true, () => false);

/** Wait until a Crease hinge finishes opening flat (angle 0 / 0.0 and visible). */
async function waitCreaseFlat(locator) {
  const handle = await locator.elementHandle({ timeout: 3000 }).catch(() => null);
  if (!handle) return;
  await locator
    .page()
    .waitForFunction(
      (el) => {
        const angle = el.dataset.foldAngle;
        return (
          (angle === "0" || angle === "0.0") &&
          getComputedStyle(el).visibility !== "hidden"
        );
      },
      handle,
      { timeout: 4000 },
    )
    .catch(() => {});
}

/** Ensure the mobile picker sheet is unfolded on narrow viewports. */
async function ensureIndexOpen(page) {
  const bar = page.locator(".d-picker-bar");
  if ((await bar.isVisible()) && (await bar.getAttribute("aria-expanded")) !== "true") {
    await bar.click();
    await waitCreaseFlat(page.locator(".d-index-sheet-wrap"));
  }
}

/** Open the owning group (and mobile sheet if narrow) and click a component tab by pointer. */
async function pickByPointer(page, id, { waitGroup = 250 } = {}) {
  await ensureIndexOpen(page);
  const tab = page.locator(`#t-${tabId(id)}`);
  const group = page.locator(".d-group", { has: tab });
  const toggle = group.locator(".d-group-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
    if (waitGroup > 0) await waitCreaseFlat(group.locator(".d-group-drawer"));
  } else {
    await waitCreaseFlat(group.locator(".d-group-drawer"));
  }
  await tab.scrollIntoViewIfNeeded();
  await tab.click();
}

const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      name: el.getAttribute("aria-label") || el.textContent.trim(),
      onStage: Boolean(el.closest("#stage")),
      role: el.getAttribute("role") || el.tagName.toLowerCase(),
    };
  });

/** True when every match is drawn inside the screen, left to right. */
const inside = (locator) =>
  locator.evaluateAll((nodes) =>
    nodes.length > 0 &&
    nodes.every((n) => {
      const r = n.getBoundingClientRect();
      // On screen, and not cut off by an ancestor that clips sideways.
      let left = 0;
      let right = document.documentElement.clientWidth;
      for (let e = n.parentElement; e && e !== document.documentElement; e = e.parentElement) {
        if (getComputedStyle(e).overflowX === "visible") continue;
        const box = e.getBoundingClientRect();
        left = Math.max(left, box.left);
        right = Math.min(right, box.right);
      }
      return r.width > 0 && r.left >= left - 0.5 && r.right <= right + 0.5;
    }),
  );

/** How far the demo's middle sits from the stage's middle, in pixels. */
const offCentre = (page) =>
  page.evaluate(() => {
    const face = document.querySelector(".d-face");
    const f = face.getBoundingClientRect();
    const boxes = [...face.children]
      .filter((n) => getComputedStyle(n).position !== "fixed")
      .map((n) => n.getBoundingClientRect())
      .filter((r) => r.width);
    const mid = (from, to) => (Math.min(...boxes.map((r) => r[from])) + Math.max(...boxes.map((r) => r[to]))) / 2;
    return [mid("left", "right") - (f.left + f.right) / 2, mid("top", "bottom") - (f.top + f.bottom) / 2].map(Math.round);
  });

const wait = (page, ms = 500) => page.waitForTimeout(ms);
const press = async (page, key, ms) => {
  await page.keyboard.press(key);
  await wait(page, ms);
};

/** One keyboard task per component, starting with focus on its tab. */
const TASKS = {
  async button({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Enter", 1200);
    const on = (await stage.getByRole("status").innerText()).startsWith("Three sheets");
    await press(page, "Enter", 1200);
    return on && (await stage.getByRole("status").innerText()) === "";
  },
  async menu({ page, stage }) {
    await press(page, "Tab");
    await press(page, "ArrowDown");
    const fits = await inside(stage.getByRole("menu"));
    await press(page, "ArrowDown", 100);
    await press(page, "Enter");
    return fits && (await stage.getByRole("status").innerText()) === "Sheet moved";
  },
  async tooltip({ page, stage }) {
    await press(page, "Tab", 1200);
    const tip = stage.getByRole("tooltip").first();
    const paper = tip.locator(".fold-leaf").first();
    const shown = (await paper.isVisible()) && (await inside(paper));
    const described = await page.evaluate(() => Boolean(document.activeElement.closest("[aria-describedby]")));
    await press(page, "Escape", 1200);
    const gone = (await stage.getByRole("tooltip").count()) === 0;
    await press(page, "Tab", 1200);
    const last = stage.getByRole("tooltip");
    return shown && described && gone && (await last.count()) === 1 && (await inside(last));
  },
  async field({ page, stage }) {
    await press(page, "Tab");
    await page.keyboard.type("nope");
    await press(page, "Enter");
    const wrong = await stage.getByText("Enter an email like name@example.com.").filter({ visible: true }).first().isVisible();
    await page.keyboard.type("@example.com");
    await press(page, "Enter");
    return wrong && (await stage.getByText("Looks right.").first().isVisible());
  },
  async select({ page, stage }) {
    await press(page, "Tab");
    await press(page, "ArrowDown");
    const list = stage.getByRole("listbox");
    const fits = await inside(list);
    await press(page, "End", 100);
    await press(page, "Enter");
    const picked = (await stage.getByRole("combobox").or(stage.locator("[aria-haspopup=listbox]")).first().innerText()).includes("Roll");
    await press(page, "ArrowDown");
    await press(page, "Escape");
    const back = (await focused(page)).name.includes("Roll") || (await focused(page)).onStage;
    return fits && picked && back && !(await list.isVisible());
  },
  async checkbox({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Tab", 100);
    await press(page, "Space");
    return stage.getByRole("checkbox", { name: /Gampi/ }).isChecked();
  },
  async switch({ page, stage }) {
    await press(page, "Tab");
    const control = stage.getByRole("switch", { name: /Email updates/ });
    const was = await control.isChecked();
    await press(page, "Space");
    return was && !(await control.isChecked());
  },
  async number({ page, stage }) {
    await press(page, "Tab");
    for (let i = 0; i < 3 && (await focused(page)).role !== "spinbutton" && (await focused(page)).role !== "input"; i++) await press(page, "Tab", 50);
    const input = stage.locator("input").first();
    await press(page, "ArrowUp");
    return (await input.inputValue()) === "13";
  },
  async calendar({ page, stage }) {
    const grid = stage.getByRole("grid");
    for (let i = 0; i < 5 && !(await page.evaluate(() => Boolean(document.activeElement.closest('[role="grid"]')))); i++) await press(page, "Tab", 50);
    const before = (await focused(page)).name;
    await press(page, "ArrowRight");
    const moved = (await focused(page)).name !== before;
    await press(page, "PageDown", 900);
    await press(page, "Enter");
    return moved && (await grid.locator('[aria-selected="true"]').count()) === 1 && (await inside(grid));
  },
  async card({ page, stage }) {
    await press(page, "Tab");
    const front = (await focused(page)).name;
    await press(page, "Enter", 900);
    const back = (await focused(page)).name;
    return front.startsWith("Turn over") && back.startsWith("Turn back") && (await inside(stage.locator("[data-fold-component=card]")));
  },
  async dialog({ page }) {
    await press(page, "Tab");
    await press(page, "Enter", 1200);
    const dialog = page.getByRole("dialog");
    const fits = (await dialog.isVisible()) && (await inside(dialog));
    await press(page, "Escape", 1200);
    const back = await focused(page);
    return fits && !(await dialog.isVisible()) && back.name === "Order samples" && back.onStage;
  },
  async drawer({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Enter", 900);
    const note = stage.getByText("Packed between two boards");
    const shown = (await note.isVisible()) && (await inside(note));
    await press(page, "Enter", 900);
    return shown && (await stage.getByRole("button", { name: "Delivery, four days" }).getAttribute("aria-expanded")) === "false";
  },
  async toast({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Enter", 1200);
    const toast = stage.locator("[data-fold-toast]");
    const fits = (await toast.isVisible()) && (await inside(toast)) && (await toast.innerText()).includes("Sheet archived");
    await toast.getByRole("button", { name: "Undo" }).focus();
    await press(page, "Enter", 1500);
    return fits && !(await toast.locator("[data-fold-flap]").isVisible()) && (await stage.getByRole("button", { name: "Archive sheet" }).isVisible());
  },
  async tabs({ page, stage }) {
    await press(page, "Tab");
    await press(page, "ArrowRight");
    return (await stage.getByRole("tab", { name: "Mountain" }).getAttribute("aria-selected")) === "true";
  },
  async accordion({ page, stage }) {
    await press(page, "Tab");
    await press(page, "ArrowDown", 100);
    await press(page, "Enter", 900);
    return (await stage.getByRole("button", { name: "Can I print on it?" }).getAttribute("aria-expanded")) === "true";
  },
  async progress({ page, stage }) {
    const bar = stage.getByRole("progressbar");
    const before = await bar.getAttribute("aria-valuenow");
    await press(page, "Tab");
    await press(page, "Enter", 3500);
    return before === "38" && (await bar.getAttribute("aria-valuenow")) === "100" && (await stage.getByRole("button", { name: "Start again" }).isVisible());
  },
  async text({ page, stage }) {
    const sheet = stage.getByRole("button", { name: /unfold, folded from paper/ });
    await sheet.waitFor({ timeout: 15000 });
    await press(page, "Tab");
    const reached = (await focused(page)).name.startsWith("unfold");
    const before = await sheet.screenshot();
    await press(page, "Enter", 2500);
    return reached && !before.equals(await sheet.screenshot()) && (await inside(sheet));
  },
  async figure({ page, stage }) {
    const canvas = stage.locator("canvas");
    await canvas.waitFor({ timeout: 15000 });
    await wait(page, 4000);
    await press(page, "Tab");
    const reached = (await focused(page)).onStage;
    const before = await canvas.screenshot();
    await press(page, "ArrowRight");
    await press(page, "ArrowRight", 1000);
    return reached && !before.equals(await canvas.screenshot()) && (await inside(canvas));
  },
};


/** The same tasks by pointer, starting from a freshly opened component. */
const POINTER = {
  async button({ stage, page }) {
    await stage.getByRole("button", { name: "Order samples" }).click();
    await wait(page, 900);
    return (await stage.getByRole("status").innerText()).startsWith("Three sheets");
  },
  async menu({ stage, page }) {
    await stage.getByRole("button", { name: "Sheet options" }).click();
    await wait(page);
    await stage.getByRole("menuitem", { name: /Duplicate/ }).click();
    await wait(page);
    return (await stage.getByRole("status").innerText()) === "Sheet duplicated";
  },
  async tooltip({ stage, page }) {
    await stage.getByRole("button", { name: "deckle" }).hover();
    await wait(page, 1500);
    const tip = stage.getByRole("tooltip");
    const shown = (await tip.count()) === 1 && (await inside(tip));
    await page.mouse.move(2, 2);
    await wait(page, 1500);
    return shown && (await tip.count()) === 0;
  },
  async field({ stage, page }) {
    await stage.getByRole("textbox", { name: /Email/ }).click();
    await page.keyboard.type("name@example.com");
    await stage.getByRole("button", { name: "Check" }).click();
    await wait(page);
    return stage.getByText("Looks right.").first().isVisible();
  },
  async select({ stage, page }) {
    const control = stage.getByRole("combobox").or(stage.locator("[aria-haspopup=listbox]")).first();
    await control.click();
    await wait(page, 900);
    await stage.getByRole("option", { name: /Roll/ }).click();
    await wait(page, 900);
    return (await control.innerText()).includes("Roll");
  },
  async checkbox({ stage, page }) {
    await stage.getByText("Gampi", { exact: true }).click();
    await wait(page);
    return stage.getByRole("checkbox", { name: /Gampi/ }).isChecked();
  },
  async switch({ stage, page }) {
    await stage.getByText("Gift wrap", { exact: true }).click();
    await wait(page);
    return stage.getByRole("switch", { name: /Gift wrap/ }).isChecked();
  },
  async number({ stage, page }) {
    await stage.getByRole("button", { name: "Increase Sheets" }).click();
    await wait(page);
    return (await stage.locator("input").first().inputValue()) === "13";
  },
  async calendar({ stage, page }) {
    const day = stage.getByRole("grid").getByRole("button", { name: /\b15\b/ });
    await day.click();
    await wait(page, 900);
    return (await stage.locator('[aria-selected="true"]').innerText()).includes("15");
  },
  async card({ stage, page }) {
    await stage.getByRole("button", { name: /^Turn over/ }).click();
    await wait(page, 1200);
    const back = stage.getByRole("button", { name: /^Turn back/ });
    const turned = await back.isVisible();
    await back.click();
    await wait(page, 1200);
    return turned && (await stage.getByRole("button", { name: /^Turn over/ }).isVisible());
  },
  async dialog({ stage, page }) {
    await stage.getByRole("button", { name: "Order samples" }).click();
    await wait(page, 1400);
    await page.getByRole("dialog").getByRole("button", { name: "Send them" }).click();
    await wait(page, 1400);
    return (await stage.getByRole("status").innerText()) === "Samples ordered.";
  },
  async drawer({ stage, page }) {
    const trigger = stage.getByRole("button", { name: "Delivery, four days" });
    await trigger.click();
    await wait(page, 900);
    const shown = await stage.getByText("At your door, uncreased").isVisible();
    await trigger.click();
    await wait(page, 900);
    return shown && (await trigger.getAttribute("aria-expanded")) === "false";
  },
  async toast({ stage, page }) {
    await stage.getByRole("button", { name: "Archive sheet" }).click();
    await wait(page, 1200);
    await stage.locator("[data-fold-toast]").getByRole("button", { name: "Undo" }).click();
    await wait(page, 1500);
    return !(await stage.locator("[data-fold-flap]").isVisible()) && (await stage.getByRole("button", { name: "Archive sheet" }).isVisible());
  },
  async tabs({ stage, page }) {
    const tab = stage.getByRole("tab", { name: "Pleat" });
    await tab.click();
    await wait(page, 900);
    return (await tab.getAttribute("aria-selected")) === "true" && (await stage.getByText("One after the other").isVisible());
  },
  async accordion({ stage, page }) {
    const row = stage.getByRole("button", { name: "How should I store it?" });
    await row.click();
    await wait(page, 900);
    return (await row.getAttribute("aria-expanded")) === "true" && (await stage.getByText("Flat, dry and dark.").isVisible());
  },
  async progress({ stage, page }) {
    await stage.getByRole("button", { name: "Continue" }).click();
    await wait(page, 3500);
    return (await stage.getByRole("progressbar").getAttribute("aria-valuenow")) === "100";
  },
  async text({ stage, page }) {
    await stage.getByRole("textbox", { name: "Your word" }).fill("kozo");
    await stage.getByRole("button", { name: "Fold it" }).click();
    const sheet = stage.getByRole("button", { name: /^kozo, folded from paper/ });
    await sheet.waitFor({ timeout: 15000 });
    await wait(page, 2500);
    const before = await sheet.screenshot();
    await sheet.click();
    await wait(page, 2500);
    return !before.equals(await sheet.screenshot());
  },
  async figure({ stage, page }) {
    await stage.getByRole("button", { name: "Heart" }).click();
    const canvas = stage.locator("canvas");
    await stage.getByLabel(/folding into a heart/).first().waitFor({ timeout: 15000 });
    await wait(page, 1000);
    return (await stage.getByRole("button", { name: "Heart" }).getAttribute("aria-pressed")) === "true" && (await inside(canvas));
  },
};

/** What the letter looks like right now: where it is, what it holds and what has focus. */
const letterNow = (page) =>
  page.evaluate(() => {
    const dialog = document.querySelector(".s-letter dialog");
    const parts = [...document.querySelectorAll(".l-top, .l-mid, .l-low")].map((n) => n.getBoundingClientRect());
    const left = Math.min(...parts.map((r) => r.left));
    const right = Math.max(...parts.map((r) => r.right));
    const top = Math.min(...parts.map((r) => r.top));
    const bottom = Math.max(...parts.map((r) => r.bottom));
    return {
      modal: Boolean(dialog?.matches(":modal")),
      sealed: document.querySelector(".s-letter").hasAttribute("data-sealed"),
      sheets: document.querySelectorAll(".l-sheet").length,
      off: [(left + right - innerWidth) / 2, (top + bottom - innerHeight) / 2].map(Math.round),
      onScreen: left >= -0.5 && top >= -0.5 && right <= innerWidth + 0.5 && bottom <= innerHeight + 0.5,
      spill: Math.max(...[...document.querySelectorAll(".l-face:not(.l-back)")].map((n) => Math.max(n.scrollHeight - n.clientHeight, n.scrollWidth - n.clientWidth))),
      side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

/** The agent letter: sealed until pressed, read in the middle of the screen, then put back. */
async function letter(width, height, { reduced = false } = {}) {
  const { page, errors, context } = await open(width, { height, reduced });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  const at = `${width}x${height}${reduced ? " reduced motion" : ""} letter:`;
  const seal = page.getByRole("button", { name: "Open the letter" });
  const copy = page.locator(".l-low .s-copy");
  const scrollToIt = () => page.locator(".s-letter").evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
  /** Waits until the letter is back in the page, sealed. */
  const home = () =>
    page
      .waitForFunction(() => !document.querySelector(".s-letter dialog")?.open && document.querySelector(".s-letter").hasAttribute("data-sealed"), null, { timeout: 12000 })
      .then(() => true, () => false);
  const read = async () => {
    await seal.click();
    await wait(page, reduced ? 600 : 3000);
  };

  await scrollToIt();
  await wait(page, 1500);
  let now = await letterNow(page);
  check(now.sealed && !now.modal && now.sheets === 1 && now.side <= 0, `${at} stays sealed when scrolled to ${JSON.stringify(now)}`);

  await read();
  now = await letterNow(page);
  check(now.modal && !now.sealed && now.sheets === 1, `${at} pressing it opens one sheet in a modal dialog`);
  check(Math.abs(now.off[0]) <= 2 && Math.abs(now.off[1]) <= 2 && now.onScreen && now.spill <= 0 && now.side <= 0, `${at} open, centred and on screen ${JSON.stringify(now)}`);
  check((await focused(page)).name === "Copy the letter", `${at} focus goes to Copy`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/letter-open-${width}x${height}${reduced ? "-reduced" : ""}.png` });

  await press(page, "Enter", 0);
  check((await home()) && (await page.evaluate(() => navigator.clipboard.readText())).includes("/llms.txt"), `${at} Copy puts the prompt on the clipboard and it returns sealed`);
  check((await focused(page)).name === "Open the letter" && (await page.getByText("Copied. Paste it to your agent.").isVisible()), `${at} focus returns to the letter, which says it was copied`);

  for (const [how, shut] of [
    ["Esc", () => page.keyboard.press("Escape")],
    ["Close", () => page.getByRole("button", { name: "Close" }).click()],
    ["a click outside", () => page.mouse.click(4, 4)],
  ]) {
    await read();
    await shut();
    check(await home(), `${at} ${how} puts it back`);
  }

  // Chrome ignores preventDefault on a second Escape and closes the dialog itself.
  await read();
  const scrolled = await page.evaluate(() => scrollY);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const back = await home();
  await wait(page, reduced ? 600 : 2000);
  const left = await page.evaluate(() => ({ y: scrollY, moved: document.querySelector(".l-stage").style.transform, dim: Number(document.querySelector(".l-dim").style.opacity) }));
  check(back && left.moved === "" && left.dim === 0 && left.y === scrolled, `${at} Esc twice puts it back in the page ${JSON.stringify({ ...left, scrolled })}`);
  check((await focused(page)).name === "Open the letter" && (await page.getByText("Press the letter to open it.").isVisible()), `${at} Esc twice returns focus and the hint`);
  await read();
  now = await letterNow(page);
  check(now.modal && !now.sealed && Math.abs(now.off[0]) <= 2 && Math.abs(now.off[1]) <= 2, `${at} and it opens again after Esc twice ${JSON.stringify(now)}`);
  await page.keyboard.press("Escape");
  await home();

  await seal.click();
  await wait(page, 120);
  await page.keyboard.press("Escape");
  await wait(page, 100);
  check(await home(), `${at} Esc while it is opening puts it back`);
  check((await focused(page)).name === "Open the letter", `${at} and focus returns to the letter`);

  await read();
  await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"))));
  await copy.click();
  await wait(page, 1500);
  now = await letterNow(page);
  check(now.modal && !now.sealed && now.spill <= 0 && (await page.getByText("Your browser blocked the copy.", { exact: false }).isVisible()), `${at} a blocked copy stays open and says so`);
  check(errors.length === 0, `${at} no console errors ${errors.join(" | ")}`);
  await context.close();
}

/** The folded "or" before the letter, and the order of the sections around it. */
async function or(width, { reduced = false } = {}) {
  const { page, errors, context } = await open(width, { reduced });
  const at = `${width}${reduced ? " reduced motion" : ""} or:`;
  const rule = page.locator(".s-or");
  const said = async () => /\bor\b/.test(await rule.ariaSnapshot({ timeout: 2000 }).catch(() => ""));
  const order = await page.locator("main :is(h2, .s-or)").evaluateAll((all) => all.map((n) => (n.matches(".s-or") ? "or" : n.textContent.trim())));
  const wanted = ["Fold anything", "Style it from CSS", "Fold it by scrolling", "Install", "or", "Hand it to an agent"];
  check(order.filter((n) => wanted.includes(n)).join() === wanted.join(), `${at} sections in order ${JSON.stringify(order)}`);
  check(await said(), `${at} readable before it folds`);
  await rule.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }), null, { timeout: 2000 }).catch(() => {});
  const paper = rule.locator("fold-origami");
  await paper.waitFor({ timeout: 5000 }).catch(() => {});
  const canvas = () => paper.evaluate((n) => n.shadowRoot.querySelector("canvas").toDataURL(), null, { timeout: 2000 }).catch(() => "");
  // The paper starts about half a second after it comes into view, then cross-fades in 180 ms.
  await wait(page, reduced ? 1200 : 250);
  const early = await canvas();
  await wait(page, 4000);
  const late = await canvas();
  check(late !== "" && (reduced ? early === late : early !== late), `${at} ${reduced ? "shows already folded" : "folds as it comes into view"}`);
  check((await said()) && (await paper.evaluate((n) => n.problems.length, null, { timeout: 2000 }).catch(() => -1)) === 0, `${at} still readable once folded`);
  check((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0 && errors.length === 0, `${at} no sideways overflow or console errors ${errors.join(" | ")}`);
  if (SHOTS) await rule.screenshot({ path: `${SHOTS}/or-${width}${reduced ? "-reduced" : ""}.png`, timeout: 2000 }).catch(() => {});
  await context.close();
}

async function settings(width) {
  const { page, context } = await open(width);
  const trigger = page.getByRole("button", { name: /^All \d+ paper settings$/ });
  const table = page.getByRole("table", { name: /paper settings/ });
  const count = Number((await trigger.innerText()).match(/\d+/)[0]);
  check((await trigger.getAttribute("aria-expanded")) === "false" && (await table.filter({ visible: true }).count()) === 0, `${width} settings: folded shut at first`);
  await trigger.click();
  await wait(page, 1500);
  check((await table.getByRole("row").count()) === count + 1 && (await table.getByRole("cell").count()) === count * 3, `${width} settings: opens ${count} rows by pointer`);
  check(await inside(table.getByRole("cell")), `${width} settings: cells stay on screen`);
  check((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `${width} settings: no sideways overflow`);
  if (SHOTS) await page.locator("#install").screenshot({ path: `${SHOTS}/settings-${width}.png` });
  await trigger.focus();
  await press(page, "Enter", 500);
  await table.waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
  check((await trigger.getAttribute("aria-expanded")) === "false" && (await table.filter({ visible: true }).count()) === 0, `${width} settings: closes by keyboard`);
  await context.close();
}

/** The hero folds into the mark beside the name, and opens again on the way back. */
async function hero(width) {
  const { page, context } = await open(width);
  await wait(page, 3000);
  const mark = await page.locator("[data-dock]").boundingBox();
  const clip = { x: mark.x, y: mark.y, width: Math.max(mark.width, 8), height: Math.max(mark.height, 8) };
  const title = page.getByRole("heading", { level: 1 });
  const before = await page.screenshot({ clip });
  await page.mouse.wheel(0, 1400);
  await wait(page, 2500);
  const docked = await page.screenshot({ clip });
  check(!(await title.isVisible()) && !before.equals(docked), `${width} hero: docks into the nav`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/docked-${width}.png` });
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(page, 2500);
  check(await title.isVisible(), `${width} hero: opens again at the top`);
  await context.close();
}

/** The three CSS examples each draw a heart big enough to read. */
async function dressed(width) {
  const { page, context } = await open(width);
  await page.locator(".s-screen").evaluate((n) => n.scrollIntoView({ block: "start" }));
  await wait(page, 4000);
  const sizes = await page.locator(".s-heart fold-origami").evaluateAll((all) =>
    all.map((el) => [el.offsetWidth, el.offsetHeight, el.shadowRoot.querySelector("canvas").width]));
  check(sizes.length === 3 && sizes.every(([w, h, c]) => w >= 150 && h >= 100 && c > 0), `${width} CSS examples: three hearts drawn ${JSON.stringify(sizes)}`);
  const folds = await page.locator(".s-heart fold-origami").first().evaluate((el) => {
    const [first] = el.folds(1);
    return { count: el.folds(1).length, held: first && el.limit(1, first.id, first.usual) };
  });
  check(folds.count > 0 && folds.held?.length > 0, `${width} element: lists its folds and limits a timing ${JSON.stringify(folds)}`);
  if (SHOTS) await page.locator(".s-screen").screenshot({ path: `${SHOTS}/dressed-${width}.png` });
  await context.close();
}

/** Every link and command on the page, as printed. */
async function links(width) {
  const { page, context } = await open(width);
  const hrefs = await page.locator("a[href]").evaluateAll((a) => [...new Set(a.map((n) => n.getAttribute("href")))]);
  for (const href of hrefs) {
    if (href.startsWith("#")) check((await page.locator(`[id="${href.slice(1)}"]`).count()) === 1, `${width} link ${href}: has a target`);
    else if (href.startsWith("/")) check((await page.request.get(BASE + href)).ok(), `${width} link ${href}: loads`);
  }
  const commands = (await page.locator("body").innerText()).match(/\/r\/[a-z-]+\.json/g) ?? [];
  for (const file of new Set(commands)) check((await page.request.get(BASE + file)).ok(), `${width} ${file}: served`);
  await context.close();
}

/** Grouped index, search filter, keyboard Home/End/Escape, empty state, and live result count. */
async function showcaseIndex(width) {
  const { page, errors, context } = await open(width);
  const at = `${width} index:`;
  const isMobile = width < 832;

  if (isMobile) {
    const bar = page.locator(".d-picker-bar");
    check(
      (await bar.isVisible()) && (await bar.getAttribute("aria-expanded")) === "false",
      `${at} mobile picker bar starts folded shut`,
    );
    await bar.click();
    await wait(page, 350);
    check((await bar.getAttribute("aria-expanded")) === "true", `${at} mobile picker unfolds on click`);
  }

  const openGroupsAtStart = await page.locator('.d-group-toggle[aria-expanded="true"]').count();
  check(openGroupsAtStart === 1, `${at} starts with one group unfolded (${openGroupsAtStart})`);

  const search = page.getByRole("searchbox", { name: "Filter components" });
  const status = page.locator(".d-search-status");

  await search.click();
  await page.keyboard.type("cal");
  const calendarVisible = await page
    .locator("#t-fold-calendar")
    .waitFor({ state: "visible", timeout: 3000 })
    .then(() => true, () => false);
  check(
    (await status.innerText()).trim() === "1 component matches." && calendarVisible,
    `${at} search filters to Calendar and announces 1 match`,
  );

  await page.keyboard.press("Enter");
  await settled(page);
  await wait(page, 300);
  check(
    new URL(page.url()).hash === "#calendar" &&
      (await page.locator("#t-fold-calendar").getAttribute("aria-selected")) === "true",
    `${at} Enter picks the top match`,
  );

  await ensureIndexOpen(page);
  await search.click();
  await page.keyboard.press("Escape");
  await wait(page, 250);
  check(
    (await search.inputValue()) === "" &&
      (await page.evaluate(() => document.activeElement?.getAttribute("type"))) === "search",
    `${at} Escape clears search and keeps focus in the field`,
  );

  await page.keyboard.type("zzzz");
  const emptyVisible = await page
    .locator(".d-index-empty")
    .waitFor({ state: "visible", timeout: 3000 })
    .then(() => true, () => false);
  check(
    (await status.innerText()).trim() === "No components match." && emptyVisible,
    `${at} plain empty state appears and announces zero matches`,
  );

  await page.keyboard.press("Escape");
  const emptyHidden = await page
    .locator(".d-index-empty")
    .waitFor({ state: "hidden", timeout: 2500 })
    .then(() => true, () => false);
  check((await search.inputValue()) === "" && emptyHidden, `${at} Escape clears empty state`);

  // Home and End traverse across all groups.
  await page.locator("#t-fold-calendar").focus();
  await page.keyboard.press("End");
  await settled(page);
  check(
    (await page.locator("#t-origami-figure").getAttribute("aria-selected")) === "true" &&
      new URL(page.url()).hash === "#figure",
    `${at} End jumps to the last component`,
  );

  await page.locator("#t-origami-figure").focus();
  await page.keyboard.press("Home");
  await settled(page);
  check(
    (await page.locator("#t-fold-button").getAttribute("aria-selected")) === "true" &&
      new URL(page.url()).hash === "#button",
    `${at} Home returns to the first component`,
  );

  // ArrowDown and ArrowUp step to adjacent entries cleanly.
  await page.locator("#t-fold-button").focus();
  await page.keyboard.press("ArrowDown");
  await settled(page);
  const afterDown = await page.locator('.d-item[aria-selected="true"]').getAttribute("id");
  check(afterDown !== "t-fold-button" && Boolean(afterDown), `${at} ArrowDown moves to the next component (${afterDown})`);
  await page.locator(`#${afterDown}`).focus();
  await page.keyboard.press("ArrowUp");
  await settled(page);
  check(
    (await page.locator("#t-fold-button").getAttribute("aria-selected")) === "true",
    `${at} ArrowUp returns to Button`,
  );

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(overflow <= 0 && errors.length === 0, `${at} no overflow (${overflow}) or console errors ${errors.join(" | ")}`);
  await context.close();
}

/** Open the owning group by keyboard and select a component tab by keyboard. */
async function pickByKeyboard(page, id) {
  await ensureIndexOpen(page);
  const tab = page.locator(`#t-${tabId(id)}`);
  const group = page.locator(".d-group", { has: tab });
  const toggle = group.locator(".d-group-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.focus();
    await page.keyboard.press("Enter");
    await waitCreaseFlat(group.locator(".d-group-drawer"));
  } else {
    await waitCreaseFlat(group.locator(".d-group-drawer"));
  }
  await tab.focus();
  await page.keyboard.press("Enter");
}

for (const width of [1440, 390]) {
  await showcaseIndex(width);

  const { page, errors, context } = await open(width);
  const stage = page.locator("#stage");
  await ensureIndexOpen(page);
  await page.locator("#t-fold-button").focus();

  for (const [i, id] of IDS.entries()) {
    if (i) {
      await pickByKeyboard(page, id);
    }
    const done = await settled(page);
    await wait(page, 400);
    const selected = (await page.locator(`#t-${tabId(id)}`).getAttribute("aria-selected")) === "true";
    check(done && selected && new URL(page.url()).hash === (i ? `#${id}` : ""), `${width} ${id}: opens from the index by keyboard and settles`);

    const off = await offCentre(page);
    // Menu and tooltip sit off centre on purpose, leaving room for what opens.
    check(Math.abs(off[0]) <= 2 && (id === "menu" || id === "tooltip" || Math.abs(off[1]) <= 2), `${width} ${id}: centred (${off})`);

    let worked = false;
    try {
      await stage.focus();
      worked = await TASKS[id]({ page, stage });
    } catch (error) {
      console.log(String(error).split("\n")[0]);
    }
    check(worked, `${width} ${id}: works by keyboard`);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${width} ${id}: no sideways overflow (${overflow})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/used-${id}-${width}.png` });
  }

  // Pointer, each component freshly brought to the stage.
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => window.history.replaceState(null, "", "/"));
  for (const id of IDS) {
    await pickByPointer(page, id);
    await settled(page);
    await wait(page, 400);
    let worked = false;
    try {
      worked = await POINTER[id]({ page, stage });
    } catch (error) {
      console.log(String(error).split("\n")[0]);
    }
    check(worked, `${width} ${id}: works by pointer`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${width} ${id}: no sideways overflow after pointer use (${overflow})`);
    await page.mouse.move(2, 2);
  }

  // Fast switching ends on the last one asked for, with nothing left behind.
  await pickByPointer(page, "button");
  await settled(page);
  await ensureIndexOpen(page);
  const search = page.getByRole("searchbox", { name: "Filter components" });
  await search.fill("e");
  await wait(page, 250);
  for (const id of ["menu", "calendar", "drawer", "text", "select"]) {
    await ensureIndexOpen(page);
    await page.locator(`#t-${tabId(id)}`).click();
    await wait(page, 60);
  }
  check((await settled(page)) && (await page.locator("#t-fold-select").getAttribute("aria-selected")) === "true", `${width}: fast switching settles on the last choice`);

  await page.goBack();
  await settled(page);
  check(page.url().endsWith("#text") && (await page.locator("#t-origami-text").getAttribute("aria-selected")) === "true", `${width}: Back returns to the previous component`);

  await page.goForward();
  await settled(page);
  check(page.url().endsWith("#select") && (await page.locator("#t-fold-select").getAttribute("aria-selected")) === "true", `${width}: Forward returns to the next component`);

  check(errors.length === 0, `${width}: no console errors or warnings ${errors.join(" | ")}`);
  await context.close();

  for (const [hash, id] of [["sdk#calendar", "calendar"], ["#origami-figure", "figure"], ["#fold-toast", "toast"], ["sdk#text", "text"]]) {
    const linked = await open(width, { hash });
    await settled(linked.page);
    const tab = linked.page.locator(`#t-${tabId(id)}`);
    const top = await linked.page.locator("#components").evaluate((n) => Math.round(n.getBoundingClientRect().top));
    check((await tab.getAttribute("aria-selected")) === "true" && top >= 0 && top < 200 && new URL(linked.page.url()).pathname === "/", `${width} /${hash}: lands on / with ${id} on the stage (${top})`);
    await linked.context.close();
  }
  await or(width);
  await settings(width);
  await hero(width);
  await links(width);
  await dressed(width);

  const still = await open(width, { reduced: true });
  for (const id of ["switch", "card", "progress"]) {
    await pickByPointer(still.page, id, { waitGroup: 250 });
    await still.page
      .waitForFunction(
        () =>
          document
            .getAnimations()
            .some((a) => a.effect?.target?.closest?.(".d-scene > [inert]")),
        null,
        { timeout: 3000 },
      )
      .catch(() => {});
    const seen = await still.page.evaluate(() => {
      const moves = document.getAnimations().filter((a) => a.effect.target?.closest(".d-scene > [inert]"));
      return {
        props: [...new Set(moves.flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k))))],
        ms: [...new Set(moves.map((a) => a.effect.getTiming().duration))],
      };
    });
    const fadeOnly = seen.ms.length > 0 && !seen.props.some((p) => /transform|rotate|translate|scale|clip/i.test(p));
    check(fadeOnly && seen.ms.join() === "180", `${width} reduced motion ${id}: a 180 ms cross-fade (${JSON.stringify(seen)})`);
    check(await settled(still.page), `${width} reduced motion ${id}: settles`);
  }
  check(still.errors.length === 0, `${width} reduced motion: no console errors ${still.errors.join(" | ")}`);
  await still.context.close();
}

// The widths where the two columns are narrowest.
for (const width of [840, 900]) {
  const { page, context } = await open(width);
  const side = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(side <= 0, `${width}: no sideways overflow (${side})`);
  await context.close();
}

/** Records the least room between the name and the first link, frame by frame, from now on. */
const watchName = (page) => page.evaluate(() => {
  const name = document.querySelector(".d-brand span"), link = document.querySelector('nav[aria-label="Main"] a');
  window.__room = Infinity;
  const look = () => {
    const a = name.getBoundingClientRect(), b = link.getBoundingClientRect();
    // The narrowest phones put the links on their own line, under the name.
    window.__room = Math.min(window.__room, b.top >= a.bottom ? Infinity : b.left - a.right);
    requestAnimationFrame(look);
  };
  look();
});

async function parked(page, label) {
  const room = await page.evaluate(() => window.__room);
  check(room >= 12, `${label}: the name keeps 12px from Components while the logo docks (${room.toFixed(1)}px)`);
  const mark = await page.locator("[data-dock]").boundingBox();
  const name = await page.locator(".d-brand span").boundingBox();
  const apart = mark.x + mark.width <= name.x || mark.y + mark.height <= name.y;
  check(apart && mark.x >= 0 && mark.y >= 0, `${label}: the docked logo is on screen and off the name`);
}

// The parked logo stays clear of the name, and the name of the links. 416 and 417 are either side of where the logo moves.
for (const width of [320, 340, 356, 357, 360, 361, 367, 375, 390, 416, 417, 430]) {
  for (const colorScheme of ["light", "dark"]) {
    const { page, context } = await open(width);
    await page.emulateMedia({ colorScheme });
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), colorScheme === "dark");
    await wait(page, 2000);
    await watchName(page);
    for (let step = 0; step < 14; step++) {
      await page.mouse.wheel(0, 100);
      await wait(page, 120);
    }
    await wait(page, 2500);
    await parked(page, `${width} ${colorScheme}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/parked-${width}-${colorScheme}.png` });
    await context.close();
  }
}

// Narrowed with the logo already parked.
{
  const { page, context } = await open(390);
  await wait(page, 3000);
  await page.mouse.wheel(0, 1400);
  await wait(page, 2500);
  await page.setViewportSize({ width: 340, height: 844 });
  await wait(page, 2500);
  await watchName(page);
  await wait(page, 200);
  await parked(page, "390 narrowed to 340");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/docked-390-to-340.png` });
  await context.close();
}

for (const [width, height] of [[1440, 900], [1024, 600], [390, 844], [320, 568]]) await letter(width, height);
// The narrowest column the letter opens from.
await letter(840, 900);
await letter(1440, 900, { reduced: true });
await or(1440, { reduced: true });

await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : "\nall page checks passed");
process.exit(failures.length ? 1 : 0);
