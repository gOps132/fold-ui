import type { Scene } from "./engine";

/** The scene as pretty JSON, ready to paste into `OrigamiEngine.fromJSON`. */
export const sceneJSON = (scene: Scene) => JSON.stringify(scene, null, 2);

/**
 * A client component that draws `scene` on a canvas: DPR-sharp resizing,
 * drag and flick, and a first unfold. Paste it next to lib/origami.
 */
export function reactSnippet(scene: Scene) {
  const json = JSON.stringify(scene, null, 2).replace(/\n/g, "\n  ");
  return `"use client";

import { useEffect, useRef } from "react";
import { OrigamiEngine, type Scene } from "@/lib/origami/engine";
import { renderer } from "@/lib/origami/canvas";

const scene: Scene = ${json};

export function OrigamiText() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current!;
    const engine = new OrigamiEngine(scene);
    engine.onFrame = renderer(el, engine.glyphs, scene);

    const resize = new ResizeObserver(() => {
      el.width = Math.round(el.clientWidth * devicePixelRatio);
      el.height = Math.round(el.clientHeight * devicePixelRatio);
      engine.setProgress(engine.progress);
    });
    resize.observe(el);

    const unbind = engine.bind(el); // drag or flick to fold, tap to toggle
    engine.seek(0);
    engine.play();

    return () => {
      unbind();
      resize.disconnect();
      engine.pause();
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={${JSON.stringify(scene.text)}}
      className="h-64 w-full cursor-grab touch-pan-y select-none"
    />
  );
}
`;
}
