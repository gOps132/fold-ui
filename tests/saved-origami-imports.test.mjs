import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const ORIGAMI = "registry/fold-ui/lib/fold-ui/origami";
const SOLVING = ["solver", "solver-worker", "uncut", "svg", "glyph", "letters", "skeleton", "mesh", "strip"].map(
  (name) => `${ORIGAMI}/${name}.ts`,
);

/**
 * The modules a file names, type imports included: an installed project has to have each of
 * them to type-check, and whatever packages they need.
 */
function needs(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isImportTypeNode(node)) {
      found.push(node.argument.literal.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      found.push(node.arguments[0].text);
    } else if (ts.isNewExpression(node) && node.expression.getText() === "URL" && node.arguments?.[1]?.getText() === "import.meta.url") {
      found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function local(from, name) {
  const base = name.startsWith("@/") ? name.slice(2) : name.startsWith(".") ? normalize(join(dirname(from), name)) : undefined;
  if (!base) return undefined;
  const file = [base, `${base}.ts`, `${base}.tsx`].find((f) => /\.tsx?$/.test(f) && existsSync(f));
  assert.ok(file, `${from} imports ${name}`);
  return file;
}

for (const entry of [`${ORIGAMI}/saved-origami.ts`, "registry/fold-ui/saved-origami/saved-origami.tsx"]) {
  test(`nothing that solves folds is named by anything reached from ${relative("registry/fold-ui", entry)}`, () => {
    const from = new Map([[entry, undefined]]);
    for (const [file] of from) for (const name of needs(file)) {
      const next = local(file, name);
      if (next && !from.has(next)) from.set(next, file);
    }
    const path = (file) => (file ? [...path(from.get(file)), file] : []);
    assert.deepEqual(SOLVING.filter((file) => from.has(file)).map((file) => path(file).join(" > ")), []);
  });
}

test("the saved-origami registry item installs no solver file and no solver package", () => {
  const item = JSON.parse(readFileSync("registry.json", "utf8")).items.find((i) => i.name === "saved-origami");
  const listed = item.files.map((file) => file.path);
  assert.deepEqual(SOLVING.filter((file) => listed.includes(file)), []);
  assert.deepEqual(["clipper2-ts", "earcut"].filter((name) => item.dependencies.includes(name)), []);
});

test("the save-folds registry item installs nothing of the browser player", () => {
  const item = JSON.parse(readFileSync("registry.json", "utf8")).items.find((i) => i.name === "save-folds");
  const listed = item.files.map((file) => file.path);
  const browser = ["sdk", "controller", "css-style", "orbit", "scroll", "solver", "solver-worker"];
  assert.deepEqual(browser.filter((name) => listed.includes(`${ORIGAMI}/${name}.ts`)), []);
});
