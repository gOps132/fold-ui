import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import {
  SHOWCASE_GROUPS,
  filterGroups,
  findIndexByHash,
  flattenGroups,
  formatResultCount,
  hashOf,
  matchEntry,
  nextIndexForKey,
} from "@/app/_landing/entries/index";

test("showcase entries: split into one file per group and cover every demo once without duplicates", () => {
  const expectedGroupMeta = [
    ["actions", "Actions"],
    ["forms", "Forms"],
    ["surfaces", "Surfaces"],
    ["content", "Content"],
    ["chat", "Chat"],
    ["origami", "Origami"],
  ];

  assert.equal(SHOWCASE_GROUPS.length, expectedGroupMeta.length);
  for (const [i, [id, name]] of expectedGroupMeta.entries()) {
    assert.ok(
      existsSync(new URL(`../app/_landing/entries/${id}.ts`, import.meta.url)),
      `missing group file app/_landing/entries/${id}.ts`,
    );
    assert.equal(SHOWCASE_GROUPS[i].id, id);
    assert.equal(SHOWCASE_GROUPS[i].name, name);
    assert.ok(SHOWCASE_GROUPS[i].entries.length > 0, `${id} group should not be empty`);
  }

  const demoFiles = readdirSync(new URL("../app/_landing/demos/", import.meta.url))
    .filter((f) => f.endsWith(".tsx"))
    .sort();
  const registry = JSON.parse(readFileSync(new URL("../registry.json", import.meta.url), "utf8"));
  const registryIds = new Set(registry.items.map((item) => item.name));

  const flat = flattenGroups(SHOWCASE_GROUPS);
  assert.equal(flat.length, demoFiles.length);
  assert.equal(new Set(flat.map((e) => e.id)).size, flat.length, "duplicate entry id");
  assert.equal(new Set(flat.map((e) => e.name)).size, flat.length, "duplicate entry name");
  assert.equal(new Set(flat.map((e) => hashOf(e))).size, flat.length, "duplicate hash");
  assert.equal(flat[0].id, "fold-button", "Button should stay first for Home navigation");
  assert.equal(flat[flat.length - 1].id, "origami-figure", "Figure should stay last for End navigation");

  for (const entry of flat) {
    assert.ok(registryIds.has(entry.id), `${entry.id} is not in registry.json`);
  }

  // Every demo file on disk must be imported by one of the group entry files.
  const entrySources = expectedGroupMeta
    .map(([id]) => readFileSync(new URL(`../app/_landing/entries/${id}.ts`, import.meta.url), "utf8"))
    .join("\n");
  for (const file of demoFiles) {
    const slug = file.replace(/\.tsx$/, "");
    assert.ok(entrySources.includes(`../demos/${slug}`), `demo ${file} is not wired into entries/`);
  }

  // Only the default first demo is eager; the remaining demos load lazily on demand.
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
  assert.equal(findIndexByHash(flat, "#date-picker"), flat.findIndex((e) => e.id === "fold-date-picker"));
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
  const total = flattenGroups(SHOWCASE_GROUPS).length;
  const emptyQuery = filterGroups(SHOWCASE_GROUPS, "   ");
  assert.equal(emptyQuery.matchedCount, total);
  assert.equal(emptyQuery.groups.length, SHOWCASE_GROUPS.length);
  assert.equal(formatResultCount(emptyQuery.matchedCount, total, "   "), "");

  const cal = filterGroups(SHOWCASE_GROUPS, "cal");
  assert.equal(cal.matchedCount, 1);
  assert.equal(cal.groups.length, 1);
  assert.equal(cal.groups[0].name, "Forms");
  assert.deepEqual(cal.groups[0].entries.map((e) => e.name), ["Calendar"]);
  assert.equal(formatResultCount(cal.matchedCount, total, "cal"), "1 component matches.");

  const multi = filterGroups(SHOWCASE_GROUPS, "t");
  assert.ok(multi.matchedCount > 1);
  assert.ok(multi.groups.every((g) => g.entries.length > 0));
  assert.equal(formatResultCount(multi.matchedCount, total, "t"), `${multi.matchedCount} components match.`);

  // Filtering is strictly by name, not by the `fold-` registry prefix.
  const prefixOnly = filterGroups(SHOWCASE_GROUPS, "fold-");
  assert.equal(prefixOnly.matchedCount, 0);
  assert.equal(prefixOnly.groups.length, 0);
  assert.equal(formatResultCount(0, total, "fold-"), "No components match.");
});

test("showcase search matching: matchEntry ranks own name above aliases and ignores unmatched words", () => {
  const dialog = { name: "Dialog", aliases: ["modal", "popup"] };
  assert.equal(matchEntry(dialog, ""), 2);
  assert.equal(matchEntry(dialog, "   "), 2);
  assert.equal(matchEntry(dialog, "dia"), 2);
  assert.equal(matchEntry(dialog, "DIALOG"), 2);
  assert.equal(matchEntry(dialog, "modal"), 1);
  assert.equal(matchEntry(dialog, "  POPUP  "), 1);
  assert.equal(matchEntry(dialog, "zzzz"), 0);

  const input = { name: "Input", aliases: ["text field", "textbox"] };
  assert.equal(matchEntry(input, "text   field"), 1);
  assert.equal(matchEntry({ name: "Button" }, "modal"), 0);
});

test("showcase search aliases: everyday words find fitting components and rank name matches first", () => {
  const flat = flattenGroups(SHOWCASE_GROUPS);
  const namesFor = (q) => filterGroups(SHOWCASE_GROUPS, q).groups.flatMap((g) => g.entries.map((e) => e.name));

  // Every required everyday word from #49 finds the fitting components.
  for (const [query, expected] of [
    ["modal", ["Dialog", "Alert Dialog"]],
    ["popup", ["Popover", "Dialog", "Alert Dialog", "Tooltip"]],
    ["dropdown", ["Menu", "Select", "Native Select", "Combobox"]],
    ["text field", ["Input", "Textarea", "Field"]],
    ["notification", ["Toast", "Sonner", "Alert"]],
    ["loading", ["Spinner", "Skeleton", "Progress"]],
  ]) {
    const found = namesFor(query);
    for (const name of expected) {
      assert.ok(found.includes(name), `searching "${query}" should include "${name}" (got: ${found.join(", ")})`);
    }
  }

  // Name matches precede alias matches within a group.
  const toastResults = namesFor("toast");
  assert.equal(toastResults[0], "Toast", "direct name match Toast should come before alias matches");
  assert.ok(toastResults.includes("Sonner"), "Sonner should still match toast via alias");

  const alertResults = namesFor("alert");
  const alertIdx = alertResults.indexOf("Alert");
  const alertDialogIdx = alertResults.indexOf("Alert Dialog");
  const toastIdx = alertResults.indexOf("Toast");
  assert.ok(alertIdx >= 0 && alertDialogIdx >= 0 && toastIdx >= 0);
  assert.ok(alertIdx < toastIdx && alertDialogIdx < toastIdx, "Alert and Alert Dialog must precede alias match Toast");

  // Name matches also precede alias matches across groups, and visibleIndices follows display order.
  const sliderResult = filterGroups(SHOWCASE_GROUPS, "slider");
  const sliderNames = sliderResult.groups.flatMap((g) => g.entries.map((e) => e.name));
  assert.equal(sliderNames[0], "Slider", "Slider (name match) must come before Carousel (alias match)");
  assert.ok(sliderNames.includes("Carousel"));
  assert.equal(flat[sliderResult.visibleIndices[0]].name, "Slider");

  // Even when an earlier group only matches by alias and a later group matches by name, name wins.
  const synthetic = [
    {
      id: "first",
      name: "First",
      tint: "#a5c8d1",
      entries: [
        { id: "fold-a", name: "Alpha", aliases: ["widget"], line: "A.", fold: { kind: "envelope" }, load: async () => ({ default: () => null }) },
      ],
    },
    {
      id: "second",
      name: "Second",
      tint: "#b9c9a8",
      entries: [
        { id: "fold-b", name: "Widget", aliases: ["gizmo"], line: "B.", fold: { kind: "envelope" }, load: async () => ({ default: () => null }) },
      ],
    },
  ];
  const ranked = filterGroups(synthetic, "widget");
  assert.deepEqual(ranked.groups.map((g) => g.id), ["second", "first"]);
  assert.deepEqual(ranked.groups.flatMap((g) => g.entries.map((e) => e.name)), ["Widget", "Alpha"]);
  assert.deepEqual(ranked.visibleIndices, [1, 0]);

  // Unmatched queries still return empty results and the empty message.
  const miss = filterGroups(SHOWCASE_GROUPS, "not-a-real-component");
  assert.equal(miss.matchedCount, 0);
  assert.equal(miss.groups.length, 0);
  assert.deepEqual(miss.visibleIndices, []);
  assert.equal(formatResultCount(0, flat.length, "not-a-real-component"), "No components match.");

  // Aliases stay plain and clean.
  for (const entry of flat) {
    for (const alias of entry.aliases ?? []) {
      assert.ok(alias.trim().length > 0, `${entry.id} has an empty alias`);
      assert.ok(!/[\u2014\u2013]|--/.test(alias), `${entry.id} alias contains an em/en dash`);
    }
  }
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
