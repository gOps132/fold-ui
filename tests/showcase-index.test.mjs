import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import {
  SHOWCASE_GROUPS,
  filterGroups,
  findIndexByHash,
  flattenGroups,
  formatResultCount,
  hashOf,
  nextIndexForKey,
} from "@/app/_landing/entries/index";

test("showcase entries: split into one file per group and preserve the 18 real components in order", () => {
  const expectedGroups = [
    ["actions", "Actions", ["Button", "Menu", "Tooltip"]],
    ["forms", "Forms", ["Field", "Select", "Checkbox", "Switch", "Number", "Calendar"]],
    ["surfaces", "Surfaces", ["Card", "Dialog", "Drawer", "Toast"]],
    ["content", "Content", ["Tabs", "Accordion", "Progress"]],
    ["origami", "Origami", ["Text", "Figure"]],
  ];

  assert.equal(SHOWCASE_GROUPS.length, expectedGroups.length);
  for (const [i, [id, name, names]] of expectedGroups.entries()) {
    assert.ok(
      existsSync(new URL(`../app/_landing/entries/${id}.ts`, import.meta.url)),
      `missing group file app/_landing/entries/${id}.ts`,
    );
    assert.equal(SHOWCASE_GROUPS[i].id, id);
    assert.equal(SHOWCASE_GROUPS[i].name, name);
    assert.deepEqual(
      SHOWCASE_GROUPS[i].entries.map((e) => e.name),
      names,
    );
  }

  const flat = flattenGroups(SHOWCASE_GROUPS);
  assert.equal(flat.length, 18);
  assert.equal(new Set(flat.map((e) => e.id)).size, 18);
  // Only the default first demo is eager; the remaining 17 load lazily on demand.
  assert.equal(typeof flat[0].initial, "function");
  for (const entry of flat.slice(1)) {
    assert.equal(entry.initial, undefined, `${entry.id} should not be eagerly loaded`);
    assert.equal(typeof entry.load, "function");
  }
  // Plain copy without em dashes or double-hyphen stand-ins.
  for (const entry of flat) {
    assert.ok(!/[\u2014\u2013]|--/.test(entry.line), `${entry.id} line contains an em/en dash`);
  }
});

test("showcase hash resolution: supports short names, multi-word names, and registry IDs", () => {
  const flat = flattenGroups(SHOWCASE_GROUPS);
  assert.equal(hashOf(flat[0]), "button");
  assert.equal(findIndexByHash(flat, "#calendar"), flat.findIndex((e) => e.id === "fold-calendar"));
  assert.equal(findIndexByHash(flat, "#fold-calendar"), flat.findIndex((e) => e.id === "fold-calendar"));
  assert.equal(findIndexByHash(flat, "#origami-figure"), flat.findIndex((e) => e.id === "origami-figure"));
  assert.equal(findIndexByHash(flat, "#text"), flat.findIndex((e) => e.id === "origami-text"));
  assert.equal(findIndexByHash(flat, "#CALENDAR"), flat.findIndex((e) => e.id === "fold-calendar"));
  assert.equal(findIndexByHash(flat, "#install"), -1);
  assert.equal(findIndexByHash(flat, ""), -1);

  const synthetic = flattenGroups([
    {
      id: "forms",
      name: "Forms",
      tint: "#a5c8d1",
      entries: [
        { id: "fold-date-range", name: "Date Range", line: "Pick two days.", fold: { kind: "envelope" }, load: async () => ({ default: () => null }) },
      ],
    },
  ]);
  assert.equal(hashOf(synthetic[0]), "date-range");
  assert.equal(findIndexByHash(synthetic, "#date-range"), 0);
  assert.equal(findIndexByHash(synthetic, "#fold-date-range"), 0);
});

test("showcase filtering: matches by component name across groups and reports plain counts", () => {
  const emptyQuery = filterGroups(SHOWCASE_GROUPS, "   ");
  assert.equal(emptyQuery.matchedCount, 18);
  assert.equal(emptyQuery.groups.length, 5);
  assert.equal(formatResultCount(emptyQuery.matchedCount, 18, "   "), "");

  const cal = filterGroups(SHOWCASE_GROUPS, "cal");
  assert.equal(cal.matchedCount, 1);
  assert.equal(cal.groups.length, 1);
  assert.equal(cal.groups[0].name, "Forms");
  assert.deepEqual(cal.groups[0].entries.map((e) => e.name), ["Calendar"]);
  assert.equal(formatResultCount(cal.matchedCount, 18, "cal"), "1 component matches.");

  const multi = filterGroups(SHOWCASE_GROUPS, "t");
  assert.ok(multi.matchedCount > 1);
  assert.ok(multi.groups.every((g) => g.entries.length > 0));
  assert.equal(formatResultCount(multi.matchedCount, 18, "t"), `${multi.matchedCount} components match.`);

  // Filtering is strictly by name, not by the `fold-` registry prefix.
  const prefixOnly = filterGroups(SHOWCASE_GROUPS, "fold-");
  assert.equal(prefixOnly.matchedCount, 0);
  assert.equal(prefixOnly.groups.length, 0);
  assert.equal(formatResultCount(0, 18, "fold-"), "No components match.");
});

test("showcase keyboard navigation: Arrow keys, Home, and End traverse visible entries cleanly", () => {
  const visible = [2, 5, 9, 14];
  assert.equal(nextIndexForKey(visible, 2, "ArrowDown"), 5);
  assert.equal(nextIndexForKey(visible, 2, "ArrowRight"), 5);
  assert.equal(nextIndexForKey(visible, 14, "ArrowDown"), 2);
  assert.equal(nextIndexForKey(visible, 2, "ArrowUp"), 14);
  assert.equal(nextIndexForKey(visible, 5, "ArrowLeft"), 2);
  assert.equal(nextIndexForKey(visible, 9, "Home"), 2);
  assert.equal(nextIndexForKey(visible, 2, "End"), 14);
  // If current selection is filtered out, ArrowDown starts at first visible, ArrowUp at last visible.
  assert.equal(nextIndexForKey(visible, 0, "ArrowDown"), 2);
  assert.equal(nextIndexForKey(visible, 0, "ArrowUp"), 14);
  assert.equal(nextIndexForKey(visible, 2, "Escape"), undefined);
  assert.equal(nextIndexForKey([], 0, "ArrowDown"), undefined);
});

test("showcase.tsx stays decoupled from individual demo imports", () => {
  const source = readFileSync(new URL("../app/_landing/showcase.tsx", import.meta.url), "utf8");
  assert.ok(!source.includes("./demos/"), "showcase.tsx should not import demos directly");
});

test("70-entry fixture route is noindex and isolated from the real landing page", () => {
  const pageSrc = readFileSync(
    new URL("../app/fixtures/components-index/page.tsx", import.meta.url),
    "utf8",
  );
  const fixtureSrc = readFileSync(
    new URL("../app/fixtures/components-index/fixture.tsx", import.meta.url),
    "utf8",
  );
  assert.match(pageSrc, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  const nameMatches = fixtureSrc.match(/\{\s*name:\s*"[^"]+",\s*fold:/g) ?? [];
  assert.equal(nameMatches.length, 70, "fixture should define exactly 70 temporary entries");
  assert.ok(!/[\u2014\u2013]/.test(fixtureSrc), "fixture must not contain em/en dashes");
  const lines = [...fixtureSrc.matchAll(/line:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.equal(lines.length, 70);
  for (const line of lines) {
    assert.ok(!/--/.test(line), `fixture line contains double hyphen: ${line}`);
  }
});
