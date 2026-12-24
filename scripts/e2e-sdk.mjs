// Browser checks for /sdk: every component opens and works by keyboard, stays
// centred and inside the screen, and the stage settles. Run against a production build.
//
//   BASE_URL=http://localhost:3300 SHOTS=.verification/sdk node scripts/e2e-sdk.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3300";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const IDS = "button menu tooltip field select checkbox switch number calendar card dialog drawer toast tabs accordion progress text figure".split(" ");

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
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/sdk${hash}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  return { page, errors, context };
}

/** No fold overlay left and only the live face on the stage. */
const settled = (page) =>
  page
    .waitForFunction(() => {
      const scene = document.querySelector(".sdk-scene");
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
    const face = document.querySelector(".sdk-face");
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
    const first = await focused(page);
    await press(page, "Tab");
    const second = await focused(page);
    return first.onStage && second.onStage && first.name !== second.name && (await stage.locator("button").count()) === 2;
  },
  async menu({ page, stage }) {
    await press(page, "Tab");
    await press(page, "ArrowDown");
    const fits = await inside(stage.getByRole("menu"));
    await press(page, "ArrowDown", 100);
    await press(page, "Enter");
    return fits && (await stage.getByRole("status").innerText()) === "Moved.";
  },
  async tooltip({ page, stage }) {
    await press(page, "Tab");
    const tip = stage.getByRole("tooltip").first();
    const shown = (await tip.isVisible()) && (await inside(tip));
    const described = await page.evaluate(() => Boolean(document.activeElement.closest("[aria-describedby]")));
    await press(page, "Escape");
    const gone = !(await tip.isVisible());
    await press(page, "Tab");
    const last = stage.getByRole("tooltip").filter({ visible: true });
    return shown && described && gone && (await inside(last));
  },
  async field({ page, stage }) {
    await press(page, "Tab");
    await page.keyboard.type("nope");
    await press(page, "Enter");
    const wrong = await stage.getByText("Enter an email like name@example.com.").isVisible();
    await page.keyboard.type("@example.com");
    await press(page, "Enter");
    return wrong && (await stage.getByText("Looks right.").isVisible());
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
    return stage.getByRole("checkbox", { name: "Gampi" }).isChecked();
  },
  async switch({ page, stage }) {
    await press(page, "Tab");
    const control = stage.getByRole("switch", { name: "Email me when it ships" });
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
    const note = stage.getByText("Flat post, three days");
    const shown = (await note.isVisible()) && (await inside(note));
    await press(page, "Enter", 900);
    return shown && (await stage.getByRole("button", { name: "Show delivery" }).getAttribute("aria-expanded")) === "false";
  },
  async toast({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Enter", 800);
    const toast = stage.locator("[data-fold-toast]");
    const fits = (await toast.isVisible()) && (await inside(toast));
    const said = (await stage.getByRole("status").innerText()) === "Sheet archived.";
    await toast.getByRole("button", { name: "Undo" }).focus();
    await press(page, "Enter", 900);
    return fits && said && !(await toast.isVisible());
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
    return (await stage.getByRole("button", { name: "Which weight folds best?" }).getAttribute("aria-expanded")) === "true";
  },
  async progress({ page, stage }) {
    await press(page, "Tab");
    await press(page, "Enter");
    return (await stage.getByRole("progressbar").getAttribute("aria-valuenow")) === "55";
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

for (const width of [1440, 390]) {
  const { page, errors, context } = await open(width);
  const stage = page.locator("#stage");
  await page.locator("#t-button").focus();

  for (const [i, id] of IDS.entries()) {
    if (i) {
      await page.locator(`#t-${IDS[i - 1]}`).focus();
      await page.keyboard.press("ArrowDown");
    }
    const done = await settled(page);
    await wait(page, 400);
    const selected = (await page.locator(`#t-${id}`).getAttribute("aria-selected")) === "true";
    check(done && selected && new URL(page.url()).hash === (i ? `#${id}` : ""), `${width} ${id}: opens from the index by keyboard and settles`);

    const off = await offCentre(page);
    // The menu sits high on purpose, leaving room for its list.
    check(Math.abs(off[0]) <= 2 && (id === "menu" || Math.abs(off[1]) <= 2), `${width} ${id}: centred (${off})`);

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

  // Fast switching ends on the last one asked for, with nothing left behind.
  await page.locator("#t-button").click();
  for (const id of ["menu", "calendar", "card", "toast", "text", "tabs", "switch"]) {
    await page.locator(`#t-${id}`).click();
    await wait(page, 60);
  }
  check((await settled(page)) && (await page.locator(".sdk-face").getAttribute("data-component")) === "switch", `${width}: fast switching settles on the last choice`);

  await page.goBack();
  await settled(page);
  check(page.url().endsWith("#tabs") && (await page.locator(".sdk-face").getAttribute("data-component")) === "tabs", `${width}: Back returns to the previous component`);

  check(errors.length === 0, `${width}: no console errors or warnings ${errors.join(" | ")}`);
  await context.close();

  const linked = await open(width, { hash: "#calendar" });
  check((await linked.page.locator(".sdk-face").getAttribute("data-component")) === "calendar", `${width}: /sdk#calendar opens the calendar`);
  await linked.context.close();

  const still = await open(width, { reduced: true });
  for (const id of ["switch", "card", "progress"]) {
    await still.page.locator(`#t-${id}`).click();
    const seen = await still.page.evaluate(() => {
      const moves = document.getAnimations().filter((a) => a.effect.target?.closest("[data-fold-overlay]"));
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

  // Inverted paper (tooltip, chosen option, toast) stays readable in dark.
  const dark = await open(width);
  await dark.page.evaluate(() => document.documentElement.classList.add("dark"));
  for (const [id, key, selector] of [
    ["tooltip", null, '[role="tooltip"]'],
    ["select", "ArrowDown", '[role="option"][aria-selected="true"]'],
    ["toast", "Enter", '[data-fold-toast]'],
  ]) {
    await dark.page.locator(`#t-${id}`).click();
    await settled(dark.page);
    await press(dark.page, "Tab");
    if (key) await press(dark.page, key);
    await wait(dark.page, 800);
    const ratio = await dark.page.evaluate((selector) => {
      const luminance = (rgb) =>
        rgb.match(/[\d.]+/g).slice(0, 3)
          .map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const painted = (n) => getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)";
      // Every painted surface on the stage that holds its own text.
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
    check(ratio >= 4.5, `${width} dark ${id}: text contrast ${ratio.toFixed(2)}`);
  }
  await dark.context.close();
}

await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : "\nall /sdk checks passed");
process.exit(failures.length ? 1 : 0);
