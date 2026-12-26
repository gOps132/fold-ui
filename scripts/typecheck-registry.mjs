import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const REGISTRY_PREFIX = "registry/fold-ui/";
const ORIGAMI_PREFIX = "registry/fold-ui/lib/fold-ui/origami/";
const EXTRA_SHIPPED_FILES = new Set(["lib/utils.ts"]);

const res = spawnSync(
  process.execPath,
  [
    resolve(process.cwd(), "node_modules/typescript/bin/tsc"),
    "--noEmit",
    "--noUncheckedIndexedAccess",
    "--pretty",
    "false",
  ],
  { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
);

if (res.error) {
  console.error(res.error.message);
  process.exit(1);
}

const output = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;

if (res.signal) {
  if (output.trim()) console.error(output.trim());
  console.error(`tsc terminated by signal ${res.signal}.`);
  process.exit(1);
}
const lines = output.split(/\r?\n/);

const fatal = [];
const outsideOrigami = [];
const insideOrigami = [];
const outsideRegistry = [];

for (const line of lines) {
  const fileMatch = /^([^:(]+)\(\d+,\d+\): error TS\d+:/.exec(line);
  if (fileMatch) {
    const file = fileMatch[1].replace(/\\/g, "/");
    if (file === "tsconfig.json" || file.endsWith("/tsconfig.json")) {
      fatal.push(line);
    } else if (file.startsWith(ORIGAMI_PREFIX)) {
      insideOrigami.push(line);
    } else if (file.startsWith(REGISTRY_PREFIX) || EXTRA_SHIPPED_FILES.has(file)) {
      outsideOrigami.push(line);
    } else {
      outsideRegistry.push(line);
    }
    continue;
  }
  if (/^error TS\d+:/.test(line)) {
    fatal.push(line);
  }
}

if (fatal.length > 0) {
  console.error(fatal.join("\n"));
  process.exit(1);
}

if (
  res.status !== 0 &&
  fatal.length === 0 &&
  outsideOrigami.length === 0 &&
  insideOrigami.length === 0 &&
  outsideRegistry.length === 0
) {
  if (output.trim()) console.error(output.trim());
  console.error(`tsc exited with status ${res.status} without recognized diagnostics.`);
  process.exit(1);
}

if (outsideOrigami.length > 0) {
  console.error(outsideOrigami.join("\n"));
  console.error(
    `\nFound ${outsideOrigami.length} --noUncheckedIndexedAccess error(s) in registry/fold-ui/ outside origami/ (${insideOrigami.length} remaining inside origami/).`,
  );
  process.exit(1);
}

console.log(
  `Registry strict check (--noUncheckedIndexedAccess): 0 errors outside origami/ (${insideOrigami.length} remaining inside registry/fold-ui/lib/fold-ui/origami/).`,
);
