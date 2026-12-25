// What people and agents read: every component has its install command, usage and props.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const doc = readFileSync(new URL("../docs/fold-foundation.md", import.meta.url), "utf8");
const COMPONENTS = [
  "button", "menu", "tooltip", "field", "select", "checkbox", "switch", "number", "calendar",
  "card", "dialog", "drawer", "toast", "tabs", "accordion", "progress", "text", "figure",
];
const itemOf = (name) => (name === "text" || name === "figure" ? `origami-${name}` : `fold-${name}`);

for (const name of COMPONENTS) {
  test(`docs: ${itemOf(name)} has an install command that resolves, usage and props`, () => {
    const item = itemOf(name);
    const section = doc.split(/^(?=### )/m).find((part) => part.split("\n")[0].endsWith(`(\`${item}\`)`));
    assert.ok(section, "no section");
    const command = section.match(/^npx shadcn@latest add .+$/m)?.[0];
    assert.ok(command, "no install command");
    assert.ok(command.includes(`/r/${item}.json`), command);
    for (const [, file] of command.matchAll(/\/r\/([a-z-]+)\.json/g)) {
      assert.ok(existsSync(new URL(`../public/r/${file}.json`, import.meta.url)), `${file}.json`);
    }
    assert.match(section, new RegExp(`^import .+@/components/ui/${item}"`, "m"));
    assert.match(section, /^\| Prop \| Type \|/m);
  });
}
