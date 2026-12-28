import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { SiteHeader } = await import("@/components/site-header");

afterEach(cleanup);
const h = React.createElement;

const navLinks = (box) => [...box.querySelectorAll('nav[aria-label="Main"] a')];

const linkLabel = (a) => a.getAttribute("aria-label") ?? a.textContent;

test("home header keeps the docking wordmark, exact link order and GitHub mark", async () => {
  const box = await render(h(SiteHeader, { page: "home" }));
  const brand = box.querySelector(".d-brand");
  assert.equal(brand.getAttribute("href"), "#top");
  assert.ok(brand.querySelector("i[data-dock]"));
  assert.equal(brand.textContent, "fold-ui");

  const links = navLinks(box);
  assert.deepEqual(
    links.map(linkLabel),
    ["Components", "Playground", "Install", "fold-ui on GitHub"],
  );
  assert.deepEqual(
    links.map((a) => a.getAttribute("href")),
    ["#components", "/playground", "#install", "https://github.com/gOps132/fold-ui"],
  );
  // Every link stays on a phone too.
  assert.ok(!links.some((a) => a.hasAttribute("data-wide")));
  assert.equal(links[1].getAttribute("aria-current"), null);

  const gh = links[3];
  assert.equal(gh.textContent.trim(), "");
  const svg = gh.querySelector("svg");
  assert.ok(svg, "GitHub link renders an inline SVG mark");
  assert.equal(svg.getAttribute("fill"), "currentColor");
  assert.equal(svg.getAttribute("aria-hidden"), "true");
});

test("playground header uses the same links, GitHub mark, marks Playground current and links home anchors", async () => {
  const box = await render(h(SiteHeader, { page: "playground" }));
  const brand = box.querySelector(".d-brand");
  assert.equal(brand.getAttribute("href"), "/");
  assert.equal(brand.querySelector("i[data-dock]"), null);
  assert.equal(brand.textContent, "fold-ui");
  // The folded mark beside the name, which is paint only.
  assert.equal(brand.querySelector('.d-crease-mark[aria-hidden="true"]') !== null, true, "the header shows the mark");

  const links = navLinks(box);
  assert.deepEqual(
    links.map(linkLabel),
    ["Components", "Playground", "Install", "fold-ui on GitHub"],
  );
  assert.deepEqual(
    links.map((a) => a.getAttribute("href")),
    ["/#components", "/playground", "/#install", "https://github.com/gOps132/fold-ui"],
  );
  assert.equal(links[1].getAttribute("aria-current"), "page");

  const gh = links[3];
  assert.equal(gh.textContent.trim(), "");
  const svg = gh.querySelector("svg");
  assert.ok(svg);
  assert.equal(svg.getAttribute("fill"), "currentColor");
});
