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
      c.fillStyle = getComputedStyle(shown.closest("section")).backgroundColor;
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

// True when every ViewportUnfold sheet on screen is flat (none or identity) and
// at least one is on screen. Returns the count, or null while still unfolding.
async function onScreenSheetsFlat(page) {
  return page.evaluate(() => {
    const sheets = [...document.querySelectorAll('[data-slot="viewport-unfold-sheet"]')];
    const onScreen = sheets.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.height > 0;
    });
    const flat = (el) => {
      const t = getComputedStyle(el).transform;
      return t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)";
    };
    return onScreen.length > 0 && onScreen.every(flat) ? onScreen.length : null;
  });
}

const noErrors = (h, name, errors) =>
  h.check(`${name}: no console or page errors`, errors.length === 0, errors.join(" / "));

export const FEATURES = [
  {
    slug: "landing-page",
    title: "Landing page: hero, nav, sections, sheet unfold",
    async run(h) {
      // Desktop: content, nav, sections, and the sheet laying out as it scrolls in.
      const { page, errors } = await h.open("/", { width: 1280 });
      await page.locator("#hero-title").waitFor();
      const title = await page.locator("#hero-title").textContent();
      h.check("hero title renders", title.includes("Components for React and shadcn/ui that"), title);

      const navLabels = await page.locator('nav[aria-label="Sections"] a').allInnerTexts();
      h.check("section nav has Components, Origami text, Origami SVG, Install",
        ["Components", "Origami text", "Origami SVG", "Install"].every((l) => navLabels.some((n) => n.trim() === l)),
        navLabels.join(", "));

      for (const id of ["top", "components", "origami-text", "origami-svg", "install"]) {
        h.check(`section #${id} is on the page`, (await page.locator(`#${id}`).count()) === 1);
      }
      for (const slug of ["fold-drawer", "scroll-fold-stack", "viewport-unfold"]) {
        h.check(`component article #${slug} renders`, (await page.locator(`#${slug}`).count()) === 1);
      }

      await h.shot(page, "hero");

      await page.locator('nav[aria-label="Sections"] a', { hasText: "Components" }).first().click();
      const current = await h.waitFor(() =>
        page.locator('nav[aria-label="Sections"] a[aria-current="true"]').allInnerTexts().then((t) => t.join("|")), { timeout: 4000 });
      h.check("nav marks the current section with aria-current", /Components/.test(current ?? ""), current);

      await h.shot(page, "components-in-view");

      // Sections wrapped in ViewportUnfold lay flat as they come on screen.
      await page.locator('nav[aria-label="Sections"] a', { hasText: "Origami text" }).first().click();
      const flat = await h.waitFor(() => onScreenSheetsFlat(page), { timeout: 8000 });
      h.check("sheets on screen after the Origami text jump end flat", Boolean(flat), `on-screen flat count ${flat}`);
      await h.shot(page, "origami-text-in-view");
      noErrors(h, "landing page desktop", errors);

      // Mobile: no horizontal overflow and the Menu drawer opens and closes.
      const mobile = await h.open("/", { width: 375, height: 812 });
      const m = mobile.page;
      await m.locator("#hero-title").waitFor();
      const overflow = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      h.check("375px: no horizontal overflow", overflow <= 0, `overflow ${overflow}px`);
      const menu = m.getByRole("button", { name: "Menu", exact: true });
      await menu.click();
      // The Menu nav stays in the DOM when closed (FoldDrawer), so count() proves
      // nothing: check that the nav is visible and then hidden again.
      const menuNav = m.locator('nav[aria-label="Menu"]');
      const menuShown = await h.waitFor(() => menuNav.isVisible(), { timeout: 4000 });
      const menuLinks = await menuNav.locator("a").count();
      h.check("Menu opens to a visible nav with 8 links", Boolean(menuShown) && menuLinks === 8, `visible ${menuShown}, links ${menuLinks}`);
      await h.shot(m, "menu-open");
      await m.keyboard.press("Escape");
      h.check("Escape closes the Menu drawer (nav hidden, aria-expanded=false)",
        await h.waitFor(async () => (await menu.getAttribute("aria-expanded")) === "false" && !(await menuNav.isVisible()), { timeout: 4000 }));
      noErrors(h, "landing page mobile", mobile.errors);
    },
  },

  {
    slug: "theme-switch",
    title: "Colour palette switch changes the ground and persists",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });
      const trigger = page.locator('button[aria-label^="Colours:"]').first();
      await trigger.waitFor();
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      const groundBefore = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

      await trigger.click();
      const menu = page.locator('[role="menu"][aria-label="Colour palettes"]');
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
      noErrors(h, "theme switch", errors);
    },
  },

  {
    slug: "component-demos",
    title: "Component demos: FoldDrawer, ScrollFoldStack, ViewportUnfold",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });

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

      // ViewportUnfold: the receipt content is reachable and the Components sheet lays flat.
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
    title: "Origami text: hero word, text input, examples, /origami-engine",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });

      // The hero word folds itself as a demo: its button goes aria-pressed=true.
      const heroWord = page.locator('[aria-label="Fold the word"]').first();
      await heroWord.scrollIntoViewIfNeeded();
      const pressed = await h.waitFor(async () => (await heroWord.getAttribute("aria-pressed")) === "true", { timeout: 15000 });
      h.check("hero word self-demo reaches the folded state (aria-pressed=true)", pressed);
      await h.shot(page, "hero-folded");

      // Text section. Scrolling it in runs an intro fold; wait for it to finish
      // before clicking, or the click reverses the intro mid-flight.
      const section = page.locator("#origami-text");
      await section.scrollIntoViewIfNeeded();
      const canvas = "#origami-text canvas";
      const intro = await settleCanvas(page, canvas, { timeout: 15000 });
      h.check("the section's intro fold settles", intro.settled, `moved=${intro.moved} settled=${intro.settled}`);

      const input = section.getByLabel("Your text");
      await input.fill("Hello");
      h.check("text input accepts typed text", (await input.inputValue()) === "Hello");
      await h.shot(page, "text-typed");

      const toggleBtn = section.getByRole("button", { name: /^(Fold|Unfold)$/ }).first();
      h.check("text section has a Fold/Unfold toggle", (await toggleBtn.count()) === 1);
      const start = (await toggleBtn.textContent())?.trim();
      const target = start === "Fold" ? "Unfold" : "Fold";

      // First click: the canvas moves, reaches an end state, and the label flips.
      const watchA = settleCanvas(page, canvas);
      await toggleBtn.click();
      const a = await watchA;
      h.check(`${start} animates the canvas and it reaches an end state`, a.moved && a.settled, `moved=${a.moved} settled=${a.settled}`);
      const afterA = (await toggleBtn.textContent())?.trim();
      h.check(`after ${start}, the toggle reads ${target}`, afterA === target, `label ${afterA}`);
      await h.shot(page, "text-first-state");

      // Second click: the same thing back the other way.
      const watchB = settleCanvas(page, canvas);
      await toggleBtn.click();
      const b = await watchB;
      h.check(`${target} animates the canvas back to an end state`, b.moved && b.settled, `moved=${b.moved} settled=${b.settled}`);
      const afterB = (await toggleBtn.textContent())?.trim();
      h.check(`after ${target}, the toggle reads ${start}`, afterB === start, `label ${afterB}`);
      await h.shot(page, "text-second-state");

      // An example chip replaces the text.
      const examples = section.locator('[aria-label="Examples"] button');
      const ex = examples.filter({ hasText: "折り紙" }).first();
      if ((await ex.count()) === 1) {
        await ex.click();
        h.check("an example chip sets the input text", (await input.inputValue()) === "折り紙", await input.inputValue());
      } else {
        h.check("Examples list offers 折り紙", false, `count ${await ex.count()}`);
      }
      noErrors(h, "origami text (landing)", errors);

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
    title: "Origami SVG: samples, markup input, fallback message, toggle",
    async run(h) {
      const { page, errors } = await h.open("/", { width: 1280 });
      const section = page.locator("#origami-svg");
      await section.scrollIntoViewIfNeeded();
      const live = section.locator('p[aria-live="polite"]').first();

      const ring = section.getByRole("button", { name: "Ring", exact: true });
      await ring.click();
      h.check("Ring sample is selected (aria-pressed=true)", await h.waitFor(async () => (await ring.getAttribute("aria-pressed")) === "true", { timeout: 3000 }));
      const described = await h.waitFor(async () => {
        const t = (await live.textContent()) ?? "";
        return /shape/.test(t) && /point/.test(t) && /strip/.test(t) ? t : null;
      }, { timeout: 4000 });
      h.check("description reports shapes, points and strips", Boolean(described), described ?? (await live.textContent()));

      const label = await section.locator("canvas[role=img]").first().getAttribute("aria-label");
      h.check("the SVG canvas is labelled with the sample", /Ring/.test(label ?? ""), label);
      await h.shot(page, "ring-folded");

      const toggle = section.locator('[data-slot="origami-svg-toggle"]').first();
      const beforeToggle = await canvasHash(page, "#origami-svg canvas");
      const watching = settleCanvas(page, "#origami-svg canvas");
      await toggle.click();
      const moved = await watching;
      h.check("toggle animates the SVG and it settles", moved.moved && moved.settled, `moved=${moved.moved} settled=${moved.settled}`);
      h.check("toggle changes the canvas picture", moved.last !== beforeToggle);
      await h.shot(page, "ring-toggled");

      const markup = section.getByLabel("SVG markup");
      await markup.fill("this is not svg");
      const fallback = await h.waitFor(async () => {
        const t = (await live.textContent()) ?? "";
        return /so it folds a plain square instead\./.test(t) ? t : null;
      }, { timeout: 4000 });
      h.check("invalid markup falls back to a plain square with the message", Boolean(fallback), fallback ?? (await live.textContent()));
      await h.shot(page, "invalid-fallback");
      noErrors(h, "origami svg", errors);
    },
  },

  {
    slug: "playground",
    title: "Playground: preview, progress, shapes, generated config and React",
    async run(h) {
      const { page, errors } = await h.open("/playground", { width: 1280 });
      const preview = page.locator('section[aria-label="Preview"]');
      await preview.waitFor();
      h.check("preview canvas renders", (await preview.locator("canvas[role=img]").count()) === 1);
      const svgSource = page.getByRole("group", { name: "Fold", exact: true }).getByRole("button", { name: "SVG", exact: true });
      await svgSource.click();
      h.check("Source switches to SVG (aria-pressed=true)", await h.waitFor(async () => (await svgSource.getAttribute("aria-pressed")) === "true", { timeout: 3000 }));
      h.check("Shapes list is present in SVG source mode", (await page.locator('[aria-label="Shapes"]').count()) >= 1);
      await page.getByRole("group", { name: "Fold", exact: true }).getByRole("button", { name: "Text", exact: true }).click();

      await preview.getByRole("button", { name: "Play", exact: true }).click();
      const progress = page.locator('input[type="range"]').first();
      const out0 = () => page.locator("output").first().textContent();
      const done = await h.waitFor(async () => (await out0())?.trim() === "100%", { timeout: 8000 });
      h.check("Play carries progress to 100%", Boolean(done), `progress ${await progress.inputValue()}`);
      const out = (await out0())?.trim();
      h.check("the progress output reads 100%", out === "100%", out);
      await h.shot(page, "played");
      const settled = await settleCanvas(page, 'section[aria-label="Preview"] canvas');
      h.check("preview canvas holds still at the end state", settled.settled, `settled=${settled.settled}`);

      const config = page.locator('[aria-label="Config"]').first();
      const react = page.locator('[aria-label="React"]').first();
      h.check("Config output section is present", (await config.count()) === 1);
      h.check("React output section contains an <OrigamiText or <OrigamiSvg snippet",
        /<Origami(Text|Svg)/.test((await react.textContent()) ?? ""));
      h.check("the palette control is present on the playground", (await page.locator('button[aria-label^="Colours:"]').count()) >= 1);
      await h.shot(page, "outputs");

      await svgSource.click();
      const views = page.getByRole("region", { name: "View", exact: true });
      await views.waitFor();
      const canvas = 'section[aria-label="Preview"] canvas';
      const snippet = async () => (await react.textContent()) ?? "";
      h.check("the React output has no view while looking from straight above", !/view=|orbit/.test(await snippet()));
      const working = preview.getByText("Working out the folds…");
      await working.waitFor({ state: "hidden", timeout: 20000 });
      await settleCanvas(page, canvas);
      const above = await canvasHash(page, canvas);
      await views.getByRole("slider", { name: /^Tilt/ }).fill("50");
      h.check("Tilt changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== above, { timeout: 3000 })));
      h.check("the React output carries the view", /view=\{\{"tilt":50,"turn":0\}\}/.test(await snippet()), await snippet());

      const inAir = await canvasHash(page, canvas);
      await views.getByText("Fold on a table", { exact: true }).click();
      h.check("Fold on a table changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== inAir, { timeout: 5000 })));
      h.check("the React output carries the surface", / surface="table"/.test(await snippet()));
      await h.shot(page, "on-a-table");

      // Thirty dots take seconds to work out. The page has to keep running meanwhile.
      await page.evaluate(() => {
        window.blocked = [];
        new PerformanceObserver((list) => list.getEntries().forEach((e) => window.blocked.push(e.duration))).observe({ type: "longtask" });
      });
      const field = page.locator("#svg");
      const drawing = await field.inputValue();
      const dots = Array.from({ length: 30 }, (_, i) => `<circle cx="${10 + (i % 6) * 16}" cy="${12 + Math.floor(i / 6) * 18}" r="${4 + (i % 4)}"/>`);
      await field.fill(`<svg viewBox="0 0 100 100">${dots.join("")}</svg>`);
      h.check("a complex drawing says it is being worked out", await working.waitFor({ timeout: 3000 }).then(() => true, () => false));
      h.check("saving waits for it", await page.getByRole("button", { name: "Save picture" }).isDisabled());
      h.check("a complex drawing is folded", await working.waitFor({ state: "hidden", timeout: 40000 }).then(() => true, () => false));

      // What is done to the paper meanwhile goes on when the new fold arrives.
      const seekBar = preview.getByRole("slider");
      const at = async () => Number(await seekBar.inputValue());
      const more = (n) => `<svg viewBox="0 0 100 100">${dots.slice(0, n).join("")}</svg>`;
      const arrived = () => working.waitFor({ state: "hidden", timeout: 40000 });
      await seekBar.fill("0.2");
      await field.fill(more(11));
      await working.waitFor({ timeout: 3000 });
      const waiting = await at();
      await preview.getByRole("button", { name: "Play", exact: true }).click();
      await arrived();
      h.check("Play pressed while it is worked out reaches the end", waiting < 0.5 && Boolean(await h.waitFor(async () => (await at()) > 0.99, { timeout: 5000 })), `from ${waiting} to ${await at()}`);

      await seekBar.fill("0.2");
      await page.locator(canvas).scrollIntoViewIfNeeded();
      const paper = await page.locator(canvas).boundingBox();
      const [left, middle] = [paper.x + paper.width * 0.3, paper.y + paper.height / 2];
      await field.fill(more(12));
      await working.waitFor({ timeout: 3000 });
      await page.mouse.move(left, middle);
      await page.mouse.down();
      await page.mouse.move(left + 60, middle, { steps: 4 });
      const held = await at();
      h.check("the paper follows a drag while it is worked out", held > 0.2 && (await working.isVisible()), `${held}`);
      await arrived();
      await page.waitForTimeout(200);
      const kept = await at();
      await page.mouse.move(left + 120, middle, { steps: 4 });
      const further = await at();
      await page.mouse.up();
      h.check("the drag goes on with the new fold", Math.abs(kept - held) < 0.02 && further > kept + 0.05, `${held}, ${kept}, ${further}`);
      h.check("let go, it comes to rest", Boolean(await h.waitFor(async () => [0, 1].includes(await at()), { timeout: 5000 })), `${await at()}`);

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
      await views.getByText("Fold on a table", { exact: true }).click();
      h.check("the React output drops the surface again", !/surface=/.test(await snippet()));

      await views.getByText("Drag to look around", { exact: true }).click();
      const looking = preview.locator('canvas[role="application"]');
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

      const steps = page.getByRole("region", { name: "Steps", exact: true });
      const seek = preview.getByRole("slider");
      h.check("the React output has no steps while none are set", !/steps=/.test(await snippet()));
      await steps.getByRole("button", { name: "Strip", exact: true }).click();
      h.check("choosing Strip moves the preview there", Math.abs(Number(await seek.inputValue()) - 0.4) < 0.01, await seek.inputValue());
      const plain = await canvasHash(page, canvas);
      await steps.getByRole("button", { name: /^Back of the paper: / }).last().click();
      await steps.getByRole("slider", { name: /^Step tilt/ }).fill("55");
      h.check("styling the strip changes the picture", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== plain, { timeout: 3000 })));
      h.check("the React output carries the step", /steps=\{\[\{"at":"strip","scene":\{"back":"#[0-9a-f]{6}"\},"view":\{"tilt":55\}\}\]\}/i.test(await snippet()), (await snippet()).slice(-300));
      await steps.scrollIntoViewIfNeeded();
      await h.shot(page, "styled-strip");
      await steps.getByRole("button", { name: "Figure", exact: true }).click();
      h.check("the figure keeps its own style", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) === above, { timeout: 3000 })));
      await steps.getByRole("button", { name: "Strip", exact: true }).click();
      await steps.getByRole("button", { name: "Clear this moment" }).click();
      h.check("clearing the moment drops the steps", !/steps=/.test(await snippet()));

      const source = page.getByRole("group", { name: "Fold", exact: true });
      await source.getByRole("button", { name: "Text", exact: true }).click();
      const fonts = page.getByRole("group", { name: "Font", exact: true });
      await fonts.waitFor();
      const drawn = async () => (await settleCanvas(page, canvas), canvasHash(page, canvas));
      await seek.fill(await seek.getAttribute("max"));
      const strips = await drawn();
      h.check("the React output has no font for paper strips", !/"font"/.test(await snippet()));
      await fonts.getByRole("button", { name: "Serif", exact: true }).click();
      h.check("a font changes the letters", Boolean(await h.waitFor(async () => (await canvasHash(page, canvas)) !== strips, { timeout: 5000 })));
      h.check("the React output carries the font", /"font": \{\s*"family": "Georgia/.test(await snippet()));
      await h.shot(page, "font");
      const plainText = await drawn();
      await page.getByRole("button", { name: "Add 🦊", exact: true }).click();
      h.check("an emoji joins the text", /🦊/.test(await snippet()) && (await drawn()) !== plainText);
      await h.shot(page, "emoji");
      await fonts.getByRole("button", { name: "Paper strips", exact: true }).click();
      h.check("Paper strips drops the font again", !/"font"/.test(await snippet()));

      const save = page.getByRole("region", { name: "Save", exact: true });
      const said = save.getByRole("status");
      const saved = async (name) => {
        const [file] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), save.getByRole("button", { name, exact: true }).click()]);
        return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
      };
      await seek.fill(await seek.getAttribute("max"));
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
      const words = page.locator("#playground-text, textarea, input[type=text]").first();
      const word = await words.inputValue();
      const changed = await interrupted(800, () => words.fill("Paper"));
      h.check("changing the text while recording still films to the end", changed.seconds > film.seconds - 0.3 && changed.end < 6, `${changed.seconds.toFixed(2)} s, end ${changed.end.toFixed(1)}`);
      await words.fill(word);

      await save.getByRole("button", { name: "Save video", exact: true }).click();
      await page.waitForTimeout(700);
      const cut = await saved("Stop and save");
      h.check("Stop and save keeps what was recorded so far", cut.bytes.length > 0 && Boolean(await save.getByRole("button", { name: "Save video", exact: true }).count()), `${cut.name} ${cut.bytes.length} bytes`);
      await save.scrollIntoViewIfNeeded();
      await h.shot(page, "saved");
      noErrors(h, "playground", errors);
    },
  },
  {
    slug: "sdk",
    title: "Origami SDK page and element",
    async run(h) {
      const { page, errors } = await h.open("/sdk", { width: 1280 });
      const paper = page.locator('[data-slot="sdk-stage"] fold-origami');
      const markup = page.getByRole("textbox", { name: "HTML" });
      const problems = page.locator('[data-slot="sdk-problems"]');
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
      const picture = (at = paper) => at.evaluate((el) => el.shadowRoot.querySelector("canvas").toDataURL());
      const changes = (from, at = paper) =>
        h.waitFor(async () => (await picture(at)) !== from, { timeout: 5000 }).then(Boolean);

      await paper.waitFor();
      h.check("the paper folds itself", Boolean(await folded()), `progress ${await progress()}`);
      h.check("the first sample has no problems", /No problems/.test(await problems.textContent()));
      await h.shot(page, "folded");

      await paper.evaluate((el) => {
        el.addEventListener("foldstep", (event) => (window.heard = event.detail.step));
      });
      await page.getByRole("button", { name: "Fold or unfold" }).click();
      h.check("the button unfolds it", Boolean(await h.waitFor(async () => (await progress()) < 0.001, { timeout: 15000 })));
      h.check("the page hears which step it goes to", (await page.evaluate(() => window.heard)) === 0);
      const control = paper.getByRole("button", { name: "Star" });
      await control.focus();
      await page.keyboard.press("Enter");
      h.check("Enter folds it again", Boolean(await folded()));

      const before = await picture();
      await markup.fill((await markup.inputValue()).replace("#2d3047", "#c8553d"));
      h.check("editing a step restyles the paper", await changes(before));
      h.check("editing keeps it folded", (await progress()) > 0.999);

      await sample("Simplest");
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

      await sample("With mistakes");
      const told = await h.waitFor(async () => /Did you mean surface\?/.test(await problems.textContent()), { timeout: 5000 });
      h.check("mistakes are named with the right spelling", Boolean(told), await problems.textContent());
      await h.shot(page, "mistakes");

      await markup.fill('<fold-origami label="Star" onclick="window.ran=1"><svg viewBox="0 0 10 10" onload="window.ran=1"><script>window.ran=1</script><image href="https://example.invalid/a.png" onerror="window.ran=1"/><path d="M1 1H9V9H1Z"/></svg></fold-origami>');
      const clean = await h.waitFor(() => paper.evaluate((el) => !el.hasAttribute("onclick") && el.querySelector("path") && !el.querySelector("script, image")), { timeout: 5000 });
      await paper.click();
      h.check("typed scripts never reach the page", Boolean(clean) && !(await page.evaluate(() => window.ran)));
      await markup.fill("<p>nothing</p>");
      h.check("markup without the element says so", Boolean(await h.waitFor(async () => /There is no <fold-origami>/.test(await problems.textContent()), { timeout: 5000 })));

      const dressed = page.getByRole("region", { name: "Style it from CSS" }).locator("fold-origami");
      await dressed.last().scrollIntoViewIfNeeded();
      h.check("the CSS examples fold when they come into view", Boolean(await h.waitFor(() => dressed.evaluateAll((all) => all.length === 3 && all.every((el) => el.progress > 0.999)), { timeout: 20000 })));
      const looks = await Promise.all([0, 1, 2].map((i) => picture(dressed.nth(i))));
      h.check("the CSS examples look different", new Set(looks).size === 3);
      await h.shot(page, "css");

      const turned = page.locator('[data-slot="sdk-scroll"] fold-origami');
      /** Scrolls to a share of the tall section's way past, and reads the paper there. */
      const passed = (share) =>
        turned.evaluate(async (el, share) => {
          const track = el.closest("[data-scroll-track]").getBoundingClientRect();
          scrollTo({ top: scrollY + track.top + share * (track.height - innerHeight), behavior: "instant" });
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return { progress: el.progress, top: Math.round(el.getBoundingClientRect().top) };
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
      h.check("tapping leaves the scrolled paper alone", Math.abs((await turned.evaluate((el) => el.progress)) - 0.25) < 0.01);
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

      const phone = await h.open("/sdk", { width: 390 });
      h.check("no sideways scrolling on a phone", await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      noErrors(h, "sdk on a phone", phone.errors);
    },
  },
  {
    slug: "foundation",
    title: "Fold Foundation components reference: opening sheet, 9 scenes, palettes, llms.txt",
    async run(h) {
      const { page, errors } = await h.open("/foundation/components", { width: 1440, height: 900 });
      await page.getByRole("heading", { name: /One sheet\. Nine components\./i, level: 1 }).waitFor();

      const ids = [
        "index",
        "fold-nav",
        "fold-card",
        "fold-dialog",
        "fold-menu",
        "fold-tabs",
        "fold-accordion",
        "fold-field",
        "fold-button",
        "fold-section",
        "primitives",
        "origami-figure",
        "closing",
      ];
      for (const id of ids) {
        h.check(`section #${id} renders`, (await page.locator(`#${id}`).count()) === 1);
      }
      h.check("object index has 9 folded-paper tiles", (await page.locator("[data-index-tile]").count()) === 9);
      h.check("zero origami canvas on initial /foundation load", (await page.locator("#origami-figure canvas").count()) === 0);

      const dupIds = await page.evaluate(() => {
        const seen = new Map();
        for (const el of document.querySelectorAll("[id]")) {
          if (el.id) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
        }
        return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
      });
      h.check("no duplicate DOM ids on /foundation", dupIds.length === 0, dupIds.join(", "));
      h.check("1440px: no horizontal overflow", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await h.shot(page, "hero");

      // Opening packet unfolds into live controls
      await page.getByTestId("opening-packet-trigger").click();
      h.check("Opening packet unfolds into working controls", Boolean(await h.waitFor(async () =>
        Number((await page.getByTestId("opening-sheet").getAttribute("data-fold-progress")) ?? "0") >= 0.998, { timeout: 4000 })));
      await h.shot(page, "folded");

      // FoldCard flip + inert handoff
      const card = page.locator('#fold-card [data-fold-component="card"]').first();
      await card.scrollIntoViewIfNeeded();
      await card.getByRole("button", { name: /Turn over/i }).first().click();
      h.check("FoldCard flips and swaps inert between front and back faces", Boolean(await h.waitFor(async () =>
        card.evaluate((el) => {
          const f = el.querySelector('[data-fold-primitive="face"][data-side="front"]');
          const b = el.querySelector('[data-fold-primitive="face"][data-side="back"]');
          return Boolean(f?.inert && !b?.inert);
        }), { timeout: 4000 })));

      // FoldDialog stacked LIFO Escape + ref-counted scroll lock + focus return
      const open1 = page.getByTestId("open-controlled-dialog");
      await open1.scrollIntoViewIfNeeded();
      await open1.click();
      const d1 = page.getByRole("dialog", { name: /Winter Kozo Proofing Letter/i });
      h.check("Dialog 1 opens and locks root scroll without locking body", Boolean(await h.waitFor(async () =>
        (await d1.isVisible()) && (await page.evaluate(() => document.documentElement.style.overflow === "hidden" && document.body.style.overflow === "")), { timeout: 4000 })));
      await page.getByTestId("open-stacked-dialog").click();
      const d2 = page.getByRole("dialog", { name: /Wax seal check/i });
      h.check("Stacked Dialog 2 opens above Dialog 1", Boolean(await h.waitFor(() => d2.isVisible(), { timeout: 4000 })));
      await page.keyboard.press("Escape");
      h.check("First Escape closes Dialog 2 only and keeps root scroll locked", Boolean(await h.waitFor(async () =>
        !(await d2.isVisible()) && (await d1.isVisible()) && (await page.evaluate(() => document.documentElement.style.overflow === "hidden" && document.body.style.overflow === "")), { timeout: 4000 })));
      await page.keyboard.press("Escape");
      h.check("Second Escape closes Dialog 1, unlocks scroll, and returns focus to trigger", Boolean(await h.waitFor(async () =>
        !(await d1.isVisible()) && (await page.evaluate(() => document.documentElement.style.overflow === "" && document.body.style.overflow === "")) && (await open1.evaluate((el) => document.activeElement === el)), { timeout: 4000 })));

      // FoldMenu sibling switching + Escape focus return
      const menuA = page.locator("#fold-menu").getByRole("button", { name: /^District:/i });
      const menuB = page.locator("#fold-menu").getByRole("button", { name: /^Stock:/i });
      await menuA.scrollIntoViewIfNeeded();
      await menuA.click();
      await menuB.click();
      h.check("Opening Stock menu closes District menu cleanly", Boolean(await h.waitFor(async () =>
        (await menuA.getAttribute("aria-expanded")) === "false" && (await menuB.getAttribute("aria-expanded")) === "true", { timeout: 4000 })));
      await page.keyboard.press("Escape");
      h.check("Escape closes Stock menu and returns focus to trigger", Boolean(await h.waitFor(async () =>
        (await menuB.getAttribute("aria-expanded")) === "false" && (await menuB.evaluate((el) => document.activeElement === el)), { timeout: 4000 })));

      // FoldTabs keyboard + inert inactive panel
      const tabs = page.locator("#fold-tabs").getByRole("tab");
      await tabs.nth(0).scrollIntoViewIfNeeded();
      await tabs.nth(0).focus();
      await page.keyboard.press("ArrowRight");
      h.check("FoldTabs ArrowRight selects second tab and marks first panel inert", Boolean(await h.waitFor(async () =>
        (await tabs.nth(1).getAttribute("aria-selected")) === "true" &&
        (await page.locator('#fold-tabs [data-fold-mode="hinge"]').nth(0).evaluate((el) => el.inert)), { timeout: 4000 })));

      // FoldAccordion dynamic height + inert closed row
      const acc = page.locator("#fold-accordion");
      await acc.scrollIntoViewIfNeeded();
      const accHinge0 = acc.locator('[data-fold-mode="hinge"]').nth(0);
      const accBefore = await accHinge0.evaluate((el) => el.getBoundingClientRect().height);
      await page.getByTestId("accordion-grow-btn").click();
      h.check("FoldAccordion grows when content changes while open", Boolean(await h.waitFor(async () =>
        (await accHinge0.evaluate((el) => el.getBoundingClientRect().height)) > accBefore + 20, { timeout: 4000 })));
      h.check("Closed accordion row is inert", await acc.locator('[data-fold-mode="hinge"]').nth(1).evaluate((el) => el.inert));

      // FoldField validation slip
      await page.getByTestId("field-submit-btn").scrollIntoViewIfNeeded();
      await page.getByTestId("field-submit-btn").click();
      h.check("FoldField unfolds validation error with aria-invalid=true", Boolean(await h.waitFor(async () =>
        (await page.getByTestId("field-email-input").getAttribute("aria-invalid")) === "true", { timeout: 4000 })));

      // PaperControls: Wada palette + Dark paper toggle
      await page.evaluate(() => window.scrollTo(0, 0));
      const bgBefore = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      await page.getByTestId("paper-controls-trigger").click();
      await page.locator('[data-palette-id="211"]').click();
      const bgPalette = await h.waitFor(async () => {
        const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
        return bg !== bgBefore ? bg : null;
      }, { timeout: 3000 });
      h.check("Wada palette switch updates html background", Boolean(bgPalette), `${bgBefore} -> ${bgPalette}`);
      await page.keyboard.press("Escape");
      await h.shot(page, "palette");

      // /llms.txt serves both SDK and Fold Foundation guides
      const guide = await page.request.get(new URL("/llms.txt", page.url()).href);
      const text = await guide.text();
      h.check("/llms.txt includes Fold Foundation alongside Origami SDK", guide.ok() && /fold-origami/.test(text) && /fold-foundation/.test(text));
      noErrors(h, "foundation desktop", errors);

      // Tablet 768px & Phone 390px overflow checks
      const tablet = await h.open("/foundation/components", { width: 768, height: 1024 });
      h.check("768px: no horizontal overflow", await tablet.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      noErrors(h, "foundation tablet", tablet.errors);

      const phone = await h.open("/foundation/components", { width: 390, height: 844 });
      h.check("390px: no horizontal overflow", await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await h.shot(phone.page, "mobile");
      noErrors(h, "foundation phone", phone.errors);
    },
  },
];
