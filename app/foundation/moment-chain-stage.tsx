"use client";

import * as React from "react";
import { OrigamiChain } from "@/registry/fold-ui/origami-chain/origami-chain";
import { standardTarget, textTarget, type OrigamiTarget } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { chainLater } from "@/registry/fold-ui/lib/fold-ui/origami/solver";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";

const SQUARE = standardTarget("square");

/**
 * Targets folded from one uncut square sheet in order of appearance:
 * plain square -> fox emoji -> short word -> blossom emoji -> plain square.
 */
const SEQUENCE: readonly { label: string; target: OrigamiTarget }[] = [
  { label: "fox", target: textTarget("🦊") },
  { label: "word-HI", target: textTarget("HI") },
  { label: "onigiri", target: textTarget("🍙") },
];

const CHAIN_OPTIONS = {
  startShape: "square" as const,
  morphMode: "fold" as const,
  surface: "table" as const,
  preserveColors: true,
};

/**
 * Tilted table camera through the middle steps so accordion pleats and turns
 * reveal both front and back paper colours and the strip stays angled and
 * legible rather than collapsing edge-on.
 */
const TABLE_STEPS: readonly FoldStep[] = [
  { at: "sheet", view: { tilt: 44, turn: -28 } },
  { at: "strip", view: { tilt: 48, turn: -30 }, scene: { thickness: 0.85, shadow: 0.52 } },
  { at: "figure", view: { tilt: 8, turn: -4 }, scene: { thickness: 0.35, shadow: 0.38 } },
];

export type MomentChainStageProps = {
  grain: number;
  onSolvedCountChange: (count: number) => void;
};

export function MomentChainStage({
  grain,
  onSolvedCountChange,
}: MomentChainStageProps) {
  const [solvedCount, setSolvedCount] = React.useState(0);

  // Solve each non-square target off the main thread strictly in order of
  // appearance, upgrading the chain progressively while keeping the plain
  // sheet visible until ready.
  React.useEffect(() => {
    let cancelled = false;
    let activeCancel: (() => void) | undefined;

    const run = async () => {
      for (let i = 0; i < SEQUENCE.length; i++) {
        if (cancelled) return;
        const item = SEQUENCE[i];
        const startMark = `fold-solve-start:${item.label}`;
        performance.mark(startMark);

        await new Promise<void>((resolve) => {
          activeCancel = chainLater([SQUARE, item.target], CHAIN_OPTIONS, () => {
            resolve();
          });
        });
        activeCancel = undefined;
        if (cancelled) return;

        try {
          performance.measure(`fold-solve:${item.label}`, startMark);
        } catch {
          // Ignore if performance marks were cleared.
        }
        const nextCount = i + 1;
        setSolvedCount(nextCount);
        onSolvedCountChange(nextCount);
      }
    };

    void run();
    return () => {
      cancelled = true;
      activeCancel?.();
    };
  }, [onSolvedCountChange]);

  const targets = React.useMemo<readonly OrigamiTarget[]>(() => {
    return [
      SQUARE,
      solvedCount >= 1 ? SEQUENCE[0].target : SQUARE,
      solvedCount >= 2 ? SEQUENCE[1].target : SQUARE,
      solvedCount >= 3 ? SEQUENCE[2].target : SQUARE,
      SQUARE,
    ];
  }, [solvedCount]);

  const scene = React.useMemo(
    () => ({
      shading: 0.56,
      shadow: 0.42,
      ambient: 0.58,
      light: 320,
      lines: true,
      grain: Math.min(0.18, grain * 0.14),
    }),
    [grain],
  );

  return (
    <OrigamiChain
      targets={targets}
      startShape="square"
      morphMode="fold"
      surface="table"
      preserveColors
      themed
      scene={scene}
      steps={TABLE_STEPS}
      view={{ tilt: 20, turn: -10 }}
      scroll='[data-testid="moment-2-track"]'
      caption={null}
      label="One uncut sheet folding from square to fox, word, onigiri, and back to square as you scroll"
      className="h-full w-full"
      canvasClassName="block h-full w-full"
    />
  );
}
