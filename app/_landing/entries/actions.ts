import ButtonDemo from "../demos/button";
import type { ShowcaseGroup } from "./types";

export const actionsGroup: ShowcaseGroup = {
  id: "actions",
  name: "Actions",
  tint: "#e6c88f",
  entries: [
    {
      id: "fold-button",
      name: "Button",
      line: "The corner follows your hand. Press, and the sheet turns over.",
      fold: { kind: "turn", axis: "x", dir: 1 },
      initial: ButtonDemo,
      load: () => Promise.resolve({ default: ButtonDemo }),
    },
    {
      id: "fold-menu",
      name: "Menu",
      line: "A folded strip that drops open one panel at a time.",
      fold: { kind: "slats", axis: "x", count: 4, order: "first", zigzag: true },
      load: () => import("../demos/menu"),
    },
    {
      id: "fold-tooltip",
      name: "Tooltip",
      line: "A paper tag stands up on the word it explains.",
      fold: { kind: "crease", angle: -40 },
      load: () => import("../demos/tooltip"),
    },
  ],
};
