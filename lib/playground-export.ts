import type { Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { SvgOptions } from "@/registry/fold-ui/lib/fold-ui/origami/svg";

const DEFAULT_TOLERANCE = 0.0025;
const DEFAULT_MAX_PANELS = 180;

/** The Wada combination that colours the paper, as it goes into an export. */
export type Printed = { id: string; name: string };

type Source = { scene: Scene; theme: Printed; svg?: string; svgOptions?: SvgOptions };

/** The scene without the fields the source supplies: text for words, mode for SVG. */
function parts({ scene, svg }: Pick<Source, "scene" | "svg">) {
  const { text, ...rest } = scene;
  if (!svg) return { text, rest };
  const strip: Partial<Scene> = { ...rest };
  delete strip.mode;
  return { text: undefined, rest: strip };
}

function customFidelity(opts?: SvgOptions) {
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
 * shape, the SVG markup. `scene.paper` and `scene.back` are the combination's
 * two faces. For words the scene validates as is.
 */
export function configJSON({ scene, theme, svg, svgOptions }: Source) {
  const { text, rest } = parts({ scene, svg });
  const fidelity = svg ? customFidelity(svgOptions) : undefined;
  const preserveColors = svg && svgOptions?.preserveColors ? true : undefined;
  return JSON.stringify(
    {
      theme: theme.id,
      ...(svg ? { svg } : {}),
      ...(fidelity ? { fidelity } : {}),
      ...(preserveColors ? { preserveColors } : {}),
      scene: svg ? rest : { ...rest, text },
    },
    null,
    2,
  );
}

/** The scene alone, ready for `OrigamiEngine.fromJSON`. */
export const sceneJSON = (scene: Scene) => JSON.stringify(scene, null, 2);

/**
 * A client component using the registry's `OrigamiText` or `OrigamiSvg`,
 * with the combination's two faces set on the scene.
 */
export function reactSnippet({ scene, theme, svg, svgOptions }: Source) {
  const { text, rest } = parts({ scene, svg });
  const json = JSON.stringify(rest, null, 2);
  const name = svg ? "OrigamiSvg" : "OrigamiText";
  const file = svg ? "origami-svg" : "origami-text";
  const fidelity = svg ? customFidelity(svgOptions) : undefined;
  const extraProps = [
    fidelity ? ` fidelity={${JSON.stringify(fidelity)}}` : "",
    svg && svgOptions?.preserveColors ? " preserveColors" : "",
  ].join("");
  const use = svg
    ? `<OrigamiSvg svg={svg} label="Folded drawing" scene={scene} themed={false}${extraProps} />`
    : `<OrigamiText text=${JSON.stringify(text)} scene={scene} themed={false} />`;
  return `"use client";

import { ${name} } from "@/components/ui/${file}";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
${svg ? `const svg = ${JSON.stringify(svg)};\n\n` : ""}const scene = ${json};

export function Folded() {
  return ${use};
}
`;
}
