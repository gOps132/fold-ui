import type { ShowcaseGroup } from "./types";

export const formsGroup: ShowcaseGroup = {
  id: "forms",
  name: "Forms",
  tint: "#a5c8d1",
  entries: [
    {
      id: "fold-field",
      name: "Field",
      line: "The end flap folds over as the address comes right.",
      fold: { kind: "gate", axis: "x" },
      load: () => import("../demos/field"),
    },
    {
      id: "fold-select",
      name: "Select",
      line: "The list opens above and below what you already chose.",
      fold: { kind: "slats", axis: "x", count: 5, order: "center" },
      load: () => import("../demos/select"),
    },
    {
      id: "fold-checkbox",
      name: "Checkbox",
      line: "Four corners fold to the middle, and the red side shows.",
      fold: { kind: "crease", angle: 140 },
      load: () => import("../demos/checkbox"),
    },
    {
      id: "fold-switch",
      name: "Switch",
      line: "One flap, two sides. Press it, or drag it across.",
      fold: { kind: "book", from: "left" },
      load: () => import("../demos/switch"),
    },
    {
      id: "fold-number",
      name: "Number",
      line: "Reach for plus and the next number shows under the flap.",
      fold: { kind: "book", from: "top" },
      load: () => import("../demos/number"),
    },
    {
      id: "fold-calendar",
      name: "Calendar",
      line: "The corner lifts to show next month. Press to turn the page.",
      fold: { kind: "book", from: "bottom" },
      load: () => import("../demos/calendar"),
    },
  ],
};
