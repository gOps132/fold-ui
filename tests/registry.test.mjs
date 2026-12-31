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

test("every item in registry.json and public/r stays in sync with fold-foundation.css", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const want = synced(JSON.parse(readFileSync("registry.json", "utf8")));
  for (const item of items) {
    const expected = want.items.find((i) => i.name === item.name);
    assert.deepEqual(item.css, expected.css, `${item.name} css: run node scripts/registry-css.mjs && pnpm registry:build`);
    assert.deepEqual(item.cssVars, expected.cssVars, `${item.name} cssVars: run node scripts/registry-css.mjs && pnpm registry:build`);
    const built = JSON.parse(readFileSync(`public/r/${item.name}.json`, "utf8"));
    assert.deepEqual(built.css, item.css, `public/r/${item.name}.json css: run pnpm registry:build`);
    assert.deepEqual(built.cssVars, item.cssVars, `public/r/${item.name}.json cssVars: run pnpm registry:build`);
  }
});

// What an installer gets must cover what the installed files actually use, including
// nested @media rules, @keyframes animations, and --fold-* custom properties (even when
// a rule also provides a fallback, so dark-mode and theme overrides still apply).
const installs = (name, seen = new Set()) => {
  const item = items.find((i) => i.name === name);
  if (!item || seen.has(item)) return seen;
  seen.add(item);
  for (const dep of item.registryDependencies ?? []) installs(dep.replace(/^.*\/|\.json$/g, ""), seen);
  return seen;
};

const cssDecls = (node, trail = []) => {
  const out = [];
  if (!node || typeof node !== "object") return out;
  for (const [k, v] of Object.entries(node)) {
    if (v && typeof v === "object") {
      const vals = Object.values(v);
      if (vals.length > 0 && vals.every((x) => typeof x === "string")) {
        out.push({ path: [...trail, k], rule: v });
      } else {
        out.push(...cssDecls(v, [...trail, k]));
      }
    }
  }
  return out;
};

const lookupAtPath = (obj, path) => path.reduce((cur, key) => (cur && typeof cur === "object" ? cur[key] : undefined), obj);

const varRefs = (text) => [...text.matchAll(/var\(\s*(--fold-[a-z0-9-]+)\b/g)].map((m) => m[1]);
const animationNames = (rule) => {
  const names = [];
  for (const [prop, value] of Object.entries(rule)) {
    if (prop === "animation-name" || prop === "animation") {
      for (const token of String(value).split(/[\s,]+/)) {
        if (/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(token) && token !== "none") names.push(token);
      }
    }
  }
  return names;
};

const sharedUsageFor = async (item) => {
  const { usageFor } = await import("../scripts/registry-css.mjs");
  const { classes, props } = usageFor(item);
  const inlineDeclared = new Set();
  for (const { path } of item.files) {
    if (!/\.tsx?$/.test(path) || path === "lib/utils.ts") continue;
    const code = readFileSync(path, "utf8");
    for (const [, p] of code.matchAll(/["'](--fold-[a-z0-9-]+)["']\s*:/g)) inlineDeclared.add(p);
  }
  return { classes, props, inlineDeclared };
};

for (const item of items) {
  test(`${item.name} installs the styles, keyframes and tokens its files use`, async () => {
    const { parse } = await import("../scripts/registry-css.mjs");
    const sheet = parse(readFileSync(`${LIB}fold-foundation.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
    const all = [...installs(item.name)];
    const named = new Set();
    const read = new Set();
    const inlineDeclared = new Set();

    for (const part of all) {
      const usage = await sharedUsageFor(part);
      usage.classes.forEach((c) => named.add(c));
      usage.props.forEach((p) => read.add(p));
      usage.inlineDeclared.forEach((p) => inlineDeclared.add(p));
    }

    const needed = (selector) => selector.split(/,(?![^(]*\))/).some((part) => {
      const classes = [...part.matchAll(/\.(fold-[a-z0-9-]+)/g)].map((m) => m[1]);
      return classes.length > 0 && classes.every((c) => named.has(c));
    });

    const missing = [];
    const keyframes = new Map();
    for (const [k, v] of Object.entries(sheet)) {
      if (k.startsWith("@keyframes ")) keyframes.set(k.slice("@keyframes ".length).trim(), v);
    }
    const neededKeyframes = new Set();

    for (const [at, block] of Object.entries(sheet).filter(([key]) => (key.startsWith("@layer") || (key.startsWith("@media") && !key.includes("color-scheme"))))) {
      for (const { path, rule } of cssDecls(block, [at])) {
        const selector = path[path.length - 1];
        if (!needed(selector)) continue;
        const ruleJson = JSON.stringify(rule);
        varRefs(ruleJson).forEach((p) => read.add(p));
        for (const name of animationNames(rule)) {
          if (keyframes.has(name)) neededKeyframes.add(name);
        }
        if (!all.some((i) => lookupAtPath(i.css, path))) missing.push(path.join(" > "));
      }
    }

    for (const kf of neededKeyframes) {
      const key = `@keyframes ${kf}`;
      varRefs(JSON.stringify(keyframes.get(kf))).forEach((p) => read.add(p));
      if (!all.some((i) => i.css?.[key])) missing.push(key);
    }

    const sheetRoot = sheet[":root"] ?? {};
    const sheetDark = Object.entries(sheet).find(([k]) => k.includes(".dark"))?.[1] ?? {};
    // Transitive --fold-* properties referenced by needed :root / .dark declarations
    let grew = true;
    while (grew) {
      grew = false;
      for (const prop of [...read]) {
        for (const src of [sheetRoot[prop], sheetDark[prop]]) {
          if (!src) continue;
          for (const ref of varRefs(src)) {
            if (!read.has(ref)) {
              read.add(ref);
              grew = true;
            }
          }
        }
      }
    }

    const declared = new Set(all.flatMap((i) => [
      ...Object.values(i.cssVars ?? {}).flatMap((vars) => Object.keys(vars).map((k) => `--${k}`)),
      ...(JSON.stringify(i.css ?? {}).match(/"--fold-[a-z0-9-]+(?=":)/g) ?? []).map((k) => k.slice(1)),
    ]));
    for (const p of inlineDeclared) declared.add(p);

    // Every --fold-* property defined in fold-foundation.css and read by this item must be declared.
    for (const p of read) {
      if ((p in sheetRoot || p in sheetDark) && !declared.has(p)) missing.push(p);
    }
    assert.deepEqual(missing, []);
  });
}

test("no item carries a rule, keyframe or token that its registryDependencies already provide", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  // Check real registry items
  for (const item of items) {
    const depItems = (item.registryDependencies ?? [])
      .flatMap((dep) => [...installs(dep.replace(/^.*\/|\.json$/g, ""))])
      .filter((d) => d.name !== item.name);
    if (!depItems.length) continue;
    for (const { path } of cssDecls(item.css)) {
      if (path[0] === ":root" || path[0].includes(".dark")) {
        for (const prop of Object.keys(lookupAtPath(item.css, path) ?? {})) {
          assert.equal(
            depItems.some((d) => d.css?.[path[0]] && prop in d.css[path[0]]),
            false,
            `${item.name} repeats ${path[0]} ${prop} from dependency`,
          );
        }
      } else {
        assert.equal(
          depItems.some((d) => lookupAtPath(d.css, path) !== undefined),
          false,
          `${item.name} repeats ${path.join(" > ")} from dependency`,
        );
      }
    }
  }

  // Unit check of dependency deduplication, nested @media, and @keyframes extraction
  const syntheticCss = `
    :root {
      --fold-surface: #fff;
      --fold-ink: #111;
      --fold-unused: #999;
      --fold-face: #a62c37;
    }
    .dark {
      --fold-surface: #111;
      --fold-ink: #fff;
      --fold-face: #d85a47;
    }
    @keyframes fold-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes fold-unused-kf {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @layer components {
      .fold-sep { color: var(--fold-ink); background: var(--fold-surface); }
      .fold-sep-line { animation: fold-spin 1s linear; }
      @media (max-width: 479px) {
        .fold-sep-label { display: none; }
      }
    }
  `;
  const baseItem = {
    name: "base-sep",
    cssVars: { light: { "fold-face": "#a62c37" }, dark: { "fold-face": "#d85a47" } },
    css: {},
    files: [{ path: "registry/fold-ui/fold-separator/fold-separator.tsx", type: "registry:component" }],
  };
  const childItem = {
    name: "child-sep",
    registryDependencies: ["@fold-ui/base-sep"],
    cssVars: { light: { "fold-face": "#a62c37" }, dark: { "fold-face": "#d85a47" } },
    css: {},
    files: [{ path: "registry/fold-ui/fold-separator/fold-separator.tsx", type: "registry:component" }],
  };
  const out = synced({ items: [baseItem, childItem] }, syntheticCss);
  const [baseOut, childOut] = out.items;
  assert.ok(baseOut.css["@keyframes fold-spin"], "keeps referenced @keyframes");
  assert.equal(baseOut.css["@keyframes fold-unused-kf"], undefined, "drops unreferenced @keyframes");
  assert.ok(baseOut.css["@layer components"]["@media (max-width: 479px)"][".fold-sep-label"], "keeps nested @media");
  assert.equal(baseOut.css[":root"]["--fold-unused"], undefined, "drops unused custom property");
  assert.equal(baseOut.cssVars, undefined, "drops unused cssVars");
  assert.equal(childOut.css, undefined, "child drops every rule and token provided by base-sep");
  assert.equal(childOut.cssVars, undefined, "child drops cssVars provided by base-sep");
  assert.deepEqual(
    synced(structuredClone(out), syntheticCss),
    out,
    "synced() is idempotent on base-sep / child-sep",
  );
});

test("synced() is idempotent on the full registry", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const once = synced(JSON.parse(readFileSync("registry.json", "utf8")));
  const twice = synced(structuredClone(once));
  assert.deepEqual(twice, once);
});

test("items exclude unused shared-primitive rules, unused tokens and unreachable files", () => {
  const byName = (name) => items.find((i) => i.name === name);
  const hasSel = (name, sel) => Boolean(byName(name).css?.["@layer components"]?.[sel]);

  // fold-sheet uses Sheet, not Flap / Leaves / PleatBox / Crease(turn) / Face
  for (const unused of [".fold-flap", ".fold-leaf", ".fold-pleats", ".fold-turn-stage", ".fold-face"]) {
    assert.equal(hasSel("fold-sheet", unused), false, `fold-sheet should not ship ${unused}`);
  }
  assert.equal(byName("fold-sheet").css[":root"]["--fold-nav"], undefined);
  assert.equal(byName("fold-sheet").css[":root"]["--fold-seam"], undefined);

  // fold-button uses Flap, not Sheet / Leaves / PleatBox / Face
  for (const unused of [".fold-sheet", ".fold-leaf", ".fold-pleats", ".fold-turn-stage", ".fold-face"]) {
    assert.equal(hasSel("fold-button", unused), false, `fold-button should not ship ${unused}`);
  }
  assert.equal(byName("fold-button").css[":root"]["--fold-washi"], undefined);

  // fold-dialog uses Sheet, not Flap / Leaves / PleatBox / Face
  for (const unused of [".fold-flap", ".fold-leaf", ".fold-pleats", ".fold-turn-stage", ".fold-face"]) {
    assert.equal(hasSel("fold-dialog", unused), false, `fold-dialog should not ship ${unused}`);
  }

  // fold-data-table only type-imports SheetTone; must not ship .fold-sheet, and must keep nested pagination @media
  assert.equal(hasSel("fold-data-table", ".fold-sheet"), false, "fold-data-table should not ship .fold-sheet");
  assert.ok(
    byName("fold-data-table").css["@layer components"]["@media (max-width: 479px)"]?.[".fold-pagination-nav .fold-pagination-label > span"],
    "fold-data-table should keep nested @media (max-width: 479px)",
  );
  assert.ok(
    byName("fold-pagination").css["@layer components"]["@media (max-width: 479px)"]?.[".fold-pagination-nav .fold-pagination-label > span"],
    "fold-pagination should keep nested @media (max-width: 479px)",
  );

  // fold-foundation does not ship fold-drawer, so must not ship .fold-drawer-panel
  assert.equal(hasSel("fold-foundation", ".fold-drawer-panel"), false, "fold-foundation should not ship .fold-drawer-panel");

  // fold-separator does not use hex paper colours or paper grain
  assert.equal(byName("fold-separator").cssVars, undefined, "fold-separator should not ship unused cssVars");
  assert.equal(byName("fold-separator").css[":root"]["--fold-washi"], undefined);

  // No non-origami item ships unreachable files (like fold-tooltip shipping fold-foundation.css)
  for (const item of items) {
    if (["fold-foundation", "fold-ui", "fold-primitives", "origami-sdk", "origami-svg", "origami-chain"].includes(item.name)) continue;
    const entries = [item.files[0].path];
    // The save command finds its library by path when it runs, so it imports nothing to walk from.
    if (item.name === "save-folds") entries.push("scripts/draw-text.mjs", "scripts/font-file.mjs", "registry/fold-ui/lib/fold-ui/origami/save.ts");
    const reached = new Set();
    const visit = (file) => {
      if (reached.has(file)) return;
      reached.add(file);
      for (const name of imports(file)) {
        const next = local(file, name);
        if (next) visit(next);
      }
    };
    entries.forEach(visit);
    const extra = item.files.map(({ path }) => path).filter((p) => !reached.has(p));
    assert.deepEqual(extra, [], `${item.name} has unreachable files`);
  }
});

test("save-folds installs the scripts that read fonts and draw words, beside the command", () => {
  const { files } = items.find((item) => item.name === "save-folds");
  const installed = files.filter((file) => file.type === "registry:file").map((file) => file.target);
  assert.deepEqual(installed, ["~/scripts/save-folds.mjs", "~/scripts/draw-text.mjs", "~/scripts/font-file.mjs"]);
});

test("shared export CSS matches literal expectations across shared library modules", () => {
  const byName = (name) => items.find((i) => i.name === name);
  const comp = (name) => byName(name).css?.["@layer components"] ?? {};
  const root = (name) => byName(name).css?.[":root"] ?? {};

  // Sheet -> .fold-sheet, --fold-pad, --fold-crease (via DEFAULT_MATERIAL), --fold-grain; no unused --fold-speed
  assert.ok(comp("fold-sheet")[".fold-sheet"]);
  assert.ok(root("fold-sheet")["--fold-crease"]);
  assert.ok(root("fold-sheet")["--fold-pad"]);
  assert.ok(root("fold-sheet")["--fold-grain"]);
  assert.equal(root("fold-sheet")["--fold-speed"], undefined);

  // Flap -> .fold-flap; Leaves -> .fold-leaf / .fold-leaf-face / .fold-leaf-back
  assert.ok(comp("fold-button")[".fold-flap"]);
  assert.ok(comp("fold-select")[".fold-leaf"]);
  assert.ok(comp("fold-select")[".fold-leaf-face"]);
  assert.ok(comp("fold-select")[".fold-leaf-back"]);

  // PleatBox + hinge Crease -> .fold-pleats, .fold-pleat-panel, --fold-crease, --fold-speed (no turn classes)
  assert.ok(comp("fold-accordion")[".fold-pleats"]);
  assert.ok(comp("fold-accordion")[".fold-pleat-panel"]);
  assert.ok(root("fold-accordion")["--fold-crease"]);
  assert.ok(root("fold-accordion")["--fold-speed"]);
  assert.equal(comp("fold-accordion")[".fold-turn-stage"], undefined);
  assert.equal(comp("fold-accordion")[".fold-turn-leaf"], undefined);

  // Turn Crease + Face -> .fold-face, .fold-turn-stage, .fold-turn-leaf, --fold-crease, --fold-speed
  assert.ok(comp("fold-card")[".fold-face"]);
  assert.ok(comp("fold-card")[".fold-turn-stage"]);
  assert.ok(comp("fold-card")[".fold-turn-leaf"]);
  assert.ok(root("fold-card")["--fold-crease"]);
  assert.ok(root("fold-card")["--fold-speed"]);

  // Grain -> --fold-washi, --fold-grain; FoldPages -> --fold-surface, --fold-speed (via readCssSpeed)
  assert.ok(root("fold-switch")["--fold-washi"]);
  assert.ok(root("fold-switch")["--fold-grain"]);
  assert.ok(root("fold-questionnaire")["--fold-surface"]);
  assert.ok(root("fold-questionnaire")["--fold-speed"]);

  // themePaper -> --fold-face and --fold-back without pulling paper.crease
  assert.ok(byName("origami-text").cssVars?.light?.["fold-face"]);
  assert.ok(byName("origami-text").cssVars?.light?.["fold-back"]);
  assert.equal(byName("origami-text").css, undefined);
  assert.equal(byName("origami-text").cssVars?.dark, undefined);
  assert.equal(byName("origami-text").cssVars?.light?.["fold-crease"], undefined);

  // scroll-fold-stack and viewport-unfold -> light-only fold-crease, no css, no dark cssVars
  for (const name of ["scroll-fold-stack", "viewport-unfold"]) {
    assert.equal(byName(name).css, undefined, `${name} should gain no css`);
    assert.equal(byName(name).cssVars?.dark, undefined, `${name} should gain no dark cssVars`);
    assert.equal(byName(name).cssVars?.light?.["fold-face"], undefined, `${name} should drop unused fold-face`);
    assert.equal(byName(name).cssVars?.light?.["fold-back"], undefined, `${name} should drop unused fold-back`);
    assert.equal(byName(name).cssVars?.light?.["fold-crease"], "17 19 20", `${name} should keep light fold-crease`);
  }
});

test("shared export derivation tracks source changes in memory without editing repo files", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const cssSource = readFileSync(`${LIB}fold-foundation.css`, "utf8");
  const withOverrides = (overrides) => (relPath) =>
    relPath in overrides ? overrides[relPath] : readFileSync(relPath, "utf8");
  const single = (name) => ({
    items: [structuredClone(items.find((i) => i.name === name))],
  });

  // 1. Adding a class to Flap updates fold-button output
  const mechanicsPath = `${LIB}fold-mechanics.tsx`;
  const mechanicsOrig = readFileSync(mechanicsPath, "utf8");
  assert.ok(mechanicsOrig.includes('className="fold-flap"'));
  const flapEdited = mechanicsOrig.replace('className="fold-flap"', 'className="fold-flap fold-leaf-face"');
  const buttonBase = synced(single("fold-button"), cssSource).items[0];
  const buttonAfterFlap = synced(single("fold-button"), cssSource, withOverrides({ [mechanicsPath]: flapEdited })).items[0];
  assert.equal(buttonBase.css["@layer components"][".fold-leaf-face"], undefined);
  assert.ok(buttonAfterFlap.css["@layer components"][".fold-leaf-face"]);

  // 2a. Adding a var(--fold-*) read to a shared hook (useSpring) propagates to its consumers
  const useSpringWithVar = mechanicsOrig.replace(
    "const [s] = React.useState(() => spring(target, draw, opts));",
    'const _probe = "var(--fold-seam)"; void _probe; const [s] = React.useState(() => spring(target, draw, opts));',
  );
  const sheetBase = synced(single("fold-sheet"), cssSource).items[0];
  const sheetAfterHook = synced(single("fold-sheet"), cssSource, withOverrides({ [mechanicsPath]: useSpringWithVar })).items[0];
  assert.equal(sheetBase.css[":root"]["--fold-seam"], undefined);
  assert.ok(sheetAfterHook.css[":root"]["--fold-seam"]);

  // 2b. Adding a var(--fold-*) read to a shared helper (readCssSpeed) propagates transitively through FoldPages/Crease
  const motionPath = `${LIB}fold-motion.ts`;
  const motionOrig = readFileSync(motionPath, "utf8");
  const motionWithVar = motionOrig.replace(
    'getPropertyValue("--fold-speed")',
    'getPropertyValue("--fold-speed"); void "var(--fold-nav)"',
  );
  const qBase = synced(single("fold-questionnaire"), cssSource).items[0];
  const qAfterHelper = synced(single("fold-questionnaire"), cssSource, withOverrides({ [motionPath]: motionWithVar })).items[0];
  assert.equal(qBase.css[":root"]["--fold-nav"], undefined);
  assert.ok(qAfterHelper.css[":root"]["--fold-nav"]);

  // 3. Adding a new shared export that uses a class propagates to a consumer that imports it
  const withNewExport = `${mechanicsOrig}\nexport function FoldRibbon() { return <div className="fold-badge" />; }\n`;
  const consumerPath = "registry/fold-ui/test-ribbon/test-ribbon.tsx";
  const consumerCode = `import { FoldRibbon } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";\nexport function TestRibbon() { return <FoldRibbon />; }\n`;
  const ribbonOut = synced(
    {
      items: [
        {
          name: "test-ribbon",
          css: {},
          files: [{ path: consumerPath, type: "registry:component" }],
        },
      ],
    },
    cssSource,
    withOverrides({ [mechanicsPath]: withNewExport, [consumerPath]: consumerCode }),
  ).items[0];
  assert.ok(ribbonOut.css["@layer components"][".fold-badge"]);

  // 4. Crease passed as a value alongside a plain <Crease> still ships turn styles
  const creaseValuePath = "registry/fold-ui/test-crease-value/test-crease-value.tsx";
  const creaseValueCode = [
    'import { Crease } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";',
    "export const Forwarded = Crease;",
    "export function PlainAndValue() { return <Crease open><div /></Crease>; }",
  ].join("\n");
  const creaseValueOut = synced(
    {
      items: [
        {
          name: "test-crease-value",
          css: {},
          files: [{ path: creaseValuePath, type: "registry:component" }],
        },
      ],
    },
    cssSource,
    withOverrides({ [creaseValuePath]: creaseValueCode }),
  ).items[0];
  assert.ok(creaseValueOut.css["@layer components"][".fold-turn-stage"]);
  assert.ok(creaseValueOut.css["@layer components"][".fold-turn-leaf"]);

  // 5. Nested <Crease mode="turn"> inside an attribute of a plain <Crease> still ships turn styles
  const creaseAttrPath = "registry/fold-ui/test-crease-attr/test-crease-attr.tsx";
  const creaseAttrCode = [
    'import { Crease } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";',
    'export function NestedInAttr() { return <Crease open data-inner={<Crease mode="turn" />}><div /></Crease>; }',
  ].join("\n");
  const creaseAttrOut = synced(
    {
      items: [
        {
          name: "test-crease-attr",
          css: {},
          files: [{ path: creaseAttrPath, type: "registry:component" }],
        },
      ],
    },
    cssSource,
    withOverrides({ [creaseAttrPath]: creaseAttrCode }),
  ).items[0];
  assert.ok(creaseAttrOut.css["@layer components"][".fold-turn-stage"]);
  assert.ok(creaseAttrOut.css["@layer components"][".fold-turn-leaf"]);
});

test("unresolved shared exports fail loudly while CSS-free exports succeed", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const cssSource = readFileSync(`${LIB}fold-foundation.css`, "utf8");
  const withOverrides = (overrides) => (relPath) =>
    relPath in overrides ? overrides[relPath] : readFileSync(relPath, "utf8");

  const brokenPath = "registry/fold-ui/test-broken/test-broken.tsx";
  const brokenCode = `import { DoesNotExist } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";\nexport const x = DoesNotExist;\n`;
  assert.throws(
    () =>
      synced(
        {
          items: [
            {
              name: "test-broken",
              css: {},
              files: [{ path: brokenPath, type: "registry:component" }],
            },
          ],
        },
        cssSource,
        withOverrides({ [brokenPath]: brokenCode }),
      ),
    (err) => err instanceof Error && err.message.includes("test-broken") && err.message.includes("DoesNotExist"),
  );

  const cleanPath = "registry/fold-ui/test-clean/test-clean.tsx";
  const cleanCode = [
    'import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";',
    'import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";',
    "export const check = [clamp, still, useSpring, foldVars];",
  ].join("\n");
  const cleanOut = synced(
    {
      items: [
        {
          name: "test-clean",
          css: {},
          files: [{ path: cleanPath, type: "registry:component" }],
        },
      ],
    },
    cssSource,
    withOverrides({ [cleanPath]: cleanCode }),
  ).items[0];
  assert.equal(cleanOut.css, undefined);
  assert.equal(cleanOut.cssVars, undefined);
});

test("every bundle shipping Crease (fold-primitives.tsx) includes corner crease CSS", () => {
  for (const name of ["fold-primitives", "fold-foundation", "fold-ui"]) {
    const item = items.find((i) => i.name === name);
    assert.ok(item, `missing ${name} in registry.json`);
    const comp = item.css?.["@layer components"] ?? {};
    assert.ok(comp[".fold-corner"], `${name} in registry.json must ship .fold-corner`);
    assert.ok(comp[".fold-corner-leaf"], `${name} in registry.json must ship .fold-corner-leaf`);
    assert.ok(comp[".fold-corner-front"], `${name} in registry.json must ship .fold-corner-front`);
    assert.ok(comp[".fold-corner-back"], `${name} in registry.json must ship .fold-corner-back`);

    const pub = JSON.parse(readFileSync(`public/r/${name}.json`, "utf8"));
    const pubComp = pub.css?.["@layer components"] ?? {};
    assert.ok(pubComp[".fold-corner"], `public/r/${name}.json must ship .fold-corner`);
    assert.ok(pubComp[".fold-corner-leaf"], `public/r/${name}.json must ship .fold-corner-leaf`);
  }
});

test("shipsAllSharedExports rule is independent of file order, barrel files, and registry:block/hook types", async () => {
  const { synced } = await import("../scripts/registry-css.mjs");
  const cssSource = readFileSync(`${LIB}fold-foundation.css`, "utf8");
  const withOverrides = (overrides) => (relPath) =>
    relPath in overrides ? overrides[relPath] : readFileSync(relPath, "utf8");

  // 1. Reversing file order in a single-component item (fold-data-table) must NOT leak all shared CSS
  const dataTable = structuredClone(items.find((i) => i.name === "fold-data-table"));
  const dataTableNormal = synced({ items: [structuredClone(dataTable)] }, cssSource).items[0];
  dataTable.files.reverse();
  const dataTableReversed = synced({ items: [dataTable] }, cssSource).items[0];
  assert.deepEqual(
    dataTableReversed.css,
    dataTableNormal.css,
    "reversing fold-data-table file order must not change its CSS",
  );

  // 2. Reversing file order in fold-foundation (so fold-primitives.tsx is last) must still keep corner CSS
  const foundation = structuredClone(items.find((i) => i.name === "fold-foundation"));
  const foundationNormal = synced({ items: [structuredClone(foundation)] }, cssSource).items[0];
  foundation.files.reverse();
  const foundationReversed = synced({ items: [foundation] }, cssSource).items[0];
  assert.deepEqual(
    foundationReversed.css,
    foundationNormal.css,
    "reversing fold-foundation file order must not drop any CSS",
  );

  // 3. A bundle with a barrel index.ts that re-exports its components must still ship all shared exports
  const barrelPath = "registry/fold-ui/test-barrel/index.ts";
  const compAPath = "registry/fold-ui/test-barrel/comp-a.tsx";
  const compBPath = "registry/fold-ui/test-barrel/comp-b.tsx";
  const barrelOut = synced(
    {
      items: [
        {
          name: "test-barrel-bundle",
          type: "registry:ui",
          css: {},
          files: [
            { path: barrelPath, type: "registry:ui" },
            { path: compAPath, type: "registry:ui" },
            { path: compBPath, type: "registry:ui" },
            { path: `${LIB}fold-primitives.tsx`, type: "registry:lib" },
          ],
        },
      ],
    },
    cssSource,
    withOverrides({
      [barrelPath]: 'export * from "./comp-a";\nexport * from "./comp-b";\n',
      [compAPath]: 'import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";\nexport const A = () => <Sheet />;\n',
      [compBPath]: 'import { A } from "./comp-a";\nexport const B = () => <A />;\n',
    }),
  ).items[0];
  assert.ok(
    barrelOut.css?.["@layer components"]?.[".fold-corner"],
    "bundle with a barrel index.ts must still ship all shared exports (including .fold-corner)",
  );

  // 4. A bundle whose files are registry:block and registry:hook must still ship all shared exports
  const blockPath = "registry/fold-ui/test-bh/hero-block.tsx";
  const hookPath = "registry/fold-ui/test-bh/use-demo.ts";
  const blockHookOut = synced(
    {
      items: [
        {
          name: "test-block-hook-bundle",
          type: "registry:block",
          css: {},
          files: [
            { path: blockPath, type: "registry:block" },
            { path: hookPath, type: "registry:hook" },
            { path: `${LIB}fold-primitives.tsx`, type: "registry:lib" },
          ],
        },
      ],
    },
    cssSource,
    withOverrides({
      [blockPath]: 'import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";\nexport const Hero = () => <Sheet />;\n',
      [hookPath]: "export function useDemo() { return true; }\n",
    }),
  ).items[0];
  assert.ok(
    blockHookOut.css?.["@layer components"]?.[".fold-corner"],
    "bundle with registry:block and registry:hook files must ship all shared exports",
  );
});
