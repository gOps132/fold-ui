import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { afterEach } from "node:test";
import { cleanup, React, render, window } from "./helpers/dom.mjs";

// Pleats reads window globals directly and probes WebGL2 on a canvas.
globalThis.scrollY ??= 0;
globalThis.addEventListener ??= window.addEventListener.bind(window);
globalThis.removeEventListener ??= window.removeEventListener.bind(window);
window.HTMLCanvasElement.prototype.getContext = () => null;

const { Showcase, ShowcaseSection } = await import("@/app/_landing/showcase");

afterEach(cleanup);
const h = React.createElement;

test("home hero presents a main and quieter action to #components and #install plus a press hint", async () => {
  const box = await render(h(Showcase));
  const hero = box.querySelector(".d-hero");
  assert.ok(hero, "hero section should render");

  const pleats = hero.querySelector(".d-pleats");
  const label = hero.querySelector(".d-label");
  assert.ok(pleats && label, "hero should render the pleated paper and its title label");
  assert.equal(
    pleats.nextElementSibling,
    label,
    "title label must remain pleats' nextElementSibling so paper sizing and scroll fade keep working",
  );

  const actions = [...label.querySelectorAll("a.fold-btn")];
  assert.equal(actions.length, 2, "hero should expose two fold-btn action links");

  const [primary, secondary] = actions;
  assert.equal(primary.getAttribute("href"), "#components");
  assert.equal(primary.getAttribute("data-variant"), "primary");
  assert.ok(primary.textContent.trim().length > 0);

  assert.equal(secondary.getAttribute("href"), "#install");
  assert.equal(secondary.getAttribute("data-variant"), "secondary");
  assert.ok(secondary.textContent.trim().length > 0);

  const hint = label.querySelector(".d-hint");
  assert.ok(hint, "hero should include a visible press hint inside the label");
  const hintText = hint.textContent.trim();
  assert.ok(hintText.length > 0 && hintText.length <= 60, `hint should be short: "${hintText}"`);
  assert.match(hintText, /press/i, "hint should use mouse-and-touch wording");
  assert.doesNotMatch(hintText, /\b(click|hover|tap)\b/i, "hint should fit both mouse and touch");
  assert.doesNotMatch(label.textContent, /[\u2014\u2013]|--/, "hero copy must not contain em/en dashes");
});

test("components section renders a visible level-2 heading wired to the section", async () => {
  const box = await render(h(ShowcaseSection, { showCommand: false }));
  const section = box.querySelector("section#components");
  assert.ok(section, "components section should render");

  const heading = section.querySelector("h2");
  assert.ok(heading, "components section should render an h2 heading");
  assert.equal(heading.textContent.trim(), "Components");
  assert.ok(!heading.classList.contains("sr-only"), "components heading should be visible");
  assert.ok(heading.id, "components heading should have an id");
  assert.equal(section.getAttribute("aria-labelledby"), heading.id);
});

test("Showcase marks documentElement with data-landing while mounted and cleans it up on unmount", async () => {
  assert.equal(window.document.documentElement.hasAttribute("data-landing"), false);
  await render(h(Showcase));
  assert.equal(window.document.documentElement.hasAttribute("data-landing"), true);
  await cleanup();
  assert.equal(window.document.documentElement.hasAttribute("data-landing"), false);

  for (const rel of ["../app/paper.css", "../app/_landing/stage.css"]) {
    const css = readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.doesNotMatch(css, /:has\(\.d-landing/, `${rel} should not use document-wide :has(.d-landing)`);
  }
});
