"use client";

import * as React from "react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import type { DemoComponent, ShowcaseEntry, ShowcaseGroup } from "@/app/_landing/entries";
import type { Fold } from "@/registry/fold-ui/lib/fold-ui/fold-swap";
import { ShowcaseSection, useLandingDocument } from "@/app/_landing/showcase";

type FoldPreset = "turn" | "book" | "gate" | "slats" | "envelope" | "crease";

const FOLDS: Record<FoldPreset, Fold> = {
  turn: { kind: "turn", axis: "x", dir: 1 },
  book: { kind: "book", from: "left" },
  gate: { kind: "gate", axis: "y" },
  slats: { kind: "slats", axis: "x", count: 4, order: "first", zigzag: true },
  envelope: { kind: "envelope" },
  crease: { kind: "crease", angle: -40 },
};

type Spec = {
  name: string;
  fold: FoldPreset;
  line: string;
};

type GroupSpec = {
  id: string;
  name: string;
  tint: string;
  items: readonly Spec[];
};

const FIXTURE_SPECS: readonly GroupSpec[] = [
  {
    id: "actions",
    name: "Actions",
    tint: "#e6c88f",
    items: [
      { name: "Button", fold: "turn", line: "A corner peels up on hover and presses flat." },
      { name: "Menu", fold: "slats", line: "Actions stacked in an accordion under one trigger." },
      { name: "Tooltip", fold: "crease", line: "A short note hinged along the edge of a word." },
      { name: "Split Button", fold: "book", line: "Primary action on the left, hinged menu on the right." },
      { name: "Command Bar", fold: "slats", line: "A compact row of sheet actions for the current selection." },
      { name: "Copy Trigger", fold: "crease", line: "Copies a line of text and folds in a brief confirmation." },
      { name: "Action Group", fold: "gate", line: "Related buttons joined along a scored paper rule." },
      { name: "Icon Button", fold: "turn", line: "A square trigger whose corner lifts on focus or hover." },
      { name: "Context Menu", fold: "slats", line: "Unfolds at the pointer with keyboard navigation built in." },
      { name: "Dropdown", fold: "envelope", line: "A vertical strip of options that unfolds beneath its label." },
    ],
  },
  {
    id: "forms",
    name: "Forms",
    tint: "#a5c8d1",
    items: [
      { name: "Field", fold: "envelope", line: "A ruled line whose error message unfolds below the input." },
      { name: "Select", fold: "slats", line: "Choices folded inside a list that settles on selection." },
      { name: "Checkbox", fold: "crease", line: "A square corner that folds over when checked." },
      { name: "Switch", fold: "turn", line: "A two-sided flap that turns left or right." },
      { name: "Number", fold: "book", line: "Digits that turn over like leaves in a counter." },
      { name: "Calendar", fold: "book", line: "Month pages that turn along the left crease." },
      { name: "Date Range", fold: "gate", line: "Two adjacent months linked across one fold." },
      { name: "Combobox", fold: "slats", line: "Filterable choices unfolding cleanly beneath a typed field." },
      { name: "Radio Group", fold: "crease", line: "Exclusive options marked by a folded corner." },
      { name: "Slider", fold: "envelope", line: "A scored track with a paper tab that stops at each step." },
      { name: "File Drop", fold: "envelope", line: "An envelope pocket that opens when a file enters." },
      { name: "Color Picker", fold: "crease", line: "Paper swatches arranged on a fold-out palette card." },
    ],
  },
  {
    id: "surfaces",
    name: "Surfaces",
    tint: "#e3a79b",
    items: [
      { name: "Card", fold: "turn", line: "Two sides of one sheet, turned by clicking or keyboard." },
      { name: "Dialog", fold: "envelope", line: "A sealed note that opens to the middle of the screen." },
      { name: "Drawer", fold: "slats", line: "Extra rows tucked behind a single hinged crease." },
      { name: "Toast", fold: "crease", line: "A folded notice that lifts from the corner and dismisses flat." },
      { name: "Popover", fold: "envelope", line: "A small anchored sheet that hinges open beside its trigger." },
      { name: "Sheet", fold: "gate", line: "A side panel that unfolds from the edge of the viewport." },
      { name: "Banner", fold: "slats", line: "A full-width strip that drops down along a top crease." },
      { name: "Callout", fold: "crease", line: "A ruled paper inset with one tucked top corner." },
      { name: "Hover Card", fold: "envelope", line: "A preview card hinged to an inline reference." },
      { name: "Modal Stack", fold: "book", line: "Nested sheets that settle back in reverse order." },
    ],
  },
  {
    id: "navigation",
    name: "Navigation",
    tint: "#b8c7d9",
    items: [
      { name: "Tabs", fold: "gate", line: "Leaves turned in sequence along a shared horizontal seam." },
      { name: "Breadcrumb", fold: "crease", line: "A quiet trail of pages separated by angled creases." },
      { name: "Pagination", fold: "book", line: "Numbered leaves that turn forward and back." },
      { name: "Sidebar", fold: "gate", line: "A collapsible vertical index folded against the margin." },
      { name: "Stepper", fold: "slats", line: "Ordered stages that unfold as each step completes." },
      { name: "Menubar", fold: "slats", line: "Top-level commands with hinged drop-down menus." },
      { name: "Command Menu", fold: "envelope", line: "A keyboard palette that opens from the top crease." },
      { name: "Skip Link", fold: "crease", line: "A hidden sheet that unfolds into view on first Tab." },
      { name: "Scroll Rail", fold: "gate", line: "Section anchors aligned beside long reading flows." },
      { name: "Tree View", fold: "slats", line: "Nested folders whose branches hinge open in place." },
    ],
  },
  {
    id: "content",
    name: "Content",
    tint: "#bcd2c3",
    items: [
      { name: "Accordion", fold: "slats", line: "Questions stacked in pleats that open one at a time." },
      { name: "Progress", fold: "gate", line: "A strip of paper that unfolds to show work completed." },
      { name: "Badge", fold: "crease", line: "A short square label pinned to the corner of a heading." },
      { name: "Table", fold: "slats", line: "Ruled rows with expandable detail folds." },
      { name: "Data Grid", fold: "gate", line: "Sortable columns printed cleanly on paper grid lines." },
      { name: "Timeline", fold: "slats", line: "Dated entries folded along a vertical spine." },
      { name: "Avatar", fold: "crease", line: "A square monogram stamped in ink on tinted washi." },
      { name: "Code Block", fold: "book", line: "Monospace lines paired with a corner copy trigger." },
      { name: "Stat Card", fold: "book", line: "A single figure with notes printed on the reverse side." },
      { name: "Tag List", fold: "crease", line: "Compact topic slips wrapped neatly without crowding." },
    ],
  },
  {
    id: "feedback",
    name: "Feedback",
    tint: "#dfc5b3",
    items: [
      { name: "Alert", fold: "envelope", line: "A plain status strip that opens smoothly on demand." },
      { name: "Skeleton", fold: "gate", line: "Quiet paper blocks reserving space before content settles." },
      { name: "Meter", fold: "gate", line: "A scored bar showing a measured share of capacity." },
      { name: "Empty State", fold: "envelope", line: "Clear plain text with one direct recovery action." },
      { name: "Status Dot", fold: "crease", line: "A square ink mark paired with a readable label." },
      { name: "Spinner", fold: "crease", line: "A folded square turning cleanly on opacity and transform." },
      { name: "Live Region", fold: "envelope", line: "Spoken updates paired with subtle paper confirmation." },
      { name: "Inline Note", fold: "slats", line: "Contextual guidance that unfolds beneath a setting." },
      { name: "Confirm Bar", fold: "slats", line: "A two-button confirmation strip hinged at the foot." },
      { name: "Quota Bar", fold: "gate", line: "Segmented paper squares showing remaining allowance." },
    ],
  },
  {
    id: "origami",
    name: "Origami",
    tint: "#cfc6dc",
    items: [
      { name: "Text", fold: "envelope", line: "A single word folded directly into a sheet of paper." },
      { name: "Figure", fold: "crease", line: "A crease pattern folded in real time on a canvas." },
      { name: "Pleat Wall", fold: "slats", line: "Parallel valleys and mountains reacting to scroll position." },
      { name: "Crane Fold", fold: "crease", line: "A multi-step bird base stepped cleanly from flat paper." },
      { name: "Ribbon", fold: "gate", line: "A folded strip connecting two sections across a seam." },
      { name: "Envelope", fold: "envelope", line: "Four triangular flaps meeting cleanly at a center seal." },
      { name: "Fan Sheet", fold: "slats", line: "Radial creases opening outward from a pinned base." },
      { name: "Corner Peel", fold: "turn", line: "A single interactive corner exposing the paper backing." },
    ],
  },
];

function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function makeFixtureDemo(name: string, groupName: string, line: string): DemoComponent {
  return function FixtureDemo() {
    const [count, setCount] = React.useState(0);
    return (
      <div
        style={{
          display: "grid",
          gap: "1rem",
          justifyItems: "center",
          textAlign: "center",
          maxWidth: "22rem",
        }}
      >
        <p style={{ fontSize: "0.8125rem", color: "var(--ink-2)" }}>{groupName}</p>
        <p className="d-m" style={{ fontSize: "2rem", lineHeight: 1.15 }}>
          {name}
        </p>
        <p style={{ fontSize: "0.9375rem", color: "var(--ink-2)" }}>{line}</p>
        <FoldButton
          variant="primary"
          size="md"
          onClick={() => setCount((c) => c + 1)}
        >
          {count === 0 ? `Try ${name}` : `${name} pressed ${count}`}
        </FoldButton>
      </div>
    );
  };
}

let loadedLazyCount = 0;

function buildFixtureGroups(): readonly ShowcaseGroup[] {
  let globalIndex = 0;
  return FIXTURE_SPECS.map((group) => {
    const entries: ShowcaseEntry[] = group.items.map((item) => {
      const idx = globalIndex++;
      const id = `fixture-${slugOf(item.name)}`;
      const demo = makeFixtureDemo(item.name, group.name, item.line);
      if (idx === 0) {
        return {
          id,
          name: item.name,
          fold: FOLDS[item.fold],
          line: item.line,
          initial: demo,
          load: async () => ({ default: demo }),
        };
      }
      return {
        id,
        name: item.name,
        fold: FOLDS[item.fold],
        line: item.line,
        load: async () => {
          loadedLazyCount += 1;
          if (typeof document !== "undefined") {
            document.documentElement.dataset.fixtureLazyLoads = String(loadedLazyCount);
          }
          return { default: demo };
        },
      };
    });

    return {
      id: group.id,
      name: group.name,
      tint: group.tint,
      entries,
    };
  });
}

export const FIXTURE_GROUPS: readonly ShowcaseGroup[] = buildFixtureGroups();

export function ComponentsIndexFixture() {
  useLandingDocument();
  return (
    <div className="d d-landing" data-fixture="components-index-70">
      <main id="top">
        <ShowcaseSection groups={FIXTURE_GROUPS} showCommand={false} />
      </main>
    </div>
  );
}
