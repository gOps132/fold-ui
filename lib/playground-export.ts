import type { Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";

/** The Wada combination that colours the paper, as it goes into an export. */
export type Printed = { id: string; name: string; textile?: string };

type Source = {
  scene: Scene;
  theme: Printed;
  svg?: string;
  /** The cloth printed on the paper, or false for plain paper. Words only. */
  texture?: string | false;
};

/** The scene without the fields the source supplies: text for words, mode for SVG. */
function parts({ scene, svg }: Pick<Source, "scene" | "svg">) {
  const { text, ...rest } = scene;
  if (!svg) return { text, rest };
  const strip: Partial<Scene> = { ...rest };
  delete strip.mode;
  return { text: undefined, rest: strip };
}

/**
 * The config as pretty JSON: the Wada combination, the scene and, for a
 * shape, the SVG markup. `scene.paper` and `scene.back` are the combination's
 * two faces. For words the scene validates as is.
 */
export function configJSON({ scene, theme, svg }: Source) {
  const { text, rest } = parts({ scene, svg });
  return JSON.stringify(
    { theme: theme.id, ...(svg ? { svg } : {}), scene: svg ? rest : { ...rest, text } },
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
export function reactSnippet({ scene, theme, svg, texture }: Source) {
  const { text, rest } = parts({ scene, svg });
  const json = JSON.stringify(rest, null, 2);
  const name = svg ? "OrigamiSvg" : "OrigamiText";
  const file = svg ? "origami-svg" : "origami-text";
  const use = svg
    ? `<OrigamiSvg svg={svg} label="Folded drawing" scene={scene} themed={false} />`
    : `<OrigamiText text=${JSON.stringify(text)} scene={scene} themed={false}${texture === undefined ? "" : texture ? ` texture="${texture}"` : " texture={false}"} />`;
  return `"use client";

import { ${name} } from "@/components/ui/${file}";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
${svg ? `const svg = ${JSON.stringify(svg)};\n\n` : ""}const scene = ${json};

export function Folded() {
  return ${use};
}
`;
}
