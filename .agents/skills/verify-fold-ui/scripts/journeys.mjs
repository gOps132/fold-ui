// User journeys for fold-ui, one per feature slug (see ../features/README.md).
// Each journey gets the harness `h` from drive.mjs: h.open, h.check, h.shot,
// h.waitFor, h.palettes. Journeys only use what a visitor can reach: links,
// buttons, labels, visible text, keyboard, and what the canvas looks like.

import { readFile } from "node:fs/promises";

// Hash a canvas's pixels. A fold is still moving while the hash changes.
async function canvasHash(page, selector) {
  return page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => e instanceof HTMLCanvasElement);
    if (!els.length) return null;
    let h = 0;
    let len = 0;
    for (const el of els) {
      const url = el.toDataURL();
      len += url.length;
      for (let i = 0; i < url.length; i += 5) h = (Math.imul(h, 31) + url.charCodeAt(i)) | 0;
    }
    return `${h}:${len}`;
  }, selector);
}

// How far the first and last frame of a saved video are from the canvas as it is now (mean channel difference, 0 to 255).
async function filmAgainst(page, selector, { name, bytes }) {
  const url = `data:video/${name.split(".").pop()};base64,${bytes.toString("base64")}`;
  return page.evaluate(async ([sel, src]) => {
    const shown = document.querySelector(sel);
    const film = Object.assign(document.createElement("video"), { muted: true, src });
    const next = (event) => new Promise((ok, no) => { film.addEventListener(event, ok, { once: true }); film.addEventListener("error", () => no(new Error("the video does not play")), { once: true }); });
    await next("loadeddata");
    // A recorded webm only knows its length once it has been read to the end.
    if (!Number.isFinite(film.duration)) { const found = next("seeked"); film.currentTime = 1e6; await found; }
    const [w, h] = [film.videoWidth, film.videoHeight];
    const pixels = (draw) => {
      const c = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d");
      draw(c);
      return c.getImageData(0, 0, w, h).data;
    };
    const still = pixels((c) => {
      c.fillStyle = getComputedStyle(shown.closest(".c-stage") ?? shown.closest("section") ?? shown).backgroundColor;
      c.fillRect(0, 0, w, h);
      c.drawImage(shown, 0, 0, w, h);
    });
    const at = async (time) => {
      const there = next("seeked");
      film.currentTime = time;
      await there;
      const frame = pixels((c) => c.drawImage(film, 0, 0));
      let sum = 0;
      for (let i = 0; i < frame.length; i++) sum += Math.abs(frame[i] - still[i]);
      return sum / (w * h * 3);
    };
    const seconds = film.duration;
    return { seconds, start: await at(0.1), end: await at(seconds - 0.05) };
  }, [selector, url]);
}

// Sample the canvas until it has changed at least once and then holds still
// for `stable` samples in a row. Returns { moved, settled, last }.
async function settleCanvas(page, selector, { timeout = 12000, interval = 200, stable = 4 } = {}) {
  const end = Date.now() + timeout;
  const seen = [];
  while (Date.now() < end) {
    seen.push(await canvasHash(page, selector));
    await page.waitForTimeout(interval);
    const tail = seen.slice(-stable);
    if (tail.length === stable && tail.every((v) => v === tail[0] && v !== null)) break;
  }
  const first = seen[0];
  const last = seen.at(-1);
  const moved = seen.some((v) => v !== first);
  const settled = seen.length >= stable && seen.slice(-stable).every((v) => v === last && v !== null);
  return { moved, settled, last };
}

const noErrors = (h, name, errors) =>
  h.check(`${name}: no console or page errors`, errors.length === 0, errors.join(" / "));

// What a press does to the selected piece on the canvas: the lowest and last progress it reads,
// and how many different pictures the paper showed on the way.
async function watchPreview(page, press, wait = 2500) {
  await page.evaluate(() => {
    const output = document.querySelector('aside[aria-label="Settings"] output');
    const paper = document.querySelector(".c-fold[data-selected] canvas");
    const seen = (window.__seen = { read: [], pictures: new Set(paper ? [paper.toDataURL()] : []) });
    const record = () => {
      const n = parseFloat(output?.textContent ?? "");
      if (Number.isFinite(n)) seen.read.push(n);
    };
    seen.observer = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          const v = parseFloat(n.textContent ?? "");
          if (Number.isFinite(v)) seen.read.push(v);
        }
      }
      record();
    });
    if (output) seen.observer.observe(output, { childList: true, characterData: true, subtree: true });
    const frame = () => {
      record();
      const current = document.querySelector(".c-fold[data-selected] canvas");
      if (current) seen.pictures.add(current.toDataURL());
      if (window.__seen === seen) requestAnimationFrame(frame);
    };
    frame();
  });
  await press();
  await page.waitForTimeout(wait);
  return page.evaluate(() => {
    const { read, pictures, observer } = window.__seen;
    observer.disconnect();
    delete window.__seen;
    return { low: Math.min(...read), end: read.at(-1), pictures: pictures.size };
  });
}

/** Opens one of the settings' closed sections, unless it is open already. */
async function openSection(settings, name) {
  const trigger = settings.getByRole("region", { name, exact: true }).getByRole("button", { name, exact: true }).first();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
}

/** Every preset, the one already chosen and Play at 100% fold the paper again from flat. */
async function replays(h, page, tag = "") {
  const settings = page.getByRole("complementary", { name: "Settings" });
  const full = () => h.waitFor(async () => (await settings.locator("output").first().textContent()).trim() === "100%", { timeout: 8000 });
  await full();
  await openSection(settings, "Presets");
  const presetsRegion = settings.getByRole("region", { name: "Presets", exact: true });
  const presets = presetsRegion.getByRole("list").getByRole("button");
  const names = await presets.allTextContents();
  const failed = [];
  for (const name of [...names, names.at(-1)]) {
    await full();
    const got = await watchPreview(page, () => presetsRegion.getByRole("button", { name, exact: true }).click());
    if (!(got.low < 50 && got.end === 100 && got.pictures > 2)) failed.push(`${name} ${JSON.stringify(got)}`);
  }
  h.check(`${tag}every preset, chosen again too, replays the fold and ends folded`, !failed.length && names.length === 8, failed.join("; ") || names.join(", "));

  await full();
  const played = await watchPreview(page, () => settings.getByRole("button", { name: "Play", exact: true }).click());
  h.check(`${tag}Play at 100% folds again from flat`, played.low < 50 && played.end === 100 && played.pictures > 2, JSON.stringify(played));

  // Presets picked faster than a fold takes still end in one fold, folded and still.
  for (const name of names) await presetsRegion.getByRole("button", { name, exact: true }).click();
  const after = await full();
  const still = await settleCanvas(page, ".c-fold[data-selected] canvas", { timeout: 8000 });
  h.check(`${tag}quick preset choosing ends folded and still`, Boolean(after) && still.settled, `settled=${still.settled}`);
}

/** Every label says what the visitor will see, and one thing has one name. */
async function plainWords(h) {
  const OLD = /\b(chains?|washi|stage|morph mode|envelope|stretch paper|non-physical|conserves|every step|two shapes|mistakes|the element|single fold|every fold|this fold|folds from)\b/i;
  /** What can be read or heard, without the code the page shows. */
  const said = (page) => page.evaluate(() => {
    for (const el of document.querySelectorAll("pre, code, textarea")) el.style.display = "none";
    const names = [...document.querySelectorAll("[aria-label]")].map((el) => el.getAttribute("aria-label"));
    return [document.body.innerText, ...names].join("\n");
  });
  const clean = async (page, where) => {
    const old = (await said(page)).split("\n").filter((line) => OLD.test(line));
    h.check(`${where}: no words only the engine's authors know`, old.length === 0, old.join(" | "));
  };

  const home = await h.open("/", { width: 1280 });
  await home.page.getByRole("button", { name: "Typo warnings" }).scrollIntoViewIfNeeded().catch(() => {});
  for (const name of ["Colours per step", "Star to ring", "Typo warnings"])
    h.check(`the home page sample "${name}" says what it shows`, (await home.page.getByRole("button", { name, exact: true }).count()) === 1);
  h.check("the home page names the HTML element", (await home.page.getByRole("heading", { name: "The HTML element" }).count()) === 1);
  await clean(home.page, "home");

  for (const touch of [false, true]) {
    const { page } = await h.open("/playground", touch ? { width: 390, height: 844, touch } : { width: 1280 });
    await page.locator(".c-grab").first().waitFor();
    const settings = page.getByRole("complementary", { name: "Settings" });
    const who = touch ? "touch" : "mouse";
    const hint = page.locator(".c-hint");
    const how = (await hint.count()) ? await hint.innerText() : "";
    const lines = how.split(/(?<=\.)\s+/).filter(Boolean);
    h.check(`${who}: the canvas instructions are short lines`,
      lines.length >= 1 && lines.length <= 2 && lines.every((line) => line.length <= 60), JSON.stringify(lines));
    h.check(`${who}: they speak only of it`,
      touch ? /\btap\b/i.test(how) && !/click|ctrl|scroll|mouse/i.test(how) : /click/i.test(how) && !/\btap\b|pinch/i.test(how), how);
    await page.locator(".c-stage").click({ position: { x: 8, y: 300 } });
    h.check(`${who}: the instructions go once the canvas is used`, (await hint.count()) === 0);
    if (!(await settings.count())) await page.getByRole("button", { name: "Settings" }).click();
    if (!touch) {
      for (const name of ["Textured", "Plain", "Tinted"])
        h.check(`the background "${name}" says how it looks`, (await settings.getByRole("button", { name, exact: true }).count()) === 1);
      await clean(page, "canvas");
      await page.locator(".c-grab").nth(0).click();
      await clean(page, "canvas text settings");
      await page.locator(".c-grab").nth(1).click();
      await clean(page, "canvas shape settings");
      await page.locator(".c-grab").nth(2).click();
      h.check("the third piece is a sequence", (await settings.getByRole("heading", { name: "Sequence" }).count()) === 1);
      await clean(page, "canvas sequence settings");
    }
  }
}

/** On a phone: Install in the nav, a tap opens a fold's settings, and no other gesture does. */
async function phoneSettings(h) {
  for (const path of ["/", "/playground"]) {
    const { page } = await h.open(path, { width: 390, height: 844 });
    const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
    const boxes = await links.evaluateAll((els) => els.map((el) => [el.textContent.trim() || el.ariaLabel, el.getBoundingClientRect().toJSON()]));
    h.check(`390px ${path}: every nav link, Install too, is a 44px target on screen`,
      boxes.some(([name]) => name === "Install") && boxes.every(([, b]) => b.width >= 44 && b.height >= 44 && b.left >= 0 && b.right <= 390),
      JSON.stringify(boxes.map(([n, b]) => [n, Math.round(b.left), Math.round(b.width), Math.round(b.height)])));
    h.check(`390px ${path}: no sideways scroll with Install`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }

  const { page, errors } = await h.open("/playground", { width: 390, height: 844, touch: true });
  const folds = page.locator(".c-grab");
  await folds.first().waitFor();
  const settings = page.getByRole("complementary", { name: "Settings" });
  const cdp = await page.context().newCDPSession(page);
  const middle = async (locator) => {
    const b = await locator.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  /** Each finger goes from its first point to its second, all down together. */
  const swipe = async (...fingers) => {
    const at = (t) => fingers.map(([a, b], id) => ({ id, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let step = 1; step <= 6; step++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step / 6) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(400);
  };
  const by = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

  let at = await middle(folds.nth(1));
  await swipe([at, by(at, 40, 30)]);
  h.check("390px: dragging a fold leaves the settings closed", (await settings.count()) === 0);
  const bare = { x: 30, y: 760 };
  await swipe([bare, by(bare, 0, -30)]);
  h.check("390px: panning leaves the settings closed", (await settings.count()) === 0);
  at = await middle(folds.nth(1));
  await swipe([at, at], [bare, by(bare, 60, -60)]);
  h.check("390px: pinching leaves the settings closed", (await settings.count()) === 0);
  const zoom = page.getByRole("button", { name: "Zoom controls" });
  await zoom.tap();
  await page.getByRole("button", { name: "Show all" }).tap();
  await zoom.tap();

  await folds.nth(1).tap();
  await page.waitForTimeout(500);
  h.check("390px: tapping a fold opens its settings",
    (await settings.count()) === 1 && (await settings.getByRole("heading", { name: "Shape" }).count()) === 1);
  const inSight = async () => {
    const fold = await folds.nth(1).boundingBox();
    const sheet = await settings.boundingBox();
    const bars = await page.locator(".c-tools").boundingBox();
    const corner = await page.locator(".c-zoom").boundingBox();
    const clear = fold.x >= corner.x + corner.width || fold.x + fold.width <= corner.x || fold.y >= corner.y + corner.height || fold.y + fold.height <= corner.y;
    return [clear && fold.y >= bars.y + bars.height - 1 && fold.y + fold.height <= sheet.y + 1 && fold.x >= -1 && fold.x + fold.width <= 391,
      JSON.stringify({ fold, sheet: sheet.y, bars: bars.y + bars.height, corner })];
  };
  if (await settings.count()) h.check("390px: the selected fold stays in sight above its settings", ...(await inSight()));
  await h.shot(page, "phone-fold-settings");
  await page.getByRole("button", { name: "Settings" }).tap();
  h.check("390px: closing the settings returns to the canvas", (await settings.count()) === 0 && (await folds.count()) === 3);
  noErrors(h, "canvas phone touch", errors);
}

/** A tap that drifts a few pixels is still a tap: nothing moves and Undo keeps what it had. */
async function drifting(h, touch) {
  const { page, errors } = await h.open("/playground", { width: 1280, touch });
  const folds = page.locator(".c-fold");
  await folds.first().waitFor();
  const who = touch ? "touch" : "mouse";
  const undo = page.getByRole("button", { name: "Undo" });
  const places = () => folds.evaluateAll((els) => els.map((el) => ["left", "top", "width", "height"].map((side) => Math.round(parseFloat(el.style[side])))));
  const unmoved = async (want) => JSON.stringify(await places()) === JSON.stringify(want);
  const cdp = await page.context().newCDPSession(page);
  const pull = async (locator, dx, dy) => {
    const b = await locator.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (touch) {
      const send = (type, t) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + dx * t, y: y + dy * t }] });
      await send("touchStart", 0);
      for (let step = 1; step <= 6; step++) await send("touchMove", step / 6);
      await send("touchEnd", 1);
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
    }
    await page.waitForTimeout(400);
  };
  const grab = page.locator(".c-grab");
  const start = await places();

  await pull(grab.nth(1), 3, 2);
  h.check(`${who}: a drifting tap does not move a piece`, await unmoved(start), JSON.stringify(await places()));
  h.check(`${who}: and leaves nothing to undo`, await undo.isDisabled());
  await pull(page.locator(".c-size"), 3, 2);
  h.check(`${who}: a drifting tap on the corner does not resize`, await unmoved(start), JSON.stringify(await places()));
  h.check(`${who}: and leaves nothing to undo after the corner`, await undo.isDisabled());

  await pull(page.locator(".c-size"), 40, 30);
  const resized = !(await unmoved(start));
  await undo.click();
  await page.waitForTimeout(400);
  h.check(`${who}: one resize is one undo step`, resized && (await unmoved(start)) && (await undo.isDisabled()));

  await pull(grab.nth(1), 40, 30);
  const moved = !(await unmoved(start));
  await undo.click();
  await page.waitForTimeout(400);
  h.check(`${who}: one drag is one undo step`, moved && (await unmoved(start)) && (await undo.isDisabled()));

  await grab.nth(1).press("Delete");
  await pull(grab.first(), 3, 2);
  await undo.click();
  await page.waitForTimeout(400);
  h.check(`${who}: Undo after a drifting tap brings the deleted piece back`, (await folds.count()) === 3 && (await unmoved(start)), `${await folds.count()}`);
  noErrors(h, `canvas drift ${who}`, errors);
}

/** Undo by button and keys, and the question before the sheet is cleared. */
async function undoing(h) {
  const { page, errors } = await h.open("/playground", { width: 1280 });
  const folds = page.locator(".c-fold");
  await folds.first().waitFor();
  const settings = page.getByRole("complementary", { name: "Settings" });
  const undo = page.getByRole("button", { name: "Undo" });
  if (!(await undo.count())) return h.check("there is an Undo button", false);
  const places = () => folds.evaluateAll((els) => els.map((el) => ["left", "top", "width", "height"].map((side) => Math.round(parseFloat(el.style[side])))));
  const same = async (want) => Boolean(await h.waitFor(async () => JSON.stringify(await places()) === JSON.stringify(want), { timeout: 3000 }));
  h.check("Undo is unavailable with nothing to undo", await undo.isDisabled());
  const start = await places();

  await page.locator(".c-grab").nth(1).press("Delete");
  h.check("a fold is deleted", (await folds.count()) === 2);
  await undo.click();
  h.check("Undo brings the deleted fold back in its place", await same(start));

  const box = await folds.first().boundingBox();
  await page.mouse.move(box.x + 30, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 60, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press("ControlOrMeta+z");
  h.check("one undo takes back one whole drag", await same(start));
  h.check("and there is nothing left to undo", await undo.isDisabled());

  await page.locator(".c-grab").first().click();
  await openSection(settings, "Paper");
  const width = settings.getByRole("slider", { name: "Width", exact: true });
  await width.scrollIntoViewIfNeeded();
  const track = await width.boundingBox();
  await page.mouse.move(track.x + track.width * 0.3, track.y + track.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * 0.6, track.y + track.height / 2, { steps: 8 });
  await page.mouse.up();
  const sized = !(await same(start));
  await undo.click();
  h.check("one undo takes back one whole slider movement", sized && (await same(start)));

  const text = settings.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await text.press("End");
  await page.keyboard.type("x");
  await page.keyboard.press("ControlOrMeta+z");
  h.check("in a field the shortcut undoes the typing, not the canvas", (await text.inputValue()) === "Fold");

  await page.locator(".c-stage").click({ position: { x: 5, y: 400 } });
  await openSection(settings, "Scene");
  const clear = settings.getByRole("button", { name: "Remove every piece" });
  let native = false;
  page.once("dialog", (d) => { native = true; d.dismiss(); });
  await clear.click();
  const ask = page.getByRole("alertdialog");
  h.check("removing every fold asks in the fold-ui Alert Dialog", !native && (await ask.isVisible()));
  if (native || !(await ask.isVisible())) return;
  await page.waitForTimeout(800);
  await h.shot(page, "remove-every");
  await ask.getByRole("button", { name: "Cancel" }).click();
  h.check("cancelling changes nothing", await same(start));
  h.check("focus goes back to the button", Boolean(await h.waitFor(() => clear.evaluate((el) => el === document.activeElement), { timeout: 3000 })));
  await page.locator(".c-grab").nth(1).press("Delete");
  await clear.click();
  await ask.getByRole("button", { name: "Cancel" }).focus();
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(400);
  h.check("the undo shortcut does nothing while the question is open", (await folds.count()) === 2, `${await folds.count()}`);
  await ask.getByRole("button", { name: "Cancel" }).click();
  if ((await folds.count()) === 2) await undo.click();
  h.check("and works again once it is closed", await same(start));
  await clear.click();
  await ask.getByRole("button", { name: "Remove every piece" }).click();
  h.check("confirming empties the sheet", (await folds.count()) === 0);
  await undo.click();
  h.check("and Undo brings every fold back", await same(start));
  noErrors(h, "canvas undo", errors);
}

export const FEATURES = [
  {
    slug: "landing-page",
    title: "Front page: hero, nav, sections, settings list, the word or, agent letter, /sdk redirect",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });
      const title = page.getByRole("heading", { level: 1 });
      await title.waitFor();
      h.check("hero title renders", (await title.textContent()) === "Interface components that fold like paper.");
      const nav = page.getByRole("navigation", { name: "Main" });
      const labels = await nav.getByRole("link").evaluateAll((links) =>
        links.map((a) => (a.getAttribute("aria-label") || a.textContent || "").trim()));
      h.check("nav has Components, Playground, Install, GitHub",
        labels.join().includes("Components,Playground,Install,fold-ui on GitHub"), labels.join(", "));
      h.check("the landing page links to /playground from the menu and under the editor",
        (await nav.getByRole("link", { name: "Playground", exact: true }).getAttribute("href")) === "/playground" &&
        (await page.getByRole("link", { name: "Open the playground for every control" }).getAttribute("href")) === "/playground");
      for (const id of ["top", "components", "element", "install"]) {
        h.check(`section #${id} is on the page`, (await page.locator(`#${id}`).count()) === 1);
      }
      for (const name of ["Style it from CSS", "Fold it by scrolling", "Hand it to an agent"]) {
        h.check(`section "${name}" is on the page`, (await page.getByRole("heading", { name, level: 2 }).count()) === 1);
      }
      await page.waitForTimeout(3000);
      await h.shot(page, "hero");

      const mark = await page.locator("[data-dock]").boundingBox();
      const clip = { x: mark.x, y: mark.y, width: Math.max(mark.width, 8), height: Math.max(mark.height, 8) };
      const before = await page.screenshot({ clip });
      await page.mouse.wheel(0, 1400);
      const docked = await h.waitFor(async () => (await title.evaluate((n) => n.getBoundingClientRect().bottom <= 0)) && !before.equals(await page.screenshot({ clip })), { timeout: 15000 });
      h.check("scrolling folds the hero into the nav mark", Boolean(docked));
      await h.shot(page, "docked");

      const trigger = page.getByRole("button", { name: /^All \d+ paper settings$/ });
      const table = page.getByRole("table", { name: /paper settings/ });
      await trigger.scrollIntoViewIfNeeded();
      const count = Number((await trigger.innerText()).match(/\d+/)[0]);
      h.check("the settings list starts folded shut", (await trigger.getAttribute("aria-expanded")) === "false" && (await table.filter({ visible: true }).count()) === 0);
      await trigger.click();
      h.check(`it opens to ${count} rows`, Boolean(await h.waitFor(async () => (await table.getByRole("row").count()) === count + 1, { timeout: 5000 })));
      await h.shot(page, "settings-open");
      await trigger.press("Enter");
      h.check("Enter folds it shut", Boolean(await h.waitFor(async () => (await table.filter({ visible: true }).count()) === 0, { timeout: 10000 })));

      const order = await page.locator("main :is(h2, .s-or)").evaluateAll((all) => all.map((n) => (n.matches(".s-or") ? "or" : n.textContent.trim())));
      h.check("the editor, style, scrolling, install, \"or\" and the letter come in that order",
        order.join().includes(["Fold anything", "Style it from CSS", "Fold it by scrolling", "Install", "or", "Hand it to an agent"].join()), order.join(", "));
      await page.locator(".s-or").evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
      h.check("\"or\" is folded from paper", Boolean(await h.waitFor(async () => (await page.locator(".s-or fold-origami").count()) === 1, { timeout: 5000 })));
      await page.waitForTimeout(3500);
      await h.shot(page, "or");

      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
      const letter = page.locator(".s-letter");
      await letter.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
      const sealed = (shut) => h.waitFor(async () => ((await letter.getAttribute("data-sealed")) !== null) === shut, { timeout: 15000 });
      const modal = () => letter.evaluate((n) => Boolean(n.querySelector("dialog")?.matches(":modal")));
      const open = page.getByRole("button", { name: "Open the letter" });
      await page.waitForTimeout(1500);
      h.check("the letter stays sealed until pressed", Boolean(await sealed(true)) && !(await modal()));
      await h.shot(page, "letter-sealed");
      await open.click();
      h.check("pressing it opens it as a modal", Boolean(await sealed(false)) && (await modal()));
      await page.waitForTimeout(2500);
      await h.shot(page, "letter-open");
      await page.locator(".l-low .s-copy").click();
      h.check("Copy puts it back sealed", Boolean(await h.waitFor(async () => !(await modal()) && (await letter.getAttribute("data-sealed")) !== null, { timeout: 15000 })));
      h.check("the prompt is on the clipboard", (await page.evaluate(() => navigator.clipboard.readText())).includes("/llms.txt"));
      await open.click();
      h.check("it opens again", Boolean(await sealed(false)));
      await page.keyboard.press("Escape");
      h.check("Esc puts it back", Boolean(await h.waitFor(async () => !(await modal()), { timeout: 15000 })));

      await page.goto(new URL("/sdk#calendar", page.url()).href, { waitUntil: "networkidle" });
      const at = new URL(page.url());
      h.check("/sdk redirects to / and keeps the hash", at.pathname === "/" && at.hash === "#calendar", at.href);
      noErrors(h, "front page desktop", errors);

      const mobile = await h.open("/", { width: 375, height: 812 });
      const m = mobile.page;
      await m.getByRole("heading", { level: 1 }).waitFor();
      const overflow = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      h.check("375px: no horizontal overflow", overflow <= 0, `overflow ${overflow}px`);
      await m.waitForTimeout(3000);
      await h.shot(m, "mobile");
      noErrors(h, "front page mobile", mobile.errors);

      for (const width of [320, 344, 367, 375]) {
        await m.setViewportSize({ width, height: 720 });
        await m.evaluate(() => scrollTo({ top: 420, behavior: "instant" }));
        await m.waitForTimeout(2500);
        const at = await m.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const mark = box("[data-dock]"), name = box(".d-brand span");
          const mids = [...document.querySelectorAll('nav[aria-label="Main"] a')].map((a) => {
            const r = a.getBoundingClientRect();
            return r.top + r.height / 2;
          });
          const nav = [...document.querySelectorAll('nav[aria-label="Main"] a')].map((a) => a.getBoundingClientRect());
          return {
            overlap: Math.max(...nav.slice(1).map((r, i) => nav[i].right - r.left)),
            rows: Math.max(...mids, name.top + name.height / 2) - Math.min(...mids, name.top + name.height / 2),
            beside: mark.right <= name.left + 1 && mark.top >= 0 && mark.top < name.bottom && mark.bottom > name.top,
            label: getComputedStyle(document.querySelector(".d-label")).visibility,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        h.check(`${width}px: the name and the nav share one line`, at.rows < 10, `spread ${Math.round(at.rows)}px`);
        h.check(`${width}px: the docked mark sits beside the name`, at.beside);
        h.check(`${width}px: no header link covers its neighbour`, at.overlap <= 0.5, `overlap ${at.overlap.toFixed(1)}px`);
        h.check(`${width}px: the headline stays painted while the sheet folds`, at.label === "visible", at.label);
        h.check(`${width}px: no horizontal overflow after scrolling`, at.overflow <= 0, `overflow ${at.overflow}px`);
      }
    },
  },

  {
    slug: "theme-switch",
    title: "Colour palette switch changes the ground and persists",
    async run(h) {
      const { page, errors } = await h.open("/playground", { width: 1280 });
      const trigger = page.locator('button[aria-label^="Colours:"]').first();
      await trigger.waitFor();
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      const groundBefore = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

      await trigger.click();
      h.check("the playground has one palette switch, under \"Colours\"",
        (await page.locator('button[aria-label^="Colours:"]').count()) === 1 &&
        (await page.getByRole("region", { name: "Colours", exact: true }).locator('button[aria-label^="Colours:"]').count()) === 1);
      const menu = page.locator('[role="menu"][aria-label="Colour palettes"]').first();
      h.check("trigger opens the Colour palettes menu", await h.waitFor(async () => menu.isVisible(), { timeout: 3000 }));
      h.check("trigger reports aria-expanded=true", (await trigger.getAttribute("aria-expanded")) === "true");

      const items = menu.locator('[role="menuitemradio"]');
      const count = await items.count();
      h.check(`menu lists every palette in lib/themes.ts (${h.palettes})`, count === h.palettes, `menu has ${count}`);
      await h.shot(page, "menu-open");

      // Pick a palette other than the current one.
      let target = -1;
      for (let i = 0; i < count; i++) {
        if ((await items.nth(i).getAttribute("aria-checked")) !== "true") { target = i; break; }
      }
      await items.nth(target).click();
      const after = await h.waitFor(async () => {
        const t = await page.evaluate(() => document.documentElement.dataset.theme);
        return t !== before ? t : null;
      }, { timeout: 3000 });
      h.check("choosing a palette changes data-theme on <html>", Boolean(after) && after !== before, `${before} -> ${after}`);

      const groundAfter = await h.waitFor(async () => {
        const g = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
        return g !== groundBefore ? g : null;
      }, { timeout: 3000 });
      h.check("the page ground (html background) changes colour", Boolean(groundAfter), `${groundBefore} -> ${groundAfter}`);
      const stored = await page.evaluate(() => localStorage.getItem("fold-ui:theme"));
      h.check("choice is written to localStorage under fold-ui:theme", stored === after, `stored ${stored}`);
      await h.shot(page, "after-switch");

      await page.keyboard.press("Escape");
      const focusBack = await h.waitFor(async () =>
        page.evaluate(() => document.activeElement?.getAttribute("aria-label")?.startsWith("Colours:") ?? false), { timeout: 3000 });
      h.check("Escape closes the menu and returns focus to the trigger", Boolean(focusBack));
      h.check("the palette menu is hidden after Escape", await h.waitFor(async () => !(await menu.isVisible()), { timeout: 4000 }));

      // Reload: the ThemeScript restores the choice before paint.
      await page.reload({ waitUntil: "networkidle" });
      const restored = await page.evaluate(() => document.documentElement.dataset.theme);
      h.check("palette survives a reload", restored === after, `after reload ${restored}`);

      // The landing page is always printed in 221, also when reached without a reload.
      const ink = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      const chosen = await ink();
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => { window.sameDocument = true; });
        await page.getByRole("link", { name: "Components", exact: true }).click();
        const printed = await h.waitFor(async () => (await ink()) === "rgb(238, 240, 239)", { timeout: 8000 });
        h.check(`${width}px: the landing page is printed in 221 after following a link back`, Boolean(printed), await ink());
        h.check(`${width}px: the link back did not reload the page`, await page.evaluate(() => window.sameDocument === true));
        const link = page.getByRole("link", { name: "Open the playground for every control" });
        await link.scrollIntoViewIfNeeded();
        await link.click();
        const again = await h.waitFor(async () => new URL(page.url()).pathname === "/playground" && (await ink()) === chosen, { timeout: 8000 });
        h.check(`${width}px: the playground link leads back to the chosen palette`, Boolean(again), `${page.url()} ${await ink()}`);
      }
      noErrors(h, "theme switch", errors);
    },
  },

  {
    slug: "component-demos",
    title: "Component demos: FoldDrawer, ScrollFoldStack, ViewportUnfold",
    async run(h) {
      const { page, errors } = await h.open("/fixtures/motion", { width: 1280 });

      // FoldDrawer: the Details button opens and folds the spec sheet.
      const details = page.locator("#fold-drawer button", { hasText: /^(Details|Hide details)$/ }).first();
      await details.scrollIntoViewIfNeeded();
      h.check("FoldDrawer demo starts closed", (await details.getAttribute("aria-expanded")) === "false");
      // The panel is the <dl> inside FoldDrawer's own root. FoldDrawer keeps its
      // closed content in the DOM (visibility:hidden and inert), so the check
      // reads the panel's visibility, not the enclosing #fold-drawer article,
      // which is always visible.
      const drawer = page.locator('#fold-drawer [data-slot="fold-drawer"]').first();
      const panel = drawer.locator("dl");
      const spec = panel.getByText("100 gsm, cream", { exact: true });
      h.check("FoldDrawer panel is hidden while closed",
        !(await panel.isVisible()) && (await drawer.getAttribute("data-state")) === "closed");
      await details.click();
      h.check("FoldDrawer opens: button says Hide details, aria-expanded true",
        await h.waitFor(async () => (await details.textContent())?.trim() === "Hide details" && (await details.getAttribute("aria-expanded")) === "true", { timeout: 4000 }));
      h.check("FoldDrawer panel is visible once open (data-state=open, aria-hidden=false, spec line shown)",
        await h.waitFor(async () =>
          (await panel.isVisible()) &&
          (await spec.isVisible()) &&
          (await drawer.getAttribute("data-state")) === "open" &&
          (await drawer.getAttribute("aria-hidden")) === "false", { timeout: 4000 }));
      await h.shot(page, "drawer-open");
      await details.click();
      h.check("FoldDrawer folds closed again: panel hidden, data-state=closed, aria-expanded=false",
        await h.waitFor(async () =>
          (await details.getAttribute("aria-expanded")) === "false" &&
          (await drawer.getAttribute("data-state")) === "closed" &&
          !(await panel.isVisible()), { timeout: 6000 }));

      // ScrollFoldStack: the Inbox filter changes the list.
      const scroller = page.locator('[data-slot="stack-demo-scroller"]').first();
      await scroller.scrollIntoViewIfNeeded();
      h.check("ScrollFoldStack inbox demo renders", (await scroller.count()) === 1);
      const filter = page.locator('#scroll-fold-stack [role="group"][aria-label="Filter"]').first();
      const count = async () => page.locator('#scroll-fold-stack ul[aria-label="Messages"] > li').count();
      const all = await count();
      await filter.getByRole("button", { name: "Unread", exact: true }).click();
      const unread = await h.waitFor(async () => {
        const n = await count();
        return n !== all ? n : null;
      }, { timeout: 3000 });
      h.check("Unread filter changes the message list", unread !== null && unread !== all, `All ${all}, Unread ${unread}`);
      await h.shot(page, "stack-unread");
      await filter.getByRole("button", { name: "All", exact: true }).click();
      h.check("All filter restores the full list", await h.waitFor(async () => (await count()) === all, { timeout: 3000 }));

      // ScrollFoldStack: flaps end folded once scrolled through.
      const wraps = page.locator('#scroll-fold-stack [data-slot="scroll-fold-flap-wrap"]');
      const wrapCount = await wraps.count();
      h.check("ScrollFoldStack has flaps to fold", wrapCount > 0, `found ${wrapCount}`);
      if (wrapCount) {
        await wraps.first().scrollIntoViewIfNeeded();
        for (let i = 0; i < 12; i++) {
          await page.mouse.wheel(0, 400);
          await page.waitForTimeout(120);
        }
        const folded = await h.waitFor(async () => {
          const states = await wraps.evaluateAll((els) => els.map((e) => e.dataset.folded));
          return states.filter((s) => s === "true").length >= 1 ? states : null;
        }, { timeout: 6000 });
        h.check("scrolling the stack folds at least one flap (data-folded=true)", Boolean(folded), folded ? folded.join(",") : "none folded");
      }

      // ViewportUnfold: the receipt content is reachable and its sheet lays flat.
      const receipt = page.locator("#viewport-unfold", { hasText: "Paper & Co." }).first();
      await receipt.scrollIntoViewIfNeeded();
      h.check("UnfoldDemo receipt shows the order details", await h.waitFor(async () =>
        (await page.locator("#viewport-unfold").innerText()).includes("Order 2041") &&
        (await page.locator("#viewport-unfold").innerText()).includes("$74.00"), { timeout: 4000 }));
      const sheet = page.locator('#viewport-unfold [data-slot="viewport-unfold-sheet"]').first();
      const flat = await h.waitFor(async () => (await sheet.count()) > 0 ? (await sheet.evaluate((el) => {
        const t = getComputedStyle(el).transform;
        return t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)";
      })) : null, { timeout: 8000 });
      h.check("ViewportUnfold sheet ends flat in view", flat === true);
      await h.shot(page, "unfold-in-view");
      noErrors(h, "component demos", errors);
    },
  },

  {
    slug: "origami-text",
    title: "Origami text: the word on the stage, your own word, /origami-engine",
    async run(h) {
      const { page, errors } = await h.open("/#origami-text", { width: 1280 });
      const stage = page.locator("#stage");
      await stage.scrollIntoViewIfNeeded();
      const canvas = "#stage canvas";
      const paper = page.locator(canvas).first();
      await paper.waitFor();
      await page.waitForTimeout(3000); // the word is built, then folds itself
      const intro = await settleCanvas(page, canvas, { timeout: 20000 });
      h.check("the word folds itself and settles", intro.settled, `moved=${intro.moved} settled=${intro.settled}`);
      await h.shot(page, "word-folded");

      for (const move of ["unfolds", "folds"]) {
        const before = await canvasHash(page, canvas);
        await paper.click();
        const seen = await settleCanvas(page, canvas);
        h.check(`a press ${move} the word and it reaches an end state`, seen.last !== before && seen.settled, `changed=${seen.last !== before} settled=${seen.settled}`);
      }

      const input = stage.getByRole("textbox", { name: "Your word" });
      for (const word of ["Hello", "折り紙"]) {
        await input.fill(word);
        await stage.getByRole("button", { name: "Fold it" }).click();
        h.check(`typing ${word} folds that word`, Boolean(await h.waitFor(async () => (await paper.getAttribute("aria-label"))?.startsWith(`${word},`), { timeout: 8000 })));
        await settleCanvas(page, canvas, { timeout: 20000 });
      }
      await h.shot(page, "word-typed");
      noErrors(h, "origami text (front page)", errors);

      // The engine page: its own input, strip and crease styles, progress, copy.
      const eng = await h.open("/origami-engine", { width: 1280 });
      const ep = eng.page;
      const engInput = ep.getByLabel("Text", { exact: true });
      await engInput.fill("Origami");
      h.check("engine input accepts text", (await engInput.inputValue()) === "Origami");
      const creaseBtn = ep.getByRole("button", { name: "Crease map", exact: true });
      await creaseBtn.click();
      h.check("Crease map style is selected (aria-pressed=true)", (await creaseBtn.getAttribute("aria-pressed")) === "true");
      await ep.getByRole("button", { name: "Play", exact: true }).click();
      const progress = ep.getByLabel("Progress", { exact: true });
      const done = await h.waitFor(async () => (await progress.inputValue()) === "1" || Number(await progress.inputValue()) >= 0.999, { timeout: 8000 });
      h.check("Play carries the engine progress to 100%", Boolean(done), `progress ${await progress.inputValue()}`);
      await h.shot(ep, "engine-played");
      h.check("engine offers Copy config JSON", (await ep.getByRole("button", { name: "Copy config JSON" }).count()) === 1);
      noErrors(h, "origami engine page", eng.errors);
    },
  },

  {
    slug: "origami-svg",
    title: "Origami SVG: samples, markup input, fallback message, OrigamiSvg toggle",
    async run(h) {
      const { page, errors } = await h.open("/playground", { width: 1280 });
      await page.locator(".c-grab").nth(1).click();
      const settings = page.getByRole("complementary", { name: "Settings" });
      const live = settings.locator('[aria-live="polite"]').filter({ hasText: /panels/ }).first();

      const ring = settings.getByRole("list", { name: "Shapes" }).getByRole("button", { name: "Ring", exact: true });
      await ring.click();
      h.check("Ring sample is selected (aria-pressed=true)", await h.waitFor(async () => (await ring.getAttribute("aria-pressed")) === "true", { timeout: 3000 }));
      const detail = settings.getByRole("region", { name: "Detail", exact: true });
      const detailBtn = detail.getByRole("button", { name: "Detail", exact: true }).first();
      if ((await detailBtn.getAttribute("aria-expanded")) !== "true") await detailBtn.click();
      const report = detail.locator('[data-slot="decomposition"]');
      const described = await h.waitFor(async () => {
        const t = (await live.textContent()) ?? "";
        const d = (await report.textContent()) ?? "";
        return /panels/.test(t) && /Islands/.test(d) && /Holes/.test(d) ? `${t} / ${d}` : null;
      }, { timeout: 8000 });
      h.check("description reports panels, islands and holes", Boolean(described), described);
      await h.shot(page, "ring");

      await settings.getByRole("textbox", { name: "SVG markup or an emoji" }).fill("this is not svg");
      const fallback = await h.waitFor(async () => /using a square sheet/.test((await live.textContent()) ?? ""), { timeout: 8000 });
      h.check("invalid markup falls back to a square sheet with the message", Boolean(fallback), await live.textContent());
      await h.shot(page, "invalid-fallback");
      noErrors(h, "origami svg (playground)", errors);

      // The OrigamiSvg component itself, with its own Fold / Unfold button.
      const fixture = await h.open("/fixtures/motion", { width: 1280 });
      const fp = fixture.page;
      const own = "#origami-svg canvas";
      await fp.locator("#origami-svg").scrollIntoViewIfNeeded();
      h.check("the SVG canvas is labelled with the shape", /Ring/.test((await fp.locator(own).getAttribute("aria-label")) ?? ""));
      await settleCanvas(fp, own, { timeout: 15000 });
      const before = await canvasHash(fp, own);
      const watching = settleCanvas(fp, own);
      await fp.locator('[data-slot="origami-svg-toggle"]').click();
      const moved = await watching;
      h.check("toggle animates the SVG and it settles", moved.moved && moved.settled, `moved=${moved.moved} settled=${moved.settled}`);
      h.check("toggle changes the canvas picture", moved.last !== before);
      await h.shot(fp, "ring-toggled");
      noErrors(h, "origami svg component", fixture.errors);
    },
  },

  {
    slug: "canvas",
    title: "Canvas playground: add, move, fold, set and copy folds",
    async run(h) {
      const { page, errors } = await h.open("/playground", { width: 1280 });
      const folds = page.locator(".c-fold");
      await folds.first().waitFor();
      h.check("a first visit shows three folds", (await folds.count()) === 3, `${await folds.count()}`);
      for (const name of ["Text", "Shape", "Sequence"]) {
        await page.getByRole("button", { name: "Add", exact: true }).click();
        await page.getByRole("menuitem", { name, exact: true }).click();
      }
      h.check("the toolbar adds text, a shape and a sequence", (await folds.count()) === 6, `${await folds.count()}`);
      const sheet = await page.locator(".c-stage").boundingBox();
      const panel = await page.getByRole("complementary", { name: "Settings" }).boundingBox();
      const boxes = await folds.evaluateAll((els) => els.slice(3).map((el) => el.getBoundingClientRect().toJSON()));
      h.check("added folds land in view", boxes.every((b) => b.left >= sheet.x - 1 && b.right <= panel.x + 1 && b.top >= sheet.y - 1 && b.bottom <= sheet.y + sheet.height + 1), JSON.stringify(boxes.map((b) => [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)])));
      await settleCanvas(page, ".c-fold canvas", { timeout: 20000 });
      await h.shot(page, "added");

      const chain = await folds.nth(5).boundingBox();
      await page.mouse.move(chain.x + chain.width / 2, chain.y + chain.height / 2);
      await page.mouse.down();
      await page.mouse.move(chain.x + chain.width / 2 + 40, chain.y + chain.height / 2 + 20, { steps: 5 });
      await page.mouse.up();
      const moved = await folds.nth(5).boundingBox();
      h.check("dragging moves a fold", Math.abs(moved.x - chain.x - 40) < 2 && Math.abs(moved.y - chain.y - 20) < 2);

      const settings = page.getByRole("complementary", { name: "Settings" });
      h.check("the selected fold has its settings", (await settings.getByRole("heading", { name: "Sequence" }).count()) === 1);
      await openSection(settings, "Take it with you");
      await settings.getByRole("button", { name: "Copy React" }).click();
      const code = () => settings.locator(".c-code").textContent();
      h.check("its React code is shown", /<OrigamiChain/.test((await code()) ?? ""));

      // The chain is still the selected fold.
      const own = settings.locator(".p-group button", { hasText: "Unfold" });
      const offered = async (word) => Boolean(await h.waitFor(async () => (await own.innerText()).trim() === word, { timeout: 8000 }));
      h.check("the folded chain offers to unfold", await offered("Unfold"));
      await page.getByRole("button", { name: "Unfold all" }).click();
      h.check("unfolding all turns the word to Fold", await offered("Fold"));
      await page.waitForTimeout(2500);
      await h.shot(page, "flat");
      await page.getByRole("button", { name: "Fold all", exact: true }).click();
      h.check("folding all turns it back", await offered("Unfold"));
      await own.click();
      h.check("its own button unfolds it", await offered("Fold"));
      await page.waitForTimeout(2500);
      await own.click();
      h.check("and folds it again", await offered("Unfold"));
      await page.waitForTimeout(3000);
      await h.shot(page, "folded");

      await page.locator(".c-grab").nth(5).press("Delete");
      h.check("Delete removes the selected fold", (await folds.count()) === 5);
      await openSection(settings, "Scene");
      await settings.getByRole("button", { name: "Copy React" }).click();
      const all = (await code()) ?? "";
      h.check("the whole scene's code carries every kind",
        ["<OrigamiText", "<OrigamiSvg", "<OrigamiChain"].every((tag) => all.includes(tag)), all.slice(0, 200));
      await page.waitForTimeout(600);
      await page.reload({ waitUntil: "networkidle" });
      await folds.first().waitFor();
      h.check("the sheet is kept after a reload", (await folds.count()) === 5, `${await folds.count()}`);
      noErrors(h, "canvas", errors);

      await drifting(h, false);
      await drifting(h, true);
      await undoing(h);

      const phone = await h.open("/playground", { width: 390 });
      await phone.page.locator(".c-fold").first().waitFor();
      h.check("390px: the settings start closed", (await phone.page.getByRole("complementary", { name: "Settings" }).count()) === 0);
      await phone.page.getByRole("button", { name: "Settings" }).click();
      h.check("390px: Settings opens a sheet", (await phone.page.getByRole("complementary", { name: "Settings" }).count()) === 1);
      h.check("390px: no sideways scroll", await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const row = await phone.page.locator(".c-tools button:visible").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      h.check("390px: the toolbar shows its four buttons on one row, each a 44px target",
        row.length === 4 && row.every((b) => b.left >= 0 && b.right <= 390 && b.width >= 44 && b.height >= 44 && Math.abs(b.top - row[0].top) < 1),
        JSON.stringify(row.map((b) => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)])));
      await h.shot(phone.page, "phone");
      noErrors(h, "canvas phone", phone.errors);

      await phoneSettings(h);
      await plainWords(h);
    },
  },

  {
    slug: "playground",
    title: "Playground: presets, progress, shapes, view, steps, fonts, save and redirect",
    async run(h) {
      const { page, errors } = await h.open("/playground/editor", { width: 1280 });
      h.check("/playground/editor redirects to /playground", new URL(page.url()).pathname === "/playground", page.url());
      h.check("no editor tabs remain on /playground", (await page.getByRole("tab").count()) === 0);

      const settings = page.getByRole("complementary", { name: "Settings" });
      await settings.waitFor();
      h.check("the palette control is present on the playground", (await settings.locator('button[aria-label^="Colours:"]').count()) >= 1);

      const openGroup = async (name) => {
        const region = settings.getByRole("region", { name, exact: true });
        const trigger = region.getByRole("button", { name, exact: true }).first();
        if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
        return region;
      };

      const canvas = ".c-fold[data-selected] canvas";
      await page.locator(".c-grab").first().click();
      await page.locator(canvas).waitFor();
      h.check("selected piece canvas renders", (await page.locator(canvas).count()) === 1);
      await replays(h, page);
      // Reduced motion swaps the folded paper in with a short cross-fade: the picture still changes.
      const calm = await h.open("/playground", { width: 1280, reduced: true });
      await calm.page.locator(".c-grab").first().click();
      await calm.page.locator(canvas).waitFor();
      await replays(h, calm.page, "reduced motion: ");
      noErrors(h, "playground reduced motion", calm.errors);

      await settings.getByRole("button", { name: "Play", exact: true }).click();
      const seekBar = settings.getByRole("slider", { name: "Progress", exact: true });
      const out0 = () => settings.locator("output").first().textContent();
      const done = await h.waitFor(async () => (await out0())?.trim() === "100%", { timeout: 8000 });
      h.check("Play carries progress to 100%", Boolean(done), `progress ${await seekBar.inputValue()}`);
      const out = (await out0())?.trim();
      h.check("the progress output reads 100%", out === "100%", out);
      await h.shot(page, "played");
      const settled = await settleCanvas(page, canvas);
      h.check("preview canvas holds still at the end state", settled.settled, `settled=${settled.settled}`);

      const take = await openGroup("Take it with you");
      await take.getByRole("button", { name: "Copy JSON", exact: true }).click();
      h.check("Config JSON output is present", ((await take.locator(".c-code").textContent()) ?? "").includes('"scene"'));
      await take.getByRole("button", { name: "Copy React", exact: true }).click();
      const react = take.locator(".c-code");
      const snippet = async () => {
        await openGroup("Take it with you"); // another piece's sections start closed
        if (!(await react.count())) await take.getByRole("button", { name: "Copy React", exact: true }).click();
        return (await react.textContent()) ?? "";
      };
      h.check("React output contains an <OrigamiText or <OrigamiSvg snippet",
        /<Origami(Text|Svg)/.test(await snippet()));
      await h.shot(page, "outputs");

      await page.locator(".c-grab").nth(1).click();
      await page.locator(canvas).waitFor();
      h.check("Shapes list is present on a shape piece", (await settings.locator('[aria-label="Shapes"]').count()) >= 1);
      const views = await openGroup("View");
      h.check("the React output has no view while looking from straight above", !/view=|orbit/.test(await snippet()));
      const working = settings.getByText("Working out the folds…");
      await working.waitFor({ state: "hidden", timeout: 20000 });
      await settleCanvas(page, canvas);
      const above = await canvasHash(page, canvas);
      await views.getByRole("slider", { name: /^Tilt/ }).fill("50");
      h.check("Tilt changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== above, { timeout: 3000 })));
      h.check("the React output carries the view", /view=\{\{"tilt":50,"turn":0\}\}/.test(await snippet()), await snippet());

      const inAir = await canvasHash(page, canvas);
      await views.getByText("On a table", { exact: true }).click();
      h.check("On a table changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== inAir, { timeout: 5000 })));
      h.check("the React output carries the surface", / surface="table"/.test(await snippet()));
      await h.shot(page, "on-a-table");

      // Thirty dots take seconds to work out. The page has to keep running meanwhile.
      await page.evaluate(() => {
        window.blocked = [];
        new PerformanceObserver((list) => list.getEntries().forEach((e) => window.blocked.push(e.duration))).observe({ type: "longtask" });
      });
      const field = settings.getByRole("textbox", { name: "SVG markup or an emoji" });
      const drawing = await field.inputValue();
      const dots = Array.from({ length: 30 }, (_, i) => `<circle cx="${10 + (i % 6) * 16}" cy="${12 + Math.floor(i / 6) * 18}" r="${4 + (i % 4)}"/>`);
      await field.fill(`<svg viewBox="0 0 100 100">${dots.join("")}</svg>`);
      h.check("a complex drawing says it is being worked out", await working.waitFor({ timeout: 3000 }).then(() => true, () => false));
      h.check("saving waits for it", await take.getByRole("button", { name: "Save picture", exact: true }).isDisabled());
      h.check("a complex drawing is folded", await working.waitFor({ state: "hidden", timeout: 40000 }).then(() => true, () => false));

      // What is done to the paper meanwhile goes on when the new fold arrives.
      const at = async () => Number(await seekBar.inputValue());
      const more = (n) => `<svg viewBox="0 0 100 100">${dots.slice(0, n).join("")}</svg>`;
      const arrived = () => working.waitFor({ state: "hidden", timeout: 40000 });
      await seekBar.fill("0.2");
      await field.fill(more(11));
      await working.waitFor({ timeout: 3000 });
      const waiting = await at();
      await settings.getByRole("button", { name: "Play", exact: true }).click();
      await arrived();
      h.check("Play pressed while it is worked out reaches the end", waiting < 0.5 && Boolean(await h.waitFor(async () => (await at()) > 0.99, { timeout: 5000 })), `from ${waiting} to ${await at()}`);

      await seekBar.fill("0.2");
      await field.fill(more(12));
      await working.waitFor({ timeout: 3000 });
      await seekBar.fill("0.5");
      const held = await at();
      h.check("the progress slider responds while it is worked out", Math.abs(held - 0.5) < 0.02 && (await working.isVisible()), `${held}`);
      await arrived();
      await page.waitForTimeout(200);
      const kept = await at();
      h.check("the scrubbed position holds with the new fold", Math.abs(kept - held) < 0.05, `${held}, ${kept}`);
      await seekBar.fill("1");

      // A square beside a dot is folded another way than most drawings.
      await field.fill('<svg viewBox="0 0 100 100"><rect x="5" y="30" width="30" height="30"/><circle cx="70" cy="60" r="20"/></svg>');
      await page.waitForTimeout(300);
      await arrived();
      const longest = Math.round(await page.evaluate(() => Math.max(0, ...window.blocked)));
      h.check("the page is never held up for half a second", longest < 500, `${longest} ms`);
      await h.shot(page, "complex");
      await field.fill(drawing);
      await page.waitForTimeout(300);
      await working.waitFor({ state: "hidden", timeout: 20000 });
      await views.getByText("On a table", { exact: true }).click();
      h.check("the React output drops the surface again", !/surface=/.test(await snippet()));

      await views.getByText("Drag to look around", { exact: true }).click();
      const looking = page.locator('.c-fold[data-selected] canvas[role="application"]');
      await looking.waitFor();
      h.check("the React output carries orbit", / orbit/.test(await snippet()));
      const turn = views.getByRole("slider", { name: /^Turn/ });
      await looking.scrollIntoViewIfNeeded();
      const box = await looking.boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 60, y, { steps: 6 });
      await page.waitForTimeout(120);
      await page.mouse.up();
      h.check("dragging the paper right turns it", Number(await turn.inputValue()) < 0, `turn ${await turn.inputValue()}`);
      await h.shot(page, "looked-around");
      await looking.press("Home");
      h.check("Home goes back to straight above", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) === above, { timeout: 3000 })));
      await views.getByText("Drag to look around", { exact: true }).click();

      const steps = await openGroup("Steps");
      h.check("the React output has no steps while none are set", !/steps=/.test(await snippet()));
      await steps.getByRole("button", { name: "+ Strip", exact: true }).click();
      h.check("choosing Strip moves the preview there", Math.abs(Number(await seekBar.inputValue()) - 0.4) < 0.02, await seekBar.inputValue());
      const plain = await canvasHash(page, canvas);
      await steps.getByRole("button", { name: /^Step back: / }).last().click();
      await steps.getByRole("slider", { name: /^Step tilt/ }).fill("55");
      h.check("styling the strip changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== plain, { timeout: 3000 })));
      h.check("the React output carries the step", /steps=\{\[\{"at":"strip","scene":\{"back":"#[0-9a-f]{6}"\},"view":\{"tilt":55\}\}\]\}/i.test(await snippet()), (await snippet()).slice(-300));
      await steps.scrollIntoViewIfNeeded();
      await h.shot(page, "styled-strip");
      await seekBar.fill("1");
      h.check("the figure keeps its own style", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) === above, { timeout: 3000 })));
      await steps.getByRole("button", { name: "Remove step 1", exact: true }).click();
      h.check("clearing the moment drops the steps", !/steps=/.test(await snippet()));

      await page.locator(".c-grab").first().click();
      await page.locator(canvas).waitFor();
      const fonts = settings.getByRole("group", { name: "Font", exact: true });
      await fonts.waitFor();
      const drawn = async () => (await settleCanvas(page, canvas), canvasHash(page, canvas));
      await seekBar.fill(await seekBar.getAttribute("max"));
      const strips = await drawn();
      h.check("the React output has no font for paper strips", !/"font"/.test(await snippet()));
      await fonts.getByRole("button", { name: "Serif", exact: true }).click();
      h.check("a font changes the letters", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== strips, { timeout: 5000 })));
      h.check("the React output carries the font", /"font": \{\s*"family": "Georgia/.test(await snippet()));
      await h.shot(page, "font");
      const plainText = await drawn();
      await settings.getByRole("button", { name: "Add 🦊", exact: true }).click();
      h.check("an emoji joins the text", /🦊/.test(await snippet()) && (await drawn()) !== plainText);
      await h.shot(page, "emoji");
      await fonts.getByRole("button", { name: "Paper strips", exact: true }).click();
      h.check("Paper strips drops the font again", !/"font"/.test(await snippet()));
      await settings.getByRole("group", { name: "Made from", exact: true }).getByRole("button", { name: "Strips", exact: true }).click();

      const said = take.getByRole("status").last();
      const saved = async (name) => {
        const [file] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), take.getByRole("button", { name, exact: true }).click()]);
        return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
      };
      await seekBar.fill(await seekBar.getAttribute("max"));
      const shown = await drawn();
      const picture = await saved("Save picture");
      const size = [picture.bytes.readUInt32BE(16), picture.bytes.readUInt32BE(20)];
      h.check("Save picture downloads a large PNG", picture.name === "fold.png" && Math.max(...size) === 2048, `${picture.name} ${size.join(" x ")}`);
      h.check("the preview is unchanged after saving a picture", (await canvasHash(page, canvas)) === shown);
      h.check("the page says the picture was saved", Boolean(await h.waitFor(async () => (await said.textContent()) === "Picture saved.", { timeout: 3000 })));

      const video = await saved("Save video");
      const film = await filmAgainst(page, canvas, video);
      h.check("Save video downloads the whole fold", /^fold\.(mp4|webm)$/.test(video.name) && film.seconds > 1, `${video.name} ${film.seconds.toFixed(2)} s`);
      h.check("the video starts on the sheet and ends on the letters", film.end < 6 && film.start > 2 * film.end, `difference from the preview: start ${film.start.toFixed(1)}, end ${film.end.toFixed(1)}`);
      h.check("the page says the video was saved", Boolean(await h.waitFor(async () => (await said.textContent()) === "Video saved.", { timeout: 3000 })));

      /** Films the fold, and does something else after `wait` milliseconds. */
      const interrupted = async (wait, act) => {
        const filming = saved("Save video");
        await page.waitForTimeout(wait);
        await act();
        return filmAgainst(page, canvas, await filming);
      };
      // A hidden page gets no frames. Only this page thinks it is hidden, or not even that when `told` is false.
      const hide = (told) =>
        page.evaluate(async (told) => {
          const native = window.requestAnimationFrame;
          const cancel = window.cancelAnimationFrame;
          const held = new Map();
          let away = false;
          const tell = (hidden) => {
            away = hidden;
            if (!told) return;
            Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
            document.dispatchEvent(new Event("visibilitychange"));
          };
          window.requestAnimationFrame = (fn) => {
            const id = native((now) => (away ? held.set(id, fn) : fn(now)));
            return id;
          };
          window.cancelAnimationFrame = (id) => (held.delete(id), cancel.call(window, id));
          await new Promise((done) => setTimeout(done, 50));
          tell(true);
          await new Promise((done) => setTimeout(done, 1500));
          tell(false);
          window.requestAnimationFrame = native;
          held.forEach((fn, id) => native((now) => held.delete(id) && fn(now)));
          await new Promise((done) => setTimeout(done, 100));
          window.cancelAnimationFrame = cancel;
          delete document.hidden;
        }, told);
      for (const [wait, told, when] of [[150, true, "hiding the page before the fold begins"], [750, true, "hiding the page during the fold"], [750, false, "getting no frames during the fold"]]) {
        const waited = await interrupted(wait, () => hide(told));
        // Resting starts the spring again, which takes a little longer. The 1.5 s away must not be filmed.
        h.check(`${when} leaves the whole fold in the video, and not the time away`, waited.seconds > film.seconds - 0.3 && waited.seconds < film.seconds + 1.1 && waited.end < 6, `${waited.seconds.toFixed(2)} s of ${film.seconds.toFixed(2)} s, end ${waited.end.toFixed(1)}`);
      }
      const words = settings.getByRole("textbox", { name: "Text", exact: true });
      const word = await words.inputValue();
      const changed = await interrupted(800, () => words.fill("Paper"));
      h.check("changing the text while recording still films to the end", changed.seconds > film.seconds - 0.3 && changed.end < 6, `${changed.seconds.toFixed(2)} s, end ${changed.end.toFixed(1)}`);
      await words.fill(word);

      await take.getByRole("button", { name: "Save video", exact: true }).click();
      await page.waitForTimeout(700);
      const cut = await saved("Stop and save");
      h.check("Stop and save keeps what was recorded so far", cut.bytes.length > 0 && Boolean(await take.getByRole("button", { name: "Save video", exact: true }).count()), `${cut.name} ${cut.bytes.length} bytes`);
      await take.scrollIntoViewIfNeeded();
      await h.shot(page, "saved");
      noErrors(h, "playground", errors);
    },
  },
  {
    slug: "sdk",
    title: "Origami SDK: the editor, CSS and scroll sections on /, and the element",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });
      const paper = page.locator("#element .s-stage fold-origami");
      const markup = page.getByRole("textbox", { name: "HTML" });
      const problems = page.locator("#element .s-says");
      // A new sample is a new element, put in place after a short pause.
      const sample = async (name) => {
        const old = await paper.elementHandle();
        await page.getByRole("button", { name, exact: true }).click();
        const swapped = await h.waitFor(() => old.evaluate((el) => !el.isConnected), { timeout: 5000 });
        if (!swapped) throw new Error(`the sample "${name}" was not put in place`);
      };
      const progress = () => paper.evaluate((el) => el.progress);
      const folded = () => h.waitFor(async () => (await progress()) > 0.999, { timeout: 15000 });
      // The canvas is in the element's shadow root, out of canvasHash's reach.
      const picture = (at = paper) => at.evaluate((el) => (el.shadowRoot ?? el).querySelector("canvas").toDataURL());
      const changes = (from, at = paper) =>
        h.waitFor(async () => (await picture(at)) !== from, { timeout: 5000 }).then(Boolean);

      // The editor sits below the component stage; it is built, and autoplays, once it is near.
      await page.locator("#element").scrollIntoViewIfNeeded();
      await paper.waitFor();
      await paper.scrollIntoViewIfNeeded();
      h.check("the paper folds itself", Boolean(await folded()), `progress ${await progress()}`);
      h.check("the first sample has no problems", /No problems/.test(await problems.textContent()));
      await h.shot(page, "folded");

      await paper.evaluate((el) => {
        el.addEventListener("foldstep", (event) => (window.heard = event.detail.step));
      });
      const way = page.locator(".s-paper .s-btn");
      const reads = async (word) => Boolean(await h.waitFor(async () => (await way.innerText()).trim() === word, { timeout: 15000 }));
      h.check("the button reads Unfold on folded paper", await reads("Unfold"));
      const wide = (await way.boundingBox()).width;
      await way.click();
      h.check("the button unfolds it", Boolean(await h.waitFor(async () => (await progress()) < 0.001, { timeout: 15000 })));
      h.check("then it reads Fold, at the same width, and keeps the focus",
        (await reads("Fold")) && Math.abs((await way.boundingBox()).width - wide) < 0.5 && (await way.evaluate((el) => el === document.activeElement)));
      h.check("screen readers hear the same word", (await page.locator(".s-paper").getByRole("button", { name: "Fold", exact: true }).count()) === 1);
      await way.click();
      await h.waitFor(async () => (await progress()) > 0.2, { timeout: 5000 });
      await way.click();
      h.check("a press part-way turns it back and the word follows",
        (await reads("Fold")) && Boolean(await h.waitFor(async () => (await progress()) < 0.001, { timeout: 15000 })));
      await paper.evaluate((el) => el.seek(1));
      h.check("the word follows scrubbing", await reads("Unfold"));
      await paper.evaluate((el) => el.seek(0));
      h.check("the page hears which step it goes to", (await page.evaluate(() => window.heard)) === 0);
      const control = paper.getByRole("button", { name: "Star" });
      await control.focus();
      await page.keyboard.press("Enter");
      h.check("Enter folds it again", Boolean(await folded()));
      h.check("and the word follows a press on the paper", await reads("Unfold"));

      await sample("Colours per step");
      await folded();
      await h.waitFor(() => paper.evaluate((el) => !el.animating), { timeout: 5000 });
      const before = await picture();
      await markup.fill((await markup.inputValue()).replace("#2d3047", "#c8553d"));
      h.check("editing a step restyles the paper", await changes(before));
      h.check("editing keeps it folded", (await progress()) > 0.999);

      await sample("Drawing");
      await folded();
      // Until the paper is at rest a new style shows with its next frame, not at once.
      await h.waitFor(() => paper.evaluate((el) => !el.animating), { timeout: 5000 });
      const plain = await picture();
      await page.addStyleTag({ content: "fold-origami { --fold-face: #00897b }" });
      await paper.evaluate((el) => el.refresh());
      h.check("CSS restyles the paper", await changes(plain));
      const styled = (css) =>
        paper.evaluate((el, css) => {
          el.style.cssText = css;
          el.refresh();
          return el.shadowRoot.querySelector("canvas").toDataURL();
        }, css);
      const face = (value, rest = "") => styled(`--fold-face: ${value} !important; ${rest}`);
      const [dark, orange] = [await face("#654321"), await face("#aa5500")];
      h.check("light-dark() follows the colour scheme", (await face("light-dark(#123456, #654321)", "color-scheme: dark")) === dark);
      h.check("currentColor is the text colour", (await face("currentColor", "color: #aa5500")) === orange && orange !== dark);
      await styled("");

      const halfway = await paper.evaluate(async (el) => {
        const wait = (ms) => new Promise((done) => setTimeout(done, ms));
        const parent = el.parentNode;
        el.reverse();
        while (el.progress > 0.6) await wait(4);
        el.remove();
        await wait(100);
        parent.append(el);
        await wait(100);
        return el.progress;
      });
      h.check("taken away while folding, it comes back as a whole shape", Number.isInteger(halfway), `progress ${halfway}`);

      await sample("Typo warnings");
      const told = await h.waitFor(async () => /Did you mean surface\?/.test(await problems.textContent()), { timeout: 5000 });
      h.check("mistakes are named with the right spelling", Boolean(told), await problems.textContent());
      await h.shot(page, "mistakes");

      await markup.fill('<fold-origami label="Star" onclick="window.ran=1"><svg viewBox="0 0 10 10" onload="window.ran=1"><script>window.ran=1</script><image href="https://example.invalid/a.png" onerror="window.ran=1"/><path d="M1 1H9V9H1Z"/></svg></fold-origami>');
      const clean = await h.waitFor(() => paper.evaluate((el) => !el.hasAttribute("onclick") && el.querySelector("path") && !el.querySelector("script, image")), { timeout: 5000 });
      await paper.click();
      h.check("typed scripts never reach the page", Boolean(clean) && !(await page.evaluate(() => window.ran)));
      await markup.fill("<p>nothing</p>");
      h.check("markup without the element says so", Boolean(await h.waitFor(async () => /There is no <fold-origami>/.test(await problems.textContent()), { timeout: 5000 })));

      const dressed = page.getByRole("region", { name: "Style it from CSS" }).locator('[data-fold-primitive="saved-origami"]');
      await page.getByRole("region", { name: "Style it from CSS" }).locator(".s-screen").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await h.waitFor(async () => (await dressed.count()) === 3, { timeout: 10000 });
      await dressed.last().scrollIntoViewIfNeeded();
      h.check("the CSS examples fold when they come into view", Boolean(await h.waitFor(() => dressed.evaluateAll((all) => all.length === 3 && all.every((el) => Number(el.parentElement.dataset.progress) > 0.999)), { timeout: 20000 })));
      const looks = await Promise.all([0, 1, 2].map((i) => picture(dressed.nth(i))));
      h.check("the CSS examples look different", new Set(looks).size === 3);
      await h.shot(page, "css");

      const turned = page.locator('[data-scroll-track] [data-fold-primitive="saved-origami"]');
      await page.locator("[data-scroll-track]").scrollIntoViewIfNeeded();
      await turned.waitFor();
      /** Scrolls to a share of the tall section's way past, and reads the paper there. */
      const passed = (share) =>
        turned.evaluate(async (el, share) => {
          const track = el.closest("[data-scroll-track]").getBoundingClientRect();
          scrollTo({ top: scrollY + track.top + share * (track.height - innerHeight), behavior: "instant" });
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return { progress: Number(el.parentElement.dataset.progress), top: Math.round(el.getBoundingClientRect().top) };
        }, share);
      const [open, half, done, back] = [await passed(0), await passed(0.5), await passed(1), await passed(0.25)];
      h.check(
        "scrolling folds the paper and unfolds it again",
        open.progress < 0.01 && Math.abs(half.progress - 0.5) < 0.01 && done.progress > 0.99 && Math.abs(back.progress - 0.25) < 0.01,
        [open, half, done, back].map((at) => at.progress.toFixed(3)).join(" "),
      );
      h.check("the paper stays still while it folds", open.top === half.top && half.top === done.top, `${open.top} ${half.top} ${done.top}`);
      await turned.click();
      await page.waitForTimeout(400);
      h.check("tapping leaves the scrolled paper alone", Math.abs((await turned.evaluate((el) => Number(el.parentElement.dataset.progress))) - 0.25) < 0.01);
      await passed(0.5);
      await h.shot(page, "scrolled");

      /** Puts a paper 2000 pixels down a scrolling box, and reads it before and after its way up. */
      const scrolledIn = (where) =>
        page.evaluate(async (where) => {
          const paper = Object.assign(document.createElement("fold-origami"), { innerHTML: '<svg viewBox="0 0 10 10"><path d="M1 1H9V9H1Z"/></svg>' });
          paper.setAttribute("scroll", "");
          paper.style.cssText = "display:block;width:200px;height:200px";
          const box = document.createElement("div");
          box.style.cssText = "height:600px;overflow:auto";
          box.innerHTML = '<div style="height:2000px"></div><slot></slot><div style="height:2000px"></div>';
          const host = document.createElement("div");
          let looks;
          if (where === "body") {
            // Only the body may be scrolled: a window left part way down hides the paper from the engine.
            scrollTo({ top: 0, behavior: "instant" });
            looks = Object.assign(document.createElement("style"), { textContent: "html,body{height:100%!important;overflow-x:hidden!important}" });
            document.head.append(looks);
            box.style.cssText = "";
            host.append(box);
            box.querySelector("slot").replaceWith(paper);
          } else {
            host.attachShadow({ mode: "open" }).append(box);
            if (where === "slotted") host.append(paper);
            else box.querySelector("slot").replaceWith(paper);
          }
          document.body.append(host);
          const scroller = where === "body" ? document.body : box;
          const read = [];
          const wait = () => new Promise((done) => setTimeout(done, 150));
          await wait();
          const middle = () => paper.getBoundingClientRect().top + 100 - (where === "body" ? 0 : box.getBoundingClientRect().top);
          for (const away of [scroller.clientHeight, 0]) {
            scroller.scrollTo({ top: scroller.scrollTop + middle() - scroller.clientHeight / 2 - away, behavior: "instant" });
            await wait();
            read.push(paper.progress);
          }
          host.remove();
          looks?.remove();
          return read;
        }, where);
      for (const where of ["inside", "slotted", "body"]) {
        const [before, after] = await scrolledIn(where);
        const names = { inside: "a scrolling box in a shadow root", slotted: "a scrolling box the paper is slotted into", body: "a body that scrolls by itself" };
        h.check(`${names[where]} folds the paper`, before < 0.01 && after > 0.99, `${before} ${after}`);
      }

      const guide = await page.request.get(new URL("/llms.txt", page.url()).href);
      const schema = await page.request.get(new URL("/origami.schema.json", page.url()).href);
      h.check("the guide is served as text", guide.ok() && /text\/plain/.test(guide.headers()["content-type"]) && /fold-origami/.test(await guide.text()));
      h.check("the schema is served as JSON", schema.ok() && Boolean((await schema.json()).properties));
      noErrors(h, "sdk", errors);

      const phone = await h.open("/", { width: 390 });
      h.check("no sideways scrolling on a phone", await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      noErrors(h, "sdk on a phone", phone.errors);
    },
  },
  {
    slug: "components",
    title: "Every component on /: index, stage, hash and llms.txt",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1440, height: 900 });
      // One tablist per group. Closed groups hide their tabs, so read the ids from the DOM rather than by role.
      const ids = await page.locator('.d-item[role="tab"]').evaluateAll((all) => all.map((tab) => tab.id.slice(2)));
      h.check("the index lists 73 components, none twice", ids.length === 73 && new Set(ids).size === 73, `${ids.length}`);
      const onStage = (id) => h.waitFor(() => page.locator(`#stage[aria-labelledby="t-${id}"] .d-face > *`).count(), { timeout: 8000 });
      await page.locator(`#t-${ids[0]}`).focus();
      let shown = 0;
      for (let i = 0; i < ids.length; i++) {
        if (await onStage(ids[i])) shown++;
        if (i < ids.length - 1) await page.keyboard.press("ArrowDown");
      }
      h.check("arrow keys show every component", shown === ids.length, `${shown} of ${ids.length}`);
      let clicked = 0;
      for (const id of ids) {
        const tab = page.locator(`#t-${id}`);
        const group = page.locator(".d-group", { has: tab });
        if ((await group.getAttribute("data-open")) !== "true") await group.locator(".d-group-toggle").click();
        await tab.click();
        if ((await tab.getAttribute("aria-selected")) === "true" && (await onStage(id))) clicked++;
      }
      h.check("a click shows every component", clicked === ids.length, `${clicked} of ${ids.length}`);
      // Next syncs the last click into its router a moment later, and would undo a hash followed before then.
      await page.waitForTimeout(500);
      await page.goto(new URL("/#calendar", page.url()).href, { waitUntil: "networkidle" });
      h.check("a link with a hash opens that component", Boolean(await h.waitFor(() => page.locator('#stage[aria-labelledby="t-fold-calendar"]').count(), { timeout: 5000 })));
      h.check("no sideways scrolling", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await h.shot(page, "calendar");

      const guide = await page.request.get(new URL("/llms.txt", page.url()).href);
      const text = await guide.text();
      h.check("/llms.txt includes the components alongside the origami SDK", guide.ok() && /fold-origami/.test(text) && /fold-foundation/.test(text));
      noErrors(h, "components", errors);

      const phone = await h.open("/", { width: 390, height: 844 });
      h.check("no sideways scrolling on a phone", await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await h.shot(phone.page, "mobile");
      noErrors(h, "components on a phone", phone.errors);
    },
  },
];
