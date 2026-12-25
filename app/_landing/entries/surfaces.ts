import type { ShowcaseGroup } from "./types";

export const surfacesGroup: ShowcaseGroup = {
  id: "surfaces",
  name: "Surfaces",
  tint: "#b9c9a8",
  entries: [
    {
      id: "fold-card",
      name: "Card",
      line: "Two sides of one sheet. It leans toward you; drag to turn it over.",
      fold: { kind: "turn", axis: "y", dir: -1 },
      load: () => import("../demos/card"),
    },
    {
      id: "fold-dialog",
      name: "Dialog",
      line: "A letter in thirds. It opens from the button and folds back into it.",
      fold: { kind: "envelope" },
      load: () => import("../demos/dialog"),
    },
    {
      id: "fold-drawer",
      name: "Drawer",
      line: "Four pleats. Press the row, or pull the edge down.",
      fold: { kind: "crease", angle: 180 },
      load: () => import("../demos/drawer"),
    },
    {
      id: "fold-toast",
      name: "Toast",
      line: "The sheet folds away in quarters. Undo opens it again.",
      fold: { kind: "crease", angle: -90 },
      load: () => import("../demos/toast"),
    },
  ],
};
