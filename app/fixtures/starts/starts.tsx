"use client";

import * as React from "react";
import { OrigamiChain } from "@/registry/fold-ui/origami-chain/origami-chain";
import { OrigamiSvg } from "@/registry/fold-ui/origami-svg/origami-svg";
import { useFold } from "@/registry/fold-ui/lib/fold-ui/origami/use-fold";
import { HEART, STAR, type Starts } from "@/lib/playground-canvas";
import { standardTarget, svgTarget, textTarget, type OrigamiTarget } from "@/registry/fold-ui/lib/fold-ui/origami/morph";

const scene = {
  paper: "#f5efe6",
  back: "#b83232",
  shading: 0.55,
  light: 35,
  ambient: 0.25,
  shadow: 0.45,
  lines: true,
  lineWidth: 1,
  overlay: false,
  angle: 80,
  thickness: 0.2,
  grain: 0.04,
  damping: 0.85,
  response: 0.45,
};

const chainTargets: OrigamiTarget[] = [
  standardTarget("square", "Square sheet"),
  svgTarget(HEART),
  textTarget("A", undefined, { perLetter: true }),
];

/** Exact export pattern for SVG + press (`useFold`, no autoplay/scroll). */
function SvgPress() {
  const { canvas } = useFold({
    targets: STAR,
    label: "Folded drawing",
    scene,
    themed: false,
  });
  return <canvas ref={canvas} className="block h-56 w-56 cursor-grab touch-pan-y select-none active:cursor-grabbing" />;
}

/** Exact export pattern for Chain + load (`useFold`, autoplay: true). */
function ChainLoad() {
  const { canvas } = useFold({
    targets: chainTargets,
    label: "Folded origami chain",
    scene,
    themed: false,
    autoplay: true,
  });
  return <canvas ref={canvas} className="block h-56 w-56 cursor-grab touch-pan-y select-none active:cursor-grabbing" />;
}

/** Reference flat sheet at progress 0 for pixel comparisons. */
function FlatReference() {
  const { canvas } = useFold({
    targets: STAR,
    label: "Flat reference",
    scene,
    themed: false,
    progress: 0,
  });
  return <canvas ref={canvas} className="block h-56 w-56" />;
}

/** Reference folded star at progress 1 for pixel comparisons. */
function FoldedReference() {
  const { canvas } = useFold({
    targets: STAR,
    label: "Folded reference",
    scene,
    themed: false,
    progress: 1,
  });
  return <canvas ref={canvas} className="block h-56 w-56" />;
}

export function StartsFixture({ mode }: { mode: Starts }) {
  if (mode === "press") {
    return (
      <main className="grid gap-8 p-8">
        <h1>Starts: press</h1>
        <div className="flex flex-wrap gap-8">
          <div data-test="svg-press">
            <SvgPress />
          </div>
          <div data-test="chain-press">
            <OrigamiChain targets={chainTargets} label="Folded origami chain" scene={scene} themed={false} canvasClassName="block h-56 w-56" />
          </div>
          <div data-test="ref-flat">
            <FlatReference />
          </div>
        </div>
      </main>
    );
  }

  if (mode === "load") {
    return (
      <main className="grid gap-8 p-8">
        <h1>Starts: load</h1>
        <div className="flex flex-wrap gap-8">
          <div data-test="svg-load">
            <OrigamiSvg svg={STAR} label="Folded drawing" scene={scene} themed={false} canvasClassName="block h-56 w-56" />
          </div>
          <div data-test="chain-load">
            <ChainLoad />
          </div>
          <div data-test="ref-flat">
            <FlatReference />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="grid gap-8 p-8">
      <h1>Starts: scroll</h1>
      <div className="flex gap-8">
        <div data-test="ref-flat">
          <FlatReference />
        </div>
        <div data-test="ref-folded">
          <FoldedReference />
        </div>
      </div>
      <div style={{ height: "120vh" }} />
      <div className="flex flex-wrap gap-8" data-test="scroll-stage">
        <div data-test="svg-scroll">
          <OrigamiSvg svg={STAR} label="Folded drawing" scene={scene} themed={false} scroll canvasClassName="block h-56 w-56" />
        </div>
        <div data-test="chain-scroll">
          <OrigamiChain targets={chainTargets} label="Folded origami chain" scene={scene} themed={false} scroll canvasClassName="block h-56 w-56" />
        </div>
      </div>
      <div style={{ height: "140vh" }} />
    </main>
  );
}
