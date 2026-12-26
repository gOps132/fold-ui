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
  const base = name === "@/lib/utils"
    ? "lib/utils"
    : name.startsWith("@/lib/fold-ui/")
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
    const packages = new Set([...(item.dependencies ?? []), "react"]);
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

test("every registry item importing cn declares lib/utils.ts and its packages", () => {
  const importsCn = (file) =>
    /^(?:import|export)\b[^;\n]*\bcn\b[^;\n]*\bfrom\s+"@\/lib\/utils";/m.test(readFileSync(file, "utf8"));
  const missing = [];
  for (const item of items) {
    const tsFiles = item.files.filter(({ path }) => /\.tsx?$/.test(path));
    if (!tsFiles.some(({ path }) => importsCn(path))) continue;
    const hasUtilsFile = item.files.some(
      ({ path, type }) => path === "lib/utils.ts" && type === "registry:lib",
    );
    const deps = new Set(item.dependencies ?? []);
    if (!hasUtilsFile || !deps.has("clsx") || !deps.has("tailwind-merge")) {
      missing.push(item.name);
    }
  }
  assert.deepEqual(missing, []);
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

// What an installer gets must cover what the installed files name. A rule is needed when
// every class in one of its selectors is named by a file the item (or a registry
// dependency) installs; a --fold-* property is needed when a file or a needed rule
// reads it with no fallback.
const installs = (name, seen = new Set()) => {
  const item = items.find((i) => i.name === name);
  if (!item || seen.has(item)) return seen;
  seen.add(item);
  for (const dep of item.registryDependencies ?? []) installs(dep.replace(/^.*\/|\.json$/g, ""), seen);
  return seen;
};
const reads = (text) => [...text.matchAll(/var\(\s*(--fold-[a-z0-9-]+)\s*\)/g)].map((m) => m[1]);

for (const item of items) {
  test(`${item.name} installs the styles its files use`, async () => {
    const { parse } = await import("../scripts/registry-css.mjs");
    const sheet = parse(readFileSync(`${LIB}fold-foundation.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
    const all = [...installs(item.name)];
    const code = all.flatMap((i) => i.files.filter(({ path }) => /\.tsx?$/.test(path)).map(({ path }) => readFileSync(path, "utf8"))).join("\n");
    const named = new Set(code.match(/(?<![\w./-])fold-[a-z0-9-]+/g));
    const needed = (selector) => selector.split(/,(?![^(]*\))/).some((part) => {
      const classes = [...part.matchAll(/\.(fold-[a-z0-9-]+)/g)].map((m) => m[1]);
      return classes.length > 0 && classes.every((c) => named.has(c));
    });
    const missing = [];
    const read = new Set(reads(code));
    for (const [at, block] of Object.entries(sheet).filter(([key]) => key.startsWith("@"))) {
      for (const [selector, rule] of Object.entries(block)) {
        if (!needed(selector)) continue;
        reads(JSON.stringify(rule)).forEach((p) => read.add(p));
        if (!all.some((i) => i.css?.[at]?.[selector])) missing.push(`${at} ${selector}`);
      }
    }
    const declared = new Set(all.flatMap((i) => [
      ...Object.values(i.cssVars ?? {}).flatMap((vars) => Object.keys(vars).map((k) => `--${k}`)),
      ...(JSON.stringify(i.css ?? {}).match(/"--fold-[a-z0-9-]+(?=":)/g) ?? []).map((k) => k.slice(1)),
    ]));
    // A component may also set one itself, inline.
    for (const [, p] of code.matchAll(/["'](--fold-[a-z0-9-]+)["']/g)) declared.add(p);
    missing.push(...[...read].filter((p) => !declared.has(p)));
    assert.deepEqual(missing, []);
  });
}
