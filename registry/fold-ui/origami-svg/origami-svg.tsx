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
import {
  bindOrbit,
  lookAround,
  orbitProps,
} from "@/registry/fold-ui/lib/fold-ui/origami/orbit";
import { stepView, type FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { Surface } from "@/registry/fold-ui/lib/fold-ui/origami/table";
import { viewOf, type View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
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
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  /** Curve flattening tolerance & panel budget. */
  fidelity?: Omit<SvgOptions, "preserveColors">;
  /** Keep the SVG's own fill/stroke colours instead of the active palette. */
  preserveColors?: boolean;
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
  /** Where the paper is seen from, in degrees; straight above when left out. */
  view?: Partial<View>;
  /** Style and view at moments of the fold, blended in between like CSS keyframes. */
  steps?: readonly FoldStep[];
  /** Dragging looks around the paper instead of folding it; a tap still folds. */
  orbit?: boolean;
  /** The view after each change made by dragging or with the arrow keys. */
  onViewChange?: (view: View) => void;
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
  surface = "none",
  preset = "crisp",
  scene,
  themed = true,
  fidelity,
  preserveColors = false,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  view,
  steps,
  orbit = false,
  onViewChange,
  onReport,
  ...props
}: OrigamiSvgProps) {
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
        { startShape, morphMode, surface, fidelity: { tolerance, maxPanels }, preserveColors },
      ),
    [svg, startShape, morphMode, surface, tolerance, maxPanels, preserveColors, label],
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
  const stepsKey = JSON.stringify(steps ?? []);
  const stepList = React.useMemo(() => JSON.parse(stepsKey) as FoldStep[], [stepsKey]);
  const viewAt = React.useMemo(() => stepView(compiled, stepList), [compiled, stepList]);
  const value = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...JSON.parse(sceneKey), mode: "strip", morphMode }),
    [preset, sceneKey, morphMode],
  );

  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const engineRef = React.useRef<OrigamiChainEngine | null>(null);
  const introduced = React.useRef(false);
  const [formed, setFormed] = React.useState(true);
  const { tilt, turn } = viewOf(view);
  const [look] = React.useState(() => lookAround({ tilt, turn }));
  const viewChange = React.useRef(onViewChange);
  React.useEffect(() => {
    viewChange.current = onViewChange;
  });
  /** Draws the paper again from a new view; while it moves, its next frame does that. */
  const redraw = React.useCallback(() => {
    const e = engineRef.current;
    if (e && !e.animating) e.setProgress(e.progress);
  }, []);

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
    const draw = chainRenderer(el, compiled, activeScene, stepList);
    let shown = true;
    e.onFrame = (progress, fade) => {
      draw(progress, fade, look.home(), look.dragged());
      const next = progress >= 0.5;
      if (next !== shown) setFormed((shown = next));
    };

    const resize = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.round(width * devicePixelRatio);
      const h = Math.round(height * devicePixelRatio);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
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

    const touch = () => {
      introduced.current = true;
      intro?.disconnect();
    };
    el.addEventListener("pointerdown", touch);
    engineRef.current = e;

    return () => {
      el.removeEventListener("pointerdown", touch);
      intro?.disconnect();
      resize.disconnect();
      e.pause();
    };
  }, [compiled, value, stepList, look, themed, theme]);

  React.useEffect(() => {
    if (look.place({ tilt, turn })) redraw();
  }, [look, tilt, turn, redraw]);

  React.useEffect(() => {
    const el = canvasRef.current;
    const e = engineRef.current;
    if (!el || !e) return;
    if (!orbit) return e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
    return bindOrbit(el, {
      ...look.steer(
        (home) => viewAt(e.progress, home),
        (next) => {
          redraw();
          viewChange.current?.(next);
        },
      ),
      onTap: () => e.advance(),
    });
  }, [compiled, value, stepList, viewAt, look, themed, theme, orbit, redraw]);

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
        {...(orbit ? orbitProps(label) : { role: "img", "aria-label": label })}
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
