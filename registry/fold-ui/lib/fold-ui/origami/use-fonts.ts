"use client";

import * as React from "react";
import { fontReady, loadFont, type FontSpec } from "./glyph";

/**
 * Loads the web fonts some text is to be folded in. Returns a number that
 * changes once they have arrived: anything traced before that was drawn in the
 * fallback font and has to be traced again.
 */
export function useFonts(wanted: readonly { font?: FontSpec; text: string }[]): number {
  const [arrived, setArrived] = React.useState(0);
  const key = JSON.stringify(
    wanted.flatMap(({ font, text }) => (font ? [{ font, text }] : [])),
  );
  // Asked while rendering, as that is when the text is first traced.
  const missing = React.useMemo(
    () =>
      (JSON.parse(key) as { font: FontSpec; text: string }[]).filter(
        ({ font, text }) => !fontReady(font, text),
      ),
    [key],
  );
  React.useEffect(() => {
    if (!missing.length) return;
    let live = true;
    void Promise.all(missing.map(({ font, text }) => loadFont(font, text))).then(() => {
      if (live) setArrived((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [missing]);
  return arrived;
}
