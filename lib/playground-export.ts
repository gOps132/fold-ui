import type { MorphMode, Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { OrigamiTarget, StandardShapeId } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import type { Surface } from "@/registry/fold-ui/lib/fold-ui/origami/table";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { SvgOptions } from "@/registry/fold-ui/lib/fold-ui/origami/svg";

const DEFAULT_TOLERANCE = 0.0025;
const DEFAULT_MAX_PANELS = 180;

/** The Wada combination that colours the paper, as it goes into an export. */
export type Printed = { id: string; name: string };

type Source = {
  scene: Scene;
  theme: Printed;
  svg?: string;
  svgOptions?: SvgOptions;
  startShape?: StandardShapeId;
  morphMode?: MorphMode;
  surface?: Surface;
  chain?: readonly OrigamiTarget[];
  view?: View;
  orbit?: boolean;
  steps?: readonly FoldStep[];
  autoplay?: boolean;
  scroll?: boolean;
};

/** The scene without what the source supplies: text for words; mode and font for SVG/chain. */
function parts({ scene, svg, chain }: Pick<Source, "scene" | "svg" | "chain">) {
  const { text, ...rest } = scene;
  if (!svg && !chain) return { text, rest };
  const strip: Partial<Scene> = { ...rest };
  delete strip.mode;
  delete strip.font;
  return { text: undefined, rest: strip };
}

/** The view in whole degrees, or nothing when it is straight above. */
function customView(view?: View) {
  const [tilt, turn] = [Math.round(view?.tilt ?? 0), Math.round(view?.turn ?? 0)];
  return tilt || turn ? { tilt, turn } : undefined;
}

/** The fidelity settings that differ from the defaults, or nothing. */
export function customFidelity(opts?: SvgOptions) {
  if (!opts) return undefined;
  const out: Omit<SvgOptions, "preserveColors"> = {};
  if (opts.tolerance !== undefined && opts.tolerance !== DEFAULT_TOLERANCE) {
    out.tolerance = opts.tolerance;
  }
  if (opts.maxPanels !== undefined && opts.maxPanels !== DEFAULT_MAX_PANELS) {
    out.maxPanels = opts.maxPanels;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * The config as pretty JSON: the Wada combination, the scene and, for a
 * shape or chain, the SVG markup / targets and morph options.
 */
export function configJSON({ scene, theme, svg, svgOptions, startShape, morphMode, surface, chain, view, orbit, steps, autoplay, scroll }: Source) {
  const seen = customView(view);
  const { text, rest } = parts({ scene, svg, chain });
  const fidelity = svg || chain ? customFidelity(svgOptions) : undefined;
  const preserveColors = (svg || chain) && svgOptions?.preserveColors ? true : undefined;
  return JSON.stringify(
    {
      theme: theme.id,
      ...(chain ? { targets: chain } : {}),
      ...(svg && !chain ? { svg } : {}),
      ...(startShape ? { startShape } : {}),
      ...(morphMode && morphMode !== "fold" ? { morphMode } : {}),
      ...(surface && surface !== "none" ? { surface } : {}),
      ...(fidelity ? { fidelity } : {}),
      ...(preserveColors ? { preserveColors } : {}),
      ...(seen ? { view: seen } : {}),
      ...(orbit ? { orbit } : {}),
      ...(steps?.length ? { steps } : {}),
      ...(autoplay ? { autoplay } : {}),
      ...(scroll ? { scroll } : {}),
      scene: svg || chain ? rest : { ...rest, text },
    },
    null,
    2,
  );
}

/** The scene alone, ready for `OrigamiEngine.fromJSON`. */
export const sceneJSON = (scene: Scene) => JSON.stringify(scene, null, 2);

/**
 * A client component using `OrigamiText`, `OrigamiSvg`, or `OrigamiChain`,
 * with the combination's two faces set on the scene.
 */
export function reactSnippet({ scene, theme, svg, svgOptions, startShape, morphMode, surface, chain, view, orbit, steps, autoplay, scroll }: Source) {
  const seen = customView(view);
  const { text, rest } = parts({ scene, svg, chain });
  const json = JSON.stringify(rest, null, 2);
  const fidelity = svg || chain ? customFidelity(svgOptions) : undefined;
  const extraProps = [
    startShape && startShape !== "square" ? ` startShape=${JSON.stringify(startShape)}` : "",
    morphMode && morphMode !== "fold" ? ` morphMode=${JSON.stringify(morphMode)}` : "",
    surface && surface !== "none" ? ` surface=${JSON.stringify(surface)}` : "",
    fidelity ? ` fidelity={${JSON.stringify(fidelity)}}` : "",
    (svg || chain) && svgOptions?.preserveColors ? " preserveColors" : "",
    seen ? ` view={${JSON.stringify(seen)}}` : "",
    orbit ? " orbit" : "",
    steps?.length ? ` steps={${JSON.stringify(steps)}}` : "",
    scroll ? " scroll" : "",
  ].join("");

  const foldEntries = [
    startShape && startShape !== "square" ? `    startShape: ${JSON.stringify(startShape)},` : "",
    morphMode && morphMode !== "fold" ? `    morphMode: ${JSON.stringify(morphMode)},` : "",
    surface && surface !== "none" ? `    surface: ${JSON.stringify(surface)},` : "",
    fidelity ? `    fidelity: ${JSON.stringify(fidelity)},` : "",
    (svg || chain) && svgOptions?.preserveColors ? "    preserveColors: true," : "",
    seen ? `    view: ${JSON.stringify(seen)},` : "",
    orbit ? "    orbit: true," : "",
    steps?.length ? `    steps: ${JSON.stringify(steps)},` : "",
    autoplay ? "    autoplay: true," : "",
  ].filter(Boolean);
  const extraFields = foldEntries.length ? `\n${foldEntries.join("\n")}` : "";

  if (chain) {
    if (autoplay && !scroll) {
      return `"use client";

import { useFold } from "@/lib/fold-ui/origami/use-fold";
import type { OrigamiTarget } from "@/lib/fold-ui/origami/morph";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
const targets: OrigamiTarget[] = ${JSON.stringify(chain, null, 2)};

const scene = ${json};

export function Folded() {
  const { canvas } = useFold({
    targets,
    label: "Folded origami chain",
    scene,
    themed: false,${extraFields}
  });
  return <canvas ref={canvas} className="block h-56 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" />;
}
`;
    }
    return `"use client";

import { OrigamiChain } from "@/components/ui/origami-chain";
import type { OrigamiTarget } from "@/lib/fold-ui/origami/morph";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
const targets: OrigamiTarget[] = ${JSON.stringify(chain, null, 2)};

const scene = ${json};

export function Folded() {
  return <OrigamiChain targets={targets} label="Folded origami chain" scene={scene} themed={false}${extraProps} />;
}
`;
  }

  if (svg && autoplay === false && !scroll) {
    return `"use client";

import { useFold } from "@/lib/fold-ui/origami/use-fold";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
const svg = ${JSON.stringify(svg)};

const scene = ${json};

export function Folded() {
  const { canvas } = useFold({
    targets: svg,
    label: "Folded drawing",
    scene,
    themed: false,${extraFields}
  });
  return <canvas ref={canvas} className="block h-56 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" />;
}
`;
  }

  const name = svg ? "OrigamiSvg" : "OrigamiText";
  const file = svg ? "origami-svg" : "origami-text";
  const use = svg
    ? `<OrigamiSvg svg={svg} label="Folded drawing" scene={scene} themed={false}${extraProps} />`
    : `<OrigamiText text={${JSON.stringify(text)}} scene={scene} themed={false} />`;
  return `"use client";

import { ${name} } from "@/components/ui/${file}";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
${svg ? `const svg = ${JSON.stringify(svg)};\n\n` : ""}const scene = ${json};

export function Folded() {
  return ${use};
}
`;
}
