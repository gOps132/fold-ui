import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = new URL("..", import.meta.url);
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const catalogue = readFileSync(new URL("../docs/components.md", import.meta.url), "utf8");
const registry = JSON.parse(readFileSync(new URL("../registry.json", import.meta.url), "utf8"));

function headingSlug(text) {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/ /g, "-");
}

function collectAnchors(md) {
  const anchors = new Set();
  const counts = new Map();
  for (const match of md.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const base = headingSlug(match[1]);
    const n = counts.get(base) ?? 0;
    counts.set(base, n + 1);
    anchors.add(n === 0 ? base : `${base}-${n}`);
  }
  for (const match of md.matchAll(/<a\s+id="([^"]+)"/g)) {
    anchors.add(match[1]);
  }
  return anchors;
}

test("the component catalogue lists every installable item in registry.json", () => {
  const missing = registry.items
    .map((item) => item.name)
    .filter((name) => !catalogue.includes(`\`${name}\``));

  assert.deepEqual(
    missing,
    [],
    `docs/components.md is missing registry.json item(s): ${missing.join(", ")}`,
  );
});

test("README uses plain copy without em dashes", () => {
  assert.equal(readme.includes("\u2014"), false, "README.md must not contain em dashes");
});

for (const file of ["README.md", "docs/components.md", "docs/credits.md"]) test(`${file} local links, images, and heading anchors resolve`, () => {
  const doc = readFileSync(new URL(file, ROOT), "utf8");
  const targets = new Set();
  for (const match of doc.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    targets.add(match[1]);
  }
  for (const match of doc.matchAll(/(?:src|href)="([^"]+)"/g)) {
    targets.add(match[1]);
  }

  const anchorCache = new Map();
  const anchorsFor = (filePath) => {
    if (!anchorCache.has(filePath)) {
      anchorCache.set(filePath, collectAnchors(readFileSync(filePath, "utf8")));
    }
    return anchorCache.get(filePath);
  };

  for (const target of targets) {
    if (/^(https?:|mailto:)/i.test(target)) continue;
    const [rawPath, hash] = target.split("#");
    const resolved = rawPath
      ? path.resolve(ROOT.pathname, path.dirname(file), rawPath)
      : path.resolve(ROOT.pathname, file);

    assert.ok(existsSync(resolved), `Local target does not exist: ${target}`);
    if (hash) {
      const anchors = anchorsFor(resolved);
      assert.ok(
        anchors.has(hash),
        `Heading anchor #${hash} not found in ${rawPath || file} (target: ${target})`,
      );
    }
  }
});
