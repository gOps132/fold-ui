import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const { items } = JSON.parse(readFileSync("registry.json", "utf8"));
const LIB = "registry/fold-ui/lib/fold-ui/";
const imports = (file) =>
  [...readFileSync(file, "utf8").matchAll(/^(?:import|export|\}).*\bfrom\s+"([^"]+)";$/gm)].map((m) => m[1]);

/** The file in this repo that an import names, or nothing for a package. */
function local(from, name) {
  const base = name.startsWith("@/lib/fold-ui/")
    ? join(LIB, name.slice("@/lib/fold-ui/".length))
    : name.startsWith(".")
      ? normalize(join(dirname(from), name))
      : name.startsWith("@/registry/")
        ? name.slice(2)
        : undefined;
  return base && [base, `${base}.ts`, `${base}.tsx`].find((f) => /\.tsx?$/.test(f) && existsSync(f));
}

for (const item of items) {
  test(`${item.name} ships every file and package it imports`, () => {
    const listed = new Set(item.files.map(({ path }) => path));
    const packages = new Set([...(item.dependencies ?? []), "react", "@/lib/utils"]);
    const reached = new Set();
    const visit = (file) => {
      if (reached.has(file)) return;
      reached.add(file);
      for (const name of imports(file)) {
        const next = local(file, name);
        if (next) visit(next);
        else assert.ok(packages.has(name), `${file} imports ${name}`);
      }
    };
    // Every shipped file, not only the components: an unused file with a missing import still breaks a build.
    item.files.filter(({ path }) => /\.tsx?$/.test(path)).forEach(({ path }) => visit(path));
    assert.deepEqual([...reached].filter((f) => !listed.has(f)), []);
  });
}

test("the SDK is installed together with its guide", () => {
  const sdk = items.find(({ name }) => name === "origami-sdk");
  const guide = sdk.files.find(({ path }) => path === "docs/origami-sdk.md");
  assert.deepEqual(guide, { path: "docs/origami-sdk.md", type: "registry:file", target: "~/docs/origami-sdk.md" });
  const built = JSON.parse(readFileSync("public/r/origami-sdk.json", "utf8"));
  assert.equal(
    built.files.find(({ path }) => path === guide.path)?.content,
    readFileSync(guide.path, "utf8"),
    "run pnpm registry:build",
  );
});

for (const item of items.filter((i) => i.css?.["@layer components"]?.[".fold-sheet"])) {
  test(`${item.name} ships a Sheet that leaves shadcn --accent alone and has no blurred shadow`, () => {
    for (const rule of [item.css["@layer components"][".fold-sheet"]]) {
      assert.equal(rule["--accent"], undefined, "--accent is shadcn's token");
      const layers = String(rule["box-shadow"]).split(/,(?![^(]*\))/).map((l) => l.trim().split(/\s+(?![^(]*\))/));
      for (const layer of layers) {
        const lengths = layer.filter((t) => /^-?[\d.]+(px)?$/.test(t));
        assert.ok(lengths.length < 3 || Number.parseFloat(lengths[2]) === 0, `blurred layer: ${layer.join(" ")}`);
      }
    }
  });
}

test("every item installs the component rules that fold-foundation.css has", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const want = synced(JSON.parse(readFileSync("registry.json", "utf8")));
  for (const item of items.filter((i) => i.css)) {
    assert.deepEqual(item.css, want.items.find((i) => i.name === item.name).css, `${item.name}: run node scripts/registry-css.mjs`);
  }
});
