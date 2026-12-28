// The shadcn CLI installs styles from each item's `css` and `cssVars` keys, so both
// are generated from fold-foundation.css as the single source of truth. Run after
// editing the stylesheet or registry files:
//   node scripts/registry-css.mjs && pnpm registry:build
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SHEET = new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url);
const REGISTRY = new URL("../registry.json", import.meta.url);
const DARK_KEY = '.dark, [data-theme="dark"], [data-color-mode="dark"]';
const HEX_VARS = new Set(["--fold-face", "--fold-back", "--fold-on-back"]);

// Shared library files whose exports are pulled selectively by components.
// Scanning the whole file would copy every primitive/mechanic rule into every consumer.
const SHARED_LIB = {
  "registry/fold-ui/lib/fold-ui/fold-primitives.tsx": {
    Sheet: { classes: ["fold-sheet"], props: ["--fold-crease", "--fold-grain", "--fold-speed", "--fold-pad"] },
    useSheet: { classes: [], props: ["--fold-crease"] },
    Crease: { classes: [], props: ["--fold-crease", "--fold-speed"] },
    Face: { classes: ["fold-face", "fold-turn-stage", "fold-turn-leaf"], props: [] },
  },
  "registry/fold-ui/lib/fold-ui/fold-mechanics.tsx": {
    Flap: { classes: ["fold-flap"], props: [] },
    Leaves: { classes: ["fold-leaf", "fold-leaf-face", "fold-leaf-back"], props: [] },
    PleatBox: { classes: ["fold-pleats", "fold-pleat-panel"], props: [] },
  },
  "registry/fold-ui/lib/fold-ui/fold-piece.tsx": {
    Grain: { classes: [], props: ["--fold-washi", "--fold-grain"] },
    FoldPages: { classes: [], props: ["--fold-surface", "--fold-speed"] },
    foldVars: { classes: [], props: [] },
  },
  "registry/fold-ui/lib/fold-ui/fold-motion.ts": {
    readCssSpeed: { classes: [], props: ["--fold-speed"] },
    useFoldMotion: { classes: [], props: ["--fold-speed"] },
  },
  "registry/fold-ui/lib/fold-ui/paper.ts": {
    paper: { classes: [], props: ["--fold-crease"] },
    themePaper: { classes: [], props: ["--fold-face", "--fold-back"] },
  },
};

const SHARED_BY_BASE = new Map(
  Object.keys(SHARED_LIB).map((p) => [p.split("/").pop().replace(/\.tsx?$/, ""), p]),
);

/** Splits at `sep`, but never inside brackets or quotes. */
function split(text, sep) {
  const out = [""];
  let depth = 0, quote = "";
  for (const c of text) {
    if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "{") depth++;
    else if (c === ")" || c === "}") depth--;
    if (c === sep && !depth && !quote) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}

function mergeBlocks(target, source) {
  for (const [k, v] of Object.entries(source)) {
    if (v && typeof v === "object" && target[k] && typeof target[k] === "object") {
      mergeBlocks(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

function normalizeValue(value) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")");
}

export function parse(css) {
  const out = {};
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    let depth = 1, end = open + 1;
    for (; depth; end++) depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    const key = css.slice(i, open).trim().replace(/\s+/g, " ");
    const body = css.slice(open + 1, end - 1);
    if (body.includes("{")) {
      out[key] = mergeBlocks(out[key] ?? {}, parse(body));
    } else {
      const rule = (out[key] ??= {});
      for (const line of split(body, ";")) {
        const at = line.indexOf(":");
        if (at > 0) rule[line.slice(0, at).trim()] = normalizeValue(line.slice(at + 1));
      }
    }
    i = end;
  }
  return out;
}

function parseValueImports(code) {
  const results = [];
  const re = /^\s*import\s+(?!type\b)([\s\S]*?)\s+from\s+["']([^"']+)["']\s*;?/gm;
  for (const m of code.matchAll(re)) {
    const clause = m[1].trim();
    const spec = m[2];
    const names = [];
    const brace = clause.match(/\{([\s\S]*?)\}/);
    if (brace) {
      for (const part of brace[1].split(",")) {
        const p = part.trim();
        if (!p || /^type\s+/.test(p)) continue;
        names.push(p.split(/\s+as\s+/)[0].trim());
      }
    }
    const bare = clause.replace(/\{[\s\S]*?\}/, "").replace(/,/g, "").trim();
    if (bare) names.push(bare);
    results.push({ spec, names });
  }
  return results;
}

const varRefs = (text) => [...text.matchAll(/var\(\s*(--fold-[a-z0-9-]+)\b/g)].map((m) => m[1]);
const propReads = (text) => [...text.matchAll(/getPropertyValue\(\s*["'](--fold-[a-z0-9-]+)["']\s*\)/g)].map((m) => m[1]);

function animationNames(rule) {
  const out = [];
  for (const [prop, val] of Object.entries(rule)) {
    if (prop === "animation-name" || prop === "animation") {
      for (const token of String(val).split(/[\s,]+/)) {
        if (/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(token) && token !== "none") out.push(token);
      }
    }
  }
  return out;
}

function isRuleObject(obj) {
  if (!obj || typeof obj !== "object") return false;
  const vals = Object.values(obj);
  return vals.length > 0 && vals.every((v) => typeof v === "string");
}

function filterBlock(block, named) {
  const out = {};
  for (const [key, val] of Object.entries(block)) {
    if (key.startsWith("@") && !isRuleObject(val)) {
      const sub = filterBlock(val, named);
      if (Object.keys(sub).length) out[key] = sub;
    } else if (
      split(key, ",").some((part) => {
        const classes = part.match(/\.fold-[a-z0-9-]+/g);
        return classes?.every((c) => named.has(c.slice(1)));
      })
    ) {
      out[key] = val;
    }
  }
  return out;
}

function collectFromRules(block, propsOut, animsOut) {
  for (const val of Object.values(block)) {
    if (isRuleObject(val)) {
      for (const p of varRefs(JSON.stringify(val))) propsOut.add(p);
      for (const a of animationNames(val)) animsOut.add(a);
    } else if (val && typeof val === "object") {
      collectFromRules(val, propsOut, animsOut);
    }
  }
}

/** Classes and `--fold-*` properties actually used by an item's shipped source files. */
function usageFor(item) {
  const classes = new Set();
  const props = new Set();
  const tsFiles = item.files.filter(({ path }) => /\.tsx?$/.test(path));
  const isPrimitivesItem = item.name === "fold-primitives";

  if (isPrimitivesItem) {
    // fold-primitives exports every building block in its shipped library files.
    for (const { path } of tsFiles) {
      const code = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
      for (const c of code.match(/(?<![\w./-])fold-[a-z0-9-]+/g) ?? []) classes.add(c);
      for (const p of varRefs(code)) props.add(p);
      for (const p of propReads(code)) props.add(p);
      if (path in SHARED_LIB) {
        for (const meta of Object.values(SHARED_LIB[path])) {
          for (const c of meta.classes) classes.add(c);
          for (const p of meta.props) props.add(p);
        }
      }
    }
    return { classes, props };
  }

  for (const { path } of tsFiles) {
    if (path in SHARED_LIB || path === "lib/utils.ts") continue;
    const code = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    for (const c of code.match(/(?<![\w./-])fold-[a-z0-9-]+/g) ?? []) classes.add(c);
    for (const p of varRefs(code)) props.add(p);
    for (const p of propReads(code)) props.add(p);
    if (path === "registry/fold-ui/lib/fold-ui/origami/css-style.ts") {
      props.add("--fold-face");
      props.add("--fold-back");
    }

    for (const { spec, names } of parseValueImports(code)) {
      const base = spec.split("/").pop().replace(/\.tsx?$/, "");
      const sharedPath = SHARED_BY_BASE.get(base);
      if (!sharedPath) continue;
      const exportMap = SHARED_LIB[sharedPath];
      for (const name of names) {
        const meta = exportMap[name];
        if (!meta) continue;
        for (const c of meta.classes) classes.add(c);
        for (const p of meta.props) props.add(p);
        if (name === "Crease" && /<Crease\b[^>]*\bmode\s*=\s*["']turn["']/.test(code)) {
          classes.add("fold-turn-stage");
          classes.add("fold-turn-leaf");
        }
      }
    }
  }

  return { classes, props };
}

function subtractBlock(mine, dep) {
  if (!dep || typeof dep !== "object") return mine;
  const out = {};
  for (const [key, val] of Object.entries(mine)) {
    if (!(key in dep)) {
      out[key] = val;
      continue;
    }
    if (isRuleObject(val) && isRuleObject(dep[key])) {
      if (key === ":root" || key === DARK_KEY) {
        const diff = {};
        for (const [p, v] of Object.entries(val)) {
          if (dep[key][p] !== v) diff[p] = v;
        }
        if (Object.keys(diff).length) out[key] = diff;
      } else if (JSON.stringify(val) !== JSON.stringify(dep[key])) {
        out[key] = val;
      }
    } else if (val && typeof val === "object" && dep[key] && typeof dep[key] === "object") {
      const sub = subtractBlock(val, dep[key]);
      if (Object.keys(sub).length) out[key] = sub;
    }
  }
  return out;
}

/**
 * Computes every item's minimal `css` and `cssVars` from `fold-foundation.css`
 * (or an explicit `cssSource` string), including nested `@media`, `@keyframes`,
 * transitive `--fold-*` custom properties, and `registryDependencies` deduplication.
 */
export function synced(
  registry = JSON.parse(readFileSync(REGISTRY, "utf8")),
  cssSource = readFileSync(SHEET, "utf8"),
) {
  const sheet = parse(cssSource.replace(/\/\*[\s\S]*?\*\//g, ""));
  const sheetRoot = sheet[":root"] ?? {};
  const sheetDark = Object.entries(sheet).find(([k]) => k.includes(".dark"))?.[1] ?? {};
  const keyframes = new Map(
    Object.entries(sheet)
      .filter(([k]) => k.startsWith("@keyframes "))
      .map(([k, v]) => [k.slice("@keyframes ".length).trim(), v]),
  );
  const styleBlocks = Object.entries(sheet).filter(
    ([k]) => k === "@layer components" || (k.startsWith("@media") && !k.includes("color-scheme")),
  );

  // Pass 1: build each item's full minimal css + cssVars before subtracting registryDependencies.
  const fullByName = new Map();

  for (const item of registry.items) {
    if (!item.css) {
      fullByName.set(item.name, { css: undefined, cssVars: item.cssVars });
      continue;
    }

    const { classes, props } = usageFor(item);
    const anims = new Set();
    const keptBlocks = [];

    for (const [key, block] of styleBlocks) {
      const mine = filterBlock(block, classes);
      if (Object.keys(mine).length) {
        collectFromRules(mine, props, anims);
        keptBlocks.push([key, mine]);
      }
    }

    const keptKeyframes = [];
    for (const [name, kf] of keyframes) {
      if (anims.has(name)) {
        collectFromRules(kf, props, anims);
        keptKeyframes.push([`@keyframes ${name}`, kf]);
      }
    }

    // Expand transitive --fold-* references across :root and .dark declarations.
    let grew = true;
    while (grew) {
      grew = false;
      for (const prop of [...props]) {
        for (const val of [sheetRoot[prop], sheetDark[prop]]) {
          if (!val) continue;
          for (const ref of varRefs(val)) {
            if (!props.has(ref)) {
              props.add(ref);
              grew = true;
            }
          }
        }
      }
    }

    // Separate hex paper tokens (installed via cssVars) from theme-aware tokens (installed via css).
    const isCustomPalette = Boolean(
      item.cssVars?.light &&
        Object.entries(item.cssVars.light).some(([k, v]) => sheetRoot[`--${k}`] !== v),
    );
    const nextCssVars = {};
    const varsInRoot = new Set();

    if (isCustomPalette) {
      const light = {};
      for (const [k, v] of Object.entries(item.cssVars.light ?? {})) {
        if (props.has(`--${k}`)) {
          light[k] = v;
          varsInRoot.add(`--${k}`);
        }
      }
      if (Object.keys(light).length) nextCssVars.light = light;
    } else {
      const light = {};
      const dark = {};
      for (const prop of HEX_VARS) {
        if (!props.has(prop)) continue;
        const name = prop.slice(2);
        if (prop in sheetRoot) {
          light[name] = sheetRoot[prop];
          varsInRoot.add(prop);
        }
        if (prop in sheetDark) dark[name] = sheetDark[prop];
      }
      if (Object.keys(light).length) nextCssVars.light = light;
      if (Object.keys(dark).length) nextCssVars.dark = dark;
    }

    const rootOut = {};
    for (const [prop, val] of Object.entries(sheetRoot)) {
      if (props.has(prop) && !HEX_VARS.has(prop) && !varsInRoot.has(prop)) rootOut[prop] = val;
    }
    const darkOut = {};
    for (const [prop, val] of Object.entries(sheetDark)) {
      if (props.has(prop) && !HEX_VARS.has(prop)) {
        darkOut[prop] = val;
      }
    }

    const nextCss = {};
    if (Object.keys(rootOut).length) nextCss[":root"] = rootOut;
    if (Object.keys(darkOut).length) nextCss[DARK_KEY] = darkOut;
    for (const [k, v] of keptKeyframes) nextCss[k] = v;
    for (const [k, v] of keptBlocks) nextCss[k] = v;

    fullByName.set(item.name, {
      css: Object.keys(nextCss).length ? nextCss : undefined,
      cssVars: Object.keys(nextCssVars).length ? nextCssVars : undefined,
    });
  }

  // Pass 2: strip anything already provided by an item's declared local registryDependencies.
  const depChain = (name, seen = new Set()) => {
    const found = registry.items.find((i) => i.name === name);
    if (!found) return seen;
    for (const dep of found.registryDependencies ?? []) {
      const slug = dep.replace(/^.*\/|\.json$/g, "");
      if (!seen.has(slug)) {
        seen.add(slug);
        depChain(slug, seen);
      }
    }
    return seen;
  };

  for (const item of registry.items) {
    const full = fullByName.get(item.name);
    let css = full.css ? structuredClone(full.css) : undefined;
    let cssVars = full.cssVars ? structuredClone(full.cssVars) : undefined;

    for (const depName of depChain(item.name)) {
      const dep = fullByName.get(depName);
      if (!dep) continue;
      if (css && dep.css) {
        css = subtractBlock(css, dep.css);
        if (!Object.keys(css).length) css = undefined;
      }
      if (cssVars && dep.cssVars) {
        for (const mode of ["light", "dark"]) {
          if (!cssVars[mode] || !dep.cssVars[mode]) continue;
          for (const [k, v] of Object.entries(dep.cssVars[mode])) {
            if (cssVars[mode][k] === v) delete cssVars[mode][k];
          }
          if (!Object.keys(cssVars[mode]).length) delete cssVars[mode];
        }
        if (!Object.keys(cssVars).length) cssVars = undefined;
      }
    }

    if (css) item.css = css;
    else delete item.css;
    if (cssVars) item.cssVars = cssVars;
    else delete item.cssVars;
  }

  return registry;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(REGISTRY, `${JSON.stringify(synced(), null, 2)}\n`);
}
