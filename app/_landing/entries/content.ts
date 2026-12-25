import type { ShowcaseGroup } from "./types";

export const contentGroup: ShowcaseGroup = {
  id: "content",
  name: "Content",
  tint: "#e3bfb2",
  entries: [
    {
      id: "fold-tabs",
      name: "Tabs",
      line: "Each tab turns the page. Move across the paper to bend it.",
      fold: { kind: "book", from: "right" },
      load: () => import("../demos/tabs"),
    },
    {
      id: "fold-accordion",
      name: "Accordion",
      line: "Each answer is pleated under its question.",
      fold: { kind: "slats", axis: "y", count: 6, order: "center", zigzag: true },
      load: () => import("../demos/accordion"),
    },
    {
      id: "fold-progress",
      name: "Progress",
      line: "A pleated strip that opens as the work gets done.",
      fold: { kind: "slats", axis: "y", count: 9, order: "first" },
      load: () => import("../demos/progress"),
    },
  ],
};
