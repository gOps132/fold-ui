"use client";

import * as React from "react";
import { OrigamiEngine, type Scene } from "./engine";
import { renderer } from "./canvas";
import { useFonts } from "./use-fonts";
import { themePaper } from "../paper";

/**
 * Wire the origami engine to a canvas: pointer drags and flicks, DPR-sharp
 * resizing, and a one-time fold-in the first time the canvas is on screen.
 * Progress 1 is the folded word, 0 the flat strip. With `themed`, the two
 * paper faces come from the `--fold-face` and `--fold-back` tokens. With
 * `demo`, the word unfolds and folds once after the intro, to show it can be
 * moved; any touch cancels it, and reduced motion skips it.
 */
export function useOrigami(input: Scene, { themed = false, demo = false } = {}) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () => (themed ? document.documentElement.dataset.theme ?? "" : ""),
    () => "",
  );
  const engine = React.useRef<OrigamiEngine | null>(null);
  const introduced = React.useRef(false);
  const demoed = React.useRef(false);
  const touched = React.useRef(false);
  const resume = React.useRef<number | undefined>(undefined);
  const [formed, setFormed] = React.useState(true);

  const fonts = useFonts([input]);

  React.useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const previous = engine.current?.progress;
    let scene = input;
    if (themed) {
      const { face, back } = themePaper(el);
      scene = { ...input, paper: face, back };
    }
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene);
    let shown = true;
    e.onFrame = (values, progress, fade) => {
      draw(values, progress, fade);
      const next = progress >= 0.5;
      if (next !== shown) setFormed((shown = next));
    };

    const size = () => {
      // Layout size, not the on-screen box: a parent may be mid-turn in 3D.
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
      if (!demo || demoed.current || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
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
    if (introduced.current) {
      e.seek(previous ?? 1);
      if (resume.current !== undefined) e.animateTo(resume.current);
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
      // A rebuild (fonts, theme, scene) must finish the fold it interrupts. An
      // interrupted rehearsal ends folded, because its timers go with it.
      resume.current = e.goal === undefined ? undefined : touched.current ? e.goal : 1;
      cancelled = true;
      timers.forEach(clearTimeout);
      el.removeEventListener("pointerdown", touch);
      unbind();
      intro?.disconnect();
      resize.disconnect();
      e.pause();
    };
  }, [input, themed, theme, demo, fonts]);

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

/** Repaint themed paper when the page's `data-theme` changes. */
function subscribeTheme(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
