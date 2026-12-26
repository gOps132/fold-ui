// The shadcn CLI installs styles from each item's `css` key, so that key has to
// carry what fold-foundation.css says. Run after editing the stylesheet:
//   node scripts/registry-css.mjs && pnpm registry:build
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SHEET = new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url);
const REGISTRY = new URL("../registry.json", import.meta.url);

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
    if (body.includes("{")) out[key] = { ...out[key], ...parse(body) };
    else {
      const rule = (out[key] ??= {});
      for (const line of split(body, ";")) {
        const at = line.indexOf(":");
        if (at > 0) rule[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/\s+/g, " ");
      }
    }
    i = end;
  }
  return out;
}

const FULL = new Set(["fold-foundation", "fold-ui"]);

/** The registry with every item's component rules taken from the stylesheet. Colour tokens are left alone. */
export function synced(registry = JSON.parse(readFileSync(REGISTRY, "utf8"))) {
  const sheet = parse(readFileSync(SHEET, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
  const rules = Object.entries(sheet).filter(([key]) => key === "@layer components" || (key.startsWith("@media") && !key.includes("color-scheme")));
  // Individual items install only the rules for classes their files name; aggregates install all rules.
  const only = (block, files) => {
    const named = new Set(
      files
        .filter(({ path }) => /\.tsx?$/.test(path))
        .flatMap(({ path }) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").match(/(?<![\w./-])fold-[a-z0-9-]+/g) ?? []),
    );
    return Object.fromEntries(Object.entries(block).filter(([selector]) => split(selector, ",").some((part) => {
      const classes = part.match(/\.fold-[a-z0-9-]+/g);
      return classes?.every((c) => named.has(c.slice(1)));
    })));
  };
  for (const item of registry.items) {
    if (!item.css) continue;
    for (const [key, block] of rules) {
      const mine = FULL.has(item.name) ? block : only(block, item.files);
      if (Object.keys(mine).length) item.css[key] = mine;
      else delete item.css[key];
    }
  }
  return registry;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(REGISTRY, `${JSON.stringify(synced(), null, 2)}\n`);
}
