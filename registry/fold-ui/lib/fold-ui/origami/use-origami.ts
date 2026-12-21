"use client";

import * as React from "react";
import { OrigamiEngine, type Scene } from "./engine";
import { renderer } from "./canvas";
import { isTextile, printed, type Textile } from "./textile";
import { prefersReducedMotion, themePaper } from "../paper";

/**
 * Wire the origami engine to a canvas: pointer drags and flicks, DPR-sharp
 * resizing, and a one-time fold-in the first time the canvas is on screen.
 * Progress 1 is the folded word, 0 the flat strip. With `themed`, the two
 * paper faces come from the `--fold-face` and `--fold-back` tokens. With
 * `demo`, the word unfolds and folds once after the intro, to show it can be
 * moved; any touch cancels it, and reduced motion skips it. `texture` prints
 * a cloth across the unfolded sheet: `true` takes the theme's
 * (`--fold-textile`), a name picks one, `false` (the default here) leaves the paper plain. The
 * dyes are deepened where needed to stay AA against the block behind the
 * word. The cloth is drawn once per palette and only re-placed as it folds,
 * so it adds no motion of its own. With `intro`
 * false the word is already formed on first paint, with no flat start.
 */
export function useOrigami(
  input: Scene,
  {
    themed = false,
    demo = false,
    intro: introduce = true,
    texture = themed,
    fill,
  }: {
    themed?: boolean;
    demo?: boolean;
    intro?: boolean;
    texture?: boolean | Textile;
    fill?: number;
  } = {},
) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () =>
      themed
        ? `${document.documentElement.dataset.theme ?? ""}|${matchMedia("(prefers-color-scheme: dark)").matches}`
        : "",
    () => "",
  );
  const engine = React.useRef<OrigamiEngine | null>(null);
  const introduced = React.useRef(false);
  const demoed = React.useRef(false);
  const touched = React.useRef(false);
  const [formed, setFormed] = React.useState(true);
  // Bumped once a block's colour has finished changing, to read its ground.
  const [settled, settle] = React.useState(0);

  React.useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const previous = engine.current?.progress;
    let scene = input;
    let print = null;
    const look = themePaper(el);
    if (themed) scene = { ...input, paper: look.face, back: look.back };
    const kind = texture === true ? look.textile : texture;
    if (texture && isTextile(kind) && look.ground) {
      print = printed(kind, scene.paper, scene.back, look.ground);
      scene = { ...scene, paper: print.face.base, back: print.back.base };
    }
    // Blocks fade between palettes; read the ground again once that is over.
    const reread = window.setTimeout(() => {
      if (themePaper(el).ground !== look.ground) settle((n) => n + 1);
    }, 300);
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene, print, fill);
    let shown = true;
    e.onFrame = (values, progress, fade) => {
      draw(values, progress, fade);
      const next = progress >= 0.5;
      if (next !== shown) setFormed((shown = next));
    };

    const size = () => {
      // Layout size, not getBoundingClientRect: inside a 3D-rotated block (an
      // unfolding section) the latter is the foreshortened size, and nothing
      // re-measures once the block lies flat.
      const w = Math.round(el.clientWidth * devicePixelRatio);
      const h = Math.round(el.clientHeight * devicePixelRatio);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      // Repaint at the live value; drags and springs keep running.
      if (!e.animating) e.setProgress(e.progress);
    };
    const resize = new ResizeObserver(size);
    resize.observe(el);

    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<void>((done) => timers.push(window.setTimeout(done, ms)));
    const rest = () =>
      new Promise<void>((done) => {
        const tick = () => (cancelled || !e.animating ? done() : void requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      });
    const rehearse = async () => {
      if (!demo || demoed.current || prefersReducedMotion()) return;
      demoed.current = true;
      await rest();
      await wait(900);
      if (cancelled || touched.current) return;
      e.animateTo(0, { damping: 1, response: 0.9 });
      await rest();
      await wait(200);
      if (cancelled || touched.current) return;
      e.animateTo(1);
    };

    let intro: IntersectionObserver | undefined;
    if (!introduce && !introduced.current) {
      introduced.current = true;
      e.seek(1);
      void rehearse();
    } else if (introduced.current) {
      e.seek(previous ?? 1);
    } else {
      e.seek(0);
      intro = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          introduced.current = true;
          intro?.disconnect();
          // Respect a visitor who grabbed it first.
          if (e.progress === 0 && !e.animating) {
            e.play();
            void rehearse();
          }
        },
        { threshold: 0.6 },
      );
      intro.observe(el);
    }

    const unbind = e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
    // Any contact counts as having seen the intro.
    const touch = () => {
      introduced.current = true;
      touched.current = true;
      intro?.disconnect();
    };
    el.addEventListener("pointerdown", touch);
    engine.current = e;

    return () => {
      cancelled = true;
      clearTimeout(reread);
      timers.forEach(clearTimeout);
      el.removeEventListener("pointerdown", touch);
      unbind();
      intro?.disconnect();
      resize.disconnect();
      e.pause();
    };
  }, [input, themed, theme, demo, introduce, texture, fill, settled]);

  const toggle = React.useCallback(() => {
    const e = engine.current;
    if (!e) return;
    introduced.current = true;
    touched.current = true;
    // Mid-flight, reverse the way it is heading; at rest, go to the other end.
    const heading = e.animating && e.velocity !== 0 ? e.velocity > 0 : e.progress >= 0.5;
    e.animateTo(heading ? 0 : 1);
  }, []);

  return { canvas, formed, toggle };
}

/** Repaint themed paper when the page's `data-theme` or colour scheme changes. */
function subscribeTheme(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", change);
  return () => {
    observer.disconnect();
    scheme.removeEventListener("change", change);
  };
}
