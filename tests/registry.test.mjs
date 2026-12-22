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

for (const item of items.filter(({ name }) => name.startsWith("origami-"))) {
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
    // A library without components is entered through its own files.
    const entries = item.files.filter(({ type }) => type === "registry:ui");
    (entries.length ? entries : item.files).forEach(({ path }) => visit(path));
    assert.deepEqual([...reached].filter((f) => !listed.has(f)), []);
  });
}
