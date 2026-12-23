"use client";

import * as React from "react";
import { OrigamiChain } from "@/registry/fold-ui/origami-chain/origami-chain";
import {
  standardTarget,
  textTarget,
  type OrigamiTarget,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { buildFigureCssVars, type FigureStyleConfig } from "./style-snippet";

/**
 * Stable module-level target pair so changing CSS variables or viewing angles
 * repaints the existing solved geometry immediately without re-solving.
 * `preserveColors: false` allows `--fold-face` and `--fold-back` to dye the
 * folded heart paper directly.
 */
const SQUARE = standardTarget("square");
const DYED_HEART = textTarget("❤️", "Heart", { preserveColors: false });
const TARGETS: readonly OrigamiTarget[] = [SQUARE, DYED_HEART];

export type MomentStyleFigureProps = {
  config: FigureStyleConfig;
};

export function MomentStyleFigure({ config }: MomentStyleFigureProps) {
  const cssVars = React.useMemo(() => buildFigureCssVars(config), [config]);
  const scene = React.useMemo(
    () => ({
      paper: cssVars["--fold-face"],
      back: cssVars["--fold-back"],
      shading: Number(cssVars["--fold-shading"]),
      grain: Number(cssVars["--fold-grain"]),
      lines: config.lines,
    }),
    [cssVars, config.lines],
  );
  const view = React.useMemo(
    () => ({ tilt: config.tilt, turn: config.turn }),
    [config.tilt, config.turn],
  );

  return (
    <div
      data-testid="moment-5-figure-scope"
      data-style-face={cssVars["--fold-face"]}
      data-style-back={cssVars["--fold-back"]}
      data-style-shading={cssVars["--fold-shading"]}
      data-style-grain={cssVars["--fold-grain"]}
      data-style-lines={cssVars["--fold-lines"]}
      data-style-tilt={String(config.tilt)}
      data-style-turn={String(config.turn)}
      style={cssVars as React.CSSProperties}
      className="flex h-full w-full items-center justify-center overflow-hidden"
    >
      <OrigamiChain
        data-testid="moment-5-chain"
        targets={TARGETS}
        startShape="square"
        morphMode="fold"
        surface="none"
        preserveColors={false}
        themed
        scene={scene}
        progress={1}
        view={view}
        caption={null}
        label="Styled folded heart"
        className="h-[164%] w-[164%] shrink-0"
        canvasClassName="block h-full w-full"
      />
    </div>
  );
}
