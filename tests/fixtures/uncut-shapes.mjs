import { SVG_FIXTURES } from "./svg-fixtures.mjs";

/** Shapes for the uncut solver slices. `expect` is islands / holes counted by eye from the path data. */
export const META = `<svg viewBox="0 0 100 100"><path fill="none" stroke="#000" stroke-width="9" d="M50 50 C60 30 90 30 90 50 C90 70 60 70 50 50 C40 30 10 30 10 50 C10 70 40 70 50 50 Z"/></svg>`;
export const RING = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="none" stroke="#000" stroke-width="12"/></svg>`;
export const STAR = `<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="M50 6 L64 90 L10 38 L90 38 L36 90 Z"/></svg>`;
export const ARROW = `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><path d="M4 12h15M13 5l7 7-7 7"/></svg>`;
export const TWO_ISLANDS = `<svg viewBox="0 0 100 100"><circle cx="28" cy="50" r="18" fill="#2b5b84"/><circle cx="72" cy="50" r="18" fill="#c83745"/></svg>`;

export const FIX = {
  heart: SVG_FIXTURES.heart,
  apple: SVG_FIXTURES.apple,
  "letter-a": SVG_FIXTURES["letter-a"],
  "star-evenodd": SVG_FIXTURES["star-evenodd"],
  meta: META,
  ring: RING,
  star: STAR,
  arrow: ARROW,
  "two-islands": TWO_ISLANDS,
};
