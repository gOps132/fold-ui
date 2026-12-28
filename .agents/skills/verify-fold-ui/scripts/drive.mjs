// Drives a running fold-ui server like a user and writes the evidence.
//
//   node drive.mjs --base http://127.0.0.1:3100 --evidence <dir> [--feature <slug>]...
//   node drive.mjs --doctor        read-only: is Playwright's Chromium installed?
//
// Exit 0 when every check passes, 1 otherwise. Usually run through verify.sh.
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURES } from "./journeys.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");

function countThemes() {
  const src = readFileSync(join(repo, "registry/fold-ui/lib/fold-ui/wada-palettes.ts"), "utf8");
  return [...src.matchAll(/^\s*id: "\d+"/gm)].length;
}

function parseArgs(argv) {
  const out = { features: [], doctor: false, base: "http://127.0.0.1:3100", evidence: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--doctor") out.doctor = true;
    else if (a === "--base") out.base = argv[++i];
    else if (a === "--evidence") out.evidence = argv[++i];
    else if (a === "--feature") out.features.push(argv[++i]);
    else throw new Error(`unknown argument ${a}`);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.doctor) {
  const exe = chromium.executablePath();
  const present = existsSync(exe);
  console.log(JSON.stringify({ chromium: exe, present, palettes: countThemes() }));
  process.exit(present ? 0 : 1);
}

if (!args.evidence) throw new Error("--evidence <dir> is required");
const evidence = resolve(args.evidence);
const shotsDir = join(evidence, "screenshots");
mkdirSync(shotsDir, { recursive: true });
const logFile = join(evidence, "drive.log");

const selected = args.features.length
  ? FEATURES.filter((f) => args.features.includes(f.slug))
  : FEATURES;
const unknown = args.features.filter((s) => !FEATURES.some((f) => f.slug === s));
if (unknown.length) throw new Error(`unknown feature(s): ${unknown.join(", ")}`);

const log = (line) => {
  appendFileSync(logFile, line + "\n");
  console.log(line);
};

const results = [];
const screenshots = [];

const browser = await chromium.launch();
const palettes = countThemes();

for (const feature of selected) {
  const contexts = [];
  const current = { slug: feature.slug };
  const h = {
    base: args.base,
    palettes,
    // Record a check. Every journey builds its verdict from these.
    check(name, ok, detail = "") {
      results.push({ feature: current.slug, name, ok: Boolean(ok), detail: String(detail).slice(0, 400) });
      log(`${ok ? "ok  " : "FAIL"} [${current.slug}] ${name}${detail && !ok ? `  -- ${String(detail).slice(0, 300)}` : ""}`);
    },
    // Save a screenshot under screenshots/<feature>-<name>.png and return its path.
    async shot(page, name) {
      const file = join(shotsDir, `${current.slug}-${name}.png`);
      await page.screenshot({ path: file });
      screenshots.push(`screenshots/${current.slug}-${name}.png`);
      return file;
    },
    // Fresh browser context at a given viewport, with console and page errors collected.
    async open(path, { width = 1280, height = 900, reduced = false, touch = false } = {}) {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      contexts.push(context);
      const page = await context.newPage();
      const errors = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(new URL(path, args.base).href, { waitUntil: "networkidle" });
      return { page, errors };
    },
    // Poll an async predicate until it returns truthy or the timeout passes.
    async waitFor(fn, { timeout = 10000, interval = 150 } = {}) {
      const end = Date.now() + timeout;
      let last;
      while (Date.now() < end) {
        last = await fn();
        if (last) return last;
        await new Promise((r) => setTimeout(r, interval));
      }
      return last;
    },
  };

  log(`--- ${feature.slug}: ${feature.title}`);
  try {
    await feature.run(h);
  } catch (error) {
    h.check(`${feature.slug}: journey ran to completion`, false, error?.stack ?? String(error));
  } finally {
    for (const c of contexts) await c.close().catch(() => {});
  }
}

await browser.close();

const failed = results.filter((r) => !r.ok);
const summary = {
  base: args.base,
  generatedAt: new Date().toISOString(),
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  checks: results,
  screenshots,
};
writeFileSync(join(evidence, "checks.json"), JSON.stringify(summary, null, 2));

const rows = results.map((r) => `| ${r.ok ? "pass" : "**FAIL**"} | ${r.feature} | ${r.name.replace(/\|/g, "\\|")} | ${r.ok ? "" : r.detail.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`);
const report = [
  `# verify-fold-ui report`,
  ``,
  `- Base URL: \`${args.base}\``,
  `- Generated: ${summary.generatedAt}`,
  `- Checks: ${summary.passed}/${summary.total} passed`,
  `- Palettes counted from registry/fold-ui/lib/fold-ui/wada-palettes.ts: ${palettes}`,
  ``,
  `| Result | Feature | Check | Detail |`,
  `| --- | --- | --- | --- |`,
  ...rows,
  ``,
  `## Screenshots`,
  ``,
  ...screenshots.map((s) => `- ${s}`),
  ``,
].join("\n");
writeFileSync(join(evidence, "report.md"), report);

log(`checks: ${summary.passed}/${summary.total} passed`);
process.exit(failed.length ? 1 : 0);
