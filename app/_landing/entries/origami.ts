import * as React from "react";
import type { DemoProps, ShowcaseGroup } from "./types";

export const origamiGroup: ShowcaseGroup = {
  id: "origami",
  name: "Origami",
  tint: "#a5c8d1",
  entries: [
    {
      id: "origami-text",
      name: "Text",
      aliases: ["word", "letters", "folded text", "heading"],
      line: "Any word, each letter folded from strips of paper. Try yours.",
      fold: { kind: "gate", axis: "y" },
      load: () =>
        import("../demos/text").then(({ default: TextDemo }) => ({
          default: function TextStage({ side, settled }: DemoProps) {
            return React.createElement(
              "div",
              {
                className: "w-full",
                style:
                  side === "back"
                    ? ({ "--fold-back": "#fbfbf9" } as React.CSSProperties)
                    : undefined,
              },
              React.createElement(TextDemo, { ready: settled }),
            );
          },
        })),
    },
    {
      id: "origami-figure",
      name: "Figure",
      aliases: ["svg", "shape", "illustration", "icon", "drawing"],
      line: "Any drawing, folded from one uncut sheet.",
      fold: { kind: "tiles", cols: 4, rows: 3 },
      load: () =>
        import("../demos/figure").then(({ default: FigureDemo }) => ({
          default: function FigureStage({ side, settled }: DemoProps) {
            return React.createElement(FigureDemo, {
              ready: settled,
              back: side === "back" ? "#fbfbf9" : "#a5c8d1",
            });
          },
        })),
    },
  ],
};
