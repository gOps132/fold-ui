// Browser checks for the page at /: every component opens and works by keyboard and
// by pointer, stays centred and inside the screen, and the stage settles. Also hash
// links and /sdk, the hero docking into the nav, the agent letter and the settings list. Run against a production build.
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

async function open(width, { reduced = false, hash = "" } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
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

/** No fold overlay left and only the live face on the stage. */
const settled = (page) =>
  page
    .waitForFunction(() => {
      const scene = document.querySelector(".d-scene");
      return scene.children.length === 1 && !scene.firstElementChild.style.opacity;
    }, null, { timeout: 5000 })
    .then(() => true, () => false);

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
    await press(page, "Enter", 900);
    const on = (await stage.getByRole("status").innerText()).startsWith("Three sheets");
    await press(page, "Enter", 900);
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

/** The agent letter: opens when reached, seals on copy, opens from the seal, says when a copy is blocked. */
async function letter(width, blocked) {
  const { page, errors, context } = await open(width);
  if (!blocked) await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  else await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"))));
  const box = page.locator(".s-letter");
  const sealed = async () => (await box.getAttribute("data-sealed")) !== null;
  /** Waits for the letter to be open or sealed, then for the paper to come to rest. */
  const becomes = async (shut) => {
    await page.waitForFunction((shut) => document.querySelector(".s-letter").hasAttribute("data-sealed") === shut, shut, { timeout: 10000 }).catch(() => {});
    await wait(page, 1500);
  };
  await box.evaluate((n) => n.scrollIntoView({ block: "center" }));
  await becomes(false);
  const copy = page.locator(".l-low .s-copy");
  check(!(await sealed()) && (await copy.isVisible()), `${width} letter: opens when scrolled to`);
  await copy.focus();
  await press(page, "Enter", 500);
  if (!blocked) await becomes(true);
  if (blocked) {
    check(!(await sealed()) && (await box.getByText("Your browser blocked the copy.", { exact: false }).isVisible()), `${width} letter: a blocked copy stays open and says so`);
  } else {
    const text = await page.evaluate(() => navigator.clipboard.readText());
    check(text.includes("/llms.txt") && (await sealed()) && (await box.getByText("Copied. Paste it to your agent.").isVisible()), `${width} letter: Copy copies the prompt, then seals`);
    check((await focused(page)).name === "Open the letter", `${width} letter: focus moves to the seal`);
    await press(page, "Enter", 100);
    await becomes(false);
    check(!(await sealed()) && (await focused(page)).name.startsWith("Cop"), `${width} letter: the seal opens it and focus returns to Copy`);
    await copy.click();
    await becomes(true);
    await page.getByRole("button", { name: "Open the letter" }).click();
    await becomes(false);
    check(!(await sealed()), `${width} letter: seals and reopens by pointer`);
  }
  check(errors.length === 0, `${width} letter: no console errors ${errors.join(" | ")}`);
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

for (const width of [1440, 390]) {
  const { page, errors, context } = await open(width);
  const stage = page.locator("#stage");
  await page.locator("#t-fold-button").focus();

  for (const [i, id] of IDS.entries()) {
    if (i) {
      await page.locator(`#t-${tabId(IDS[i - 1])}`).focus();
      await page.keyboard.press("ArrowDown");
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
    await page.locator(`#t-${tabId(id)}`).click();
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
  await page.locator("#t-fold-button").click();
  for (const id of ["menu", "calendar", "card", "toast", "text", "tabs", "switch"]) {
    await page.locator(`#t-${tabId(id)}`).click();
    await wait(page, 60);
  }
  check((await settled(page)) && (await page.locator("#t-fold-switch").getAttribute("aria-selected")) === "true", `${width}: fast switching settles on the last choice`);

  await page.goBack();
  await settled(page);
  check(page.url().endsWith("#tabs") && (await page.locator("#t-fold-tabs").getAttribute("aria-selected")) === "true", `${width}: Back returns to the previous component`);

  check(errors.length === 0, `${width}: no console errors or warnings ${errors.join(" | ")}`);
  await context.close();

  for (const [hash, id] of [["sdk#calendar", "calendar"], ["#origami-figure", "figure"], ["#fold-toast", "toast"], ["sdk#text", "text"]]) {
    const linked = await open(width, { hash });
    const tab = linked.page.locator(`#t-${tabId(id)}`);
    const top = await linked.page.locator("#components").evaluate((n) => Math.round(n.getBoundingClientRect().top));
    check((await tab.getAttribute("aria-selected")) === "true" && top >= 0 && top < 200 && new URL(linked.page.url()).pathname === "/", `${width} /${hash}: lands on / with ${id} on the stage (${top})`);
    await linked.context.close();
  }
  await letter(width, false);
  await letter(width, true);
  await settings(width);
  await hero(width);
  await links(width);
  await dressed(width);

  const still = await open(width, { reduced: true });
  for (const id of ["switch", "card", "progress"]) {
    await still.page.locator(`#t-${tabId(id)}`).click();
    const seen = await still.page.evaluate(() => {
      const moves = document.getAnimations().filter((a) => a.effect.target?.closest(".d-scene > [inert]"));
      return {
        props: [...new Set(moves.flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k))))],
        ms: [...new Set(moves.map((a) => a.effect.getTiming().duration))],
      };
    });
    const fadeOnly = !seen.props.some((p) => /transform|rotate|translate|scale|clip/i.test(p));
    check(fadeOnly && seen.ms.join() === "180", `${width} reduced motion ${id}: a 180 ms cross-fade (${JSON.stringify(seen)})`);
    check(await settled(still.page), `${width} reduced motion ${id}: settles`);
  }
  check(still.errors.length === 0, `${width} reduced motion: no console errors ${still.errors.join(" | ")}`);
  await still.context.close();
}

await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : "\nall page checks passed");
process.exit(failures.length ? 1 : 0);
