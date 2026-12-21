import type { Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";

/** The Wada combination that colours the paper, as it goes into an export. */
export type Printed = { id: string; name: string };

type Source = { scene: Scene; theme: Printed };

/**
 * The config as pretty JSON: the Wada combination and the scene.
 * `scene.paper` and `scene.back` are the combination's two faces. The scene
 * validates as is.
 */
export function configJSON({ scene, theme }: Source) {
  return JSON.stringify({ theme: theme.id, scene }, null, 2);
}

/** The scene alone, ready for `OrigamiEngine.fromJSON`. */
export const sceneJSON = (scene: Scene) => JSON.stringify(scene, null, 2);

/**
 * A client component using the registry's `OrigamiText`, with the
 * combination's two faces set on the scene.
 */
export function reactSnippet({ scene, theme }: Source) {
  const { text, ...rest } = scene;
  const json = JSON.stringify(rest, null, 2);
  return `"use client";

import { OrigamiText } from "@/components/ui/origami-text";

// Wada No. ${theme.id}, ${theme.name}. The two faces are scene.paper and scene.back.
const scene = ${json};

export function Folded() {
  return <OrigamiText text=${JSON.stringify(text)} scene={scene} themed={false} />;
}
`;
}
