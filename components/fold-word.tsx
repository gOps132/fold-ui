"use client";

import * as React from "react";
import { offersUnfold, type Fold } from "@/lib/fold-word";

/** The one thing a fold button will do next. Both words hold the space, so the button keeps its width. */
export function FoldWord({
  read,
  signal,
  subscribe,
}: {
  read: () => Fold | undefined;
  signal?: unknown;
  subscribe?: (wake: () => void) => () => void;
}) {
  const [unfolds, setUnfolds] = React.useState(false);
  const hostRef = React.useRef<HTMLSpanElement>(null);
  const now = React.useEffectEvent(read);
  const wakeRef = React.useRef<(() => void) | null>(null);
  const scheduleRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    let frame = 0;
    let offered = false;
    let before: number | undefined;
    let inView = true;
    let visible = typeof document === "undefined" ? true : !document.hidden;

    const stop = () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const look = () => {
      frame = 0;
      if (!inView || !visible) return;
      const fold = now();
      if (fold) {
        offered = offersUnfold(fold, before, offered);
        before = fold.progress;
        setUnfolds(offered);
        if (fold.animating) frame = requestAnimationFrame(look);
      }
    };

    const wake = () => {
      if (!inView || !visible || frame) return;
      frame = requestAnimationFrame(look);
    };
    scheduleRef.current = wake;
    wakeRef.current = () => {
      if (!inView || !visible) return;
      stop();
      look();
    };

    const onVisibility = () => {
      visible = !document.hidden;
      if (!visible) stop();
      else look();
    };

    const el = hostRef.current;
    let observer: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        inView = entry.isIntersecting;
        if (!inView) stop();
        else look();
      });
      observer.observe(el);
    }

    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("click", wake, { passive: true });
    document.addEventListener("pointerup", wake, { passive: true });
    document.addEventListener("keydown", wake, { passive: true });
    document.addEventListener("input", wake, { passive: true });
    document.addEventListener("change", wake, { passive: true });
    document.addEventListener("foldstep", wake, { passive: true });
    document.addEventListener("foldreport", wake, { passive: true });

    look();

    return () => {
      scheduleRef.current = null;
      wakeRef.current = null;
      stop();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("click", wake);
      document.removeEventListener("pointerup", wake);
      document.removeEventListener("keydown", wake);
      document.removeEventListener("input", wake);
      document.removeEventListener("change", wake);
      document.removeEventListener("foldstep", wake);
      document.removeEventListener("foldreport", wake);
    };
  }, []);

  React.useEffect(() => {
    wakeRef.current?.();
  }, [signal]);

  React.useEffect(() => {
    if (!subscribe) return;
    return subscribe(() => scheduleRef.current?.());
  }, [subscribe]);

  return (
    <span ref={hostRef} className="inline-grid justify-items-center *:[grid-area:1/1]">
      <span className={unfolds ? "invisible" : undefined}>Fold</span>
      <span className={unfolds ? undefined : "invisible"}>Unfold</span>
    </span>
  );
}
