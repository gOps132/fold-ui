"use client";

import * as React from "react";
import {
  OrigamiChainEngine,
  chainRenderer,
  compileChain,
} from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { presets, type MorphMode, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import {
  standardTarget,
  svgTarget,
  type StandardShapeId,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import {
  foldSvg,
  type SvgOptions,
  type SvgReport,
} from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import { themePaper } from "@/registry/fold-ui/lib/fold-ui/paper";

export type OrigamiSvgProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** SVG markup. Paths, basic shapes, transforms and holes are folded. */
  svg: string;
  /** Accessible name for the drawing. */
  label: string;
  /** Shared standard start shape at progress 0 ("square", "strip", "diamond", or custom). */
  startShape?: StandardShapeId;
  /** "fold" conserves paper area via 3D creases; "cut" allows edge cuts (default "fold"). */
  morphMode?: MorphMode;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  /** Curve flattening tolerance & panel budget. */
  fidelity?: Omit<SvgOptions, "preserveColors">;
  /** Keep the SVG's own fill/stroke colours instead of the active palette. */
  preserveColors?: boolean;
  /** Accepted for API parity with OrigamiText; the chain renderer draws plain paper for now. */
  texture?: boolean | string;
  /** Share of the canvas the drawing fills, 0 to 1. Accepted for API parity with OrigamiText. */
  fill?: number;
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
  /** What was read, simplified or ignored; `fallback` is set if nothing could fold. */
  onReport?: (report: SvgReport) => void;
};

function subscribeTheme(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * An SVG folded out of a standard start shape (a flat square sheet or letter
 * strip at progress 0, identical across all targets) into the SVG silhouette
 * at progress 1. Bad input never throws: it simplifies or falls back cleanly,
 * and `onReport` reports everything honestly.
 */
export function OrigamiSvg({
  svg,
  label,
  startShape = "square",
  morphMode = "fold",
  preset = "crisp",
  scene,
  themed = true,
  fidelity,
  preserveColors = false,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  onReport,
  texture,
  fill,
  ...props
}: OrigamiSvgProps) {
  void texture;
  void fill;
  const tolerance = fidelity?.tolerance;
  const maxPanels = fidelity?.maxPanels;
  const folded = React.useMemo(
    () => foldSvg(svg, { tolerance, maxPanels, preserveColors }),
    [svg, tolerance, maxPanels, preserveColors],
  );
  const compiled = React.useMemo(
    () =>
      compileChain(
        [
          standardTarget(startShape),
          svgTarget(svg, { tolerance, maxPanels, preserveColors }, label),
        ],
        { startShape, morphMode, fidelity: { tolerance, maxPanels }, preserveColors },
      ),
    [svg, startShape, morphMode, tolerance, maxPanels, preserveColors, label],
  );

  const report = React.useRef(onReport);
  React.useEffect(() => {
    report.current = onReport;
  });
  React.useEffect(() => {
    const mergedWarnings = [...new Set([...folded.report.warnings, ...compiled.report.warnings])];
    report.current?.({ ...folded.report, warnings: mergedWarnings });
  }, [folded, compiled]);

  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () => (themed ? document.documentElement.dataset.theme ?? "" : ""),
    () => "",
  );
  const sceneKey = JSON.stringify(scene ?? {});
  const value = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...JSON.parse(sceneKey), mode: "strip", morphMode }),
    [preset, sceneKey, morphMode],
  );

  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const engineRef = React.useRef<OrigamiChainEngine | null>(null);
  const introduced = React.useRef(false);
  const [formed, setFormed] = React.useState(true);

  React.useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const previous = engineRef.current?.progress;
    let activeScene = value;
    if (themed) {
      const { face, back } = themePaper(el);
      activeScene = { ...value, paper: face, back };
    }
    const e = new OrigamiChainEngine(compiled.maxProgress, {
      damping: activeScene.damping,
      response: activeScene.response,
    });
    const draw = chainRenderer(el, compiled, activeScene);
    let shown = true;
    e.onFrame = (progress, fade) => {
      draw(progress, fade);
      const next = progress >= 0.5;
      if (next !== shown) setFormed((shown = next));
    };

    const fit = () => {
      // Layout size, not the bounding box: an unfolding parent rotates the box.
      const w = Math.round(el.clientWidth * devicePixelRatio);
      const h = Math.round(el.clientHeight * devicePixelRatio);
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
    };
    fit();
    const resize = new ResizeObserver(() => {
      fit();
      if (!e.animating) e.setProgress(e.progress);
    });
    resize.observe(el);

    let intro: IntersectionObserver | undefined;
    if (introduced.current) {
      e.seek(previous ?? 1);
    } else {
      e.seek(0);
      intro = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          introduced.current = true;
          intro?.disconnect();
          if (e.progress === 0 && !e.animating) e.play();
        },
        { threshold: 0.6 },
      );
      intro.observe(el);
    }

    const unbind = e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
    const touch = () => {
      introduced.current = true;
      intro?.disconnect();
    };
    el.addEventListener("pointerdown", touch);
    engineRef.current = e;

    return () => {
      el.removeEventListener("pointerdown", touch);
      unbind();
      intro?.disconnect();
      resize.disconnect();
      e.pause();
    };
  }, [compiled, value, themed, theme]);

  const toggle = React.useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    introduced.current = true;
    const heading = e.animating && e.velocity !== 0 ? e.velocity > 0 : e.progress >= 0.5;
    e.animateTo(heading ? 0 : 1);
  }, []);

  return (
    <figure data-slot="origami-svg" className={className} {...props}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={
          canvasClassName ??
          "block h-56 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        }
      />
      {caption !== null && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {caption}
          <button
            type="button"
            onClick={toggle}
            data-slot="origami-svg-toggle"
            className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
          >
            {formed ? "Unfold" : "Fold"}
          </button>
        </figcaption>
      )}
    </figure>
  );
}
