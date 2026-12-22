/**
 * Paper styled from CSS. Every style setting of a scene has a custom property, read where the paper
 * is drawn, so a stylesheet, a theme or a media query can restyle it.
 */
import { STYLE, usable, type StepStyle, type StyleKey } from "./steps";
import { parseColor } from "./svg";

/** The custom property of a setting: `--fold-face` for the paper, `--fold-line-width` for lineWidth. */
export const cssProperty = (key: StyleKey) =>
  key === "paper"
    ? "--fold-face"
    : `--fold-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

let probe: CanvasRenderingContext2D | null | undefined;

/** Any CSS colour as hex, or nothing for a value that is not an opaque colour. */
export function hexColor(value: string): string | undefined {
  const known = parseColor(value);
  if (known) return known.alpha === 1 ? known.hex : undefined;
  if (!globalThis.CSS?.supports?.("color", value) || typeof document === "undefined") return undefined;
  // oklch() and its kin: the browser converts them when it paints.
  if (probe === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    probe = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!probe) return undefined;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "transparent";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  if (a !== 255) return undefined;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const FLAGS: Record<string, boolean> = { true: true, "1": true, on: true, false: false, "0": false, none: false, off: false };

/** One custom property's text as the setting it stands for. */
export function readSetting(key: StyleKey, text: string) {
  const value = text.trim();
  if (!value) return undefined;
  if (key === "paper" || key === "back") return hexColor(value);
  if (key === "lines" || key === "overlay") return FLAGS[value.toLowerCase()];
  // Shares may be written as percentages and directions in degrees.
  const [, digits, unit] = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(%|deg)?$/i.exec(value) ?? [];
  if (digits === undefined || (unit?.toLowerCase() === "deg" && key !== "light")) return undefined;
  return usable(key, unit === "%" ? Number(digits) / 100 : Number(digits));
}

/** The style the CSS around an element asks for; settings it does not mention are left out. */
export function cssStyle(element: Element): Partial<StepStyle> {
  const css = globalThis.getComputedStyle?.(element);
  if (!css) return {};
  return Object.fromEntries(
    STYLE.flatMap((key) => {
      const value = readSetting(key, css.getPropertyValue(cssProperty(key)));
      return value === undefined ? [] : [[key, value]];
    }),
  );
}
