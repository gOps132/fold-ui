/**
 * Site themes. Each theme is one combination from Sanzo Wada's
 * "A Dictionary of Color Combinations", Vol. 1, with the book's values
 * (lib/wada/combinations.json). A theme names which book colour plays
 * each role; every other token is mixed from those colours.
 *
 * Text must pass WCAG AA on every ground it sits on. When a book colour
 * fails as text, the theme keeps it for surfaces and derives a text
 * colour from it: same hue, lightness moved until it passes.
 */
import wada from "./wada/combinations.json" with { type: "json" };

type Combination = keyof typeof wada.combinations;

export type Theme = {
  id: Combination;
  /** Short name for the switch. */
  name: string;
  /** Book colour names for each role. A face or back may also be "ink", the theme's text colour. */
  paper: string;
  ink: string;
  accent: string;
  secondary: string;
  face: string;
  back: string;
};

export const THEMES: Theme[] = [
  { id: "104", name: "Carmine", paper: "Sulpher Yellow", ink: "Carmine Red", accent: "Carmine Red", secondary: "Carmine Red", face: "ink", back: "Carmine Red" },
  { id: "52", name: "Sumi", paper: "Sulpher Yellow", ink: "Black", accent: "Black", secondary: "Black", face: "Black", back: "Sulpher Yellow" },
  { id: "221", name: "Slate", paper: "Neutral Gray", ink: "Black", accent: "Carmine Red", secondary: "Black", face: "Black", back: "Carmine Red" },
  { id: "228", name: "Lemon", paper: "Pale Lemon Yellow", ink: "Neutral Gray", accent: "Carmine Red", secondary: "Neutral Gray", face: "Neutral Gray", back: "Carmine Red" },
  { id: "190", name: "Buff", paper: "Ivory Buff", ink: "Black", accent: "English Red", secondary: "English Red", face: "Black", back: "English Red" },
];

/** The mixed default: the page in one combination, some sections in others. */
export const MIXED = { page: "52", sections: { hero: "104", origami: "221", svg: "228", start: "190" } } as const;

export const THEME_IDS = ["mixed", ...THEMES.map((theme) => theme.id)] as const;
export const STORAGE_KEY = "fold-ui:theme";

export function bookColours(id: Combination) {
  return wada.combinations[id];
}

function book(id: Combination, name: string) {
  const colour = wada.combinations[id].find((entry) => entry.name === name);
  if (!colour) throw new Error(`Combination ${id} has no "${name}"`);
  return colour.hex;
}

/* ---------- Colour math: sRGB <-> OKLCH, WCAG contrast ---------- */

type Lch = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function hexOf([r, g, b]: number[]) {
  return `#${[r, g, b].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function oklch(hex: string): Lch {
  const [r, g, b] = rgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, B), (Math.atan2(B, a) * 180) / Math.PI];
}

function linearOf([L, C, H]: Lch) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH to hex, lowering chroma until the colour fits in sRGB. */
export function hex([L, C, H]: Lch) {
  let chroma = C;
  for (let i = 0; i < 40; i++) {
    const linear = linearOf([L, chroma, H]);
    if (linear.every((c) => c >= -1e-4 && c <= 1 + 1e-4)) return hexOf(linear.map(toGamma));
    chroma *= 0.9;
  }
  return hexOf(linearOf([L, 0, H]).map(toGamma));
}

/** Mix in OKLCH, `amount` of `a`. Hue follows the more chromatic colour. */
export function mix(a: string, b: string, amount: number) {
  const [la, ca, ha] = oklch(a);
  const [lb, cb, hb] = oklch(b);
  const hue = ca >= cb ? ha : hb;
  return hex([la * amount + lb * (1 - amount), ca * amount + cb * (1 - amount), hue]);
}

export function luminance(colour: string) {
  const [r, g, b] = rgb(colour).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Move a colour's lightness away from the grounds until it reaches `ratio` on all of them. */
export function derive(colour: string, grounds: string[], ratio: number) {
  const pass = (c: string) => grounds.every((g) => contrast(c, g) >= ratio);
  if (pass(colour)) return colour;
  const [L, C, H] = oklch(colour);
  const darker = luminance(grounds[0]) > 0.18;
  for (let step = 1; step <= 100; step++) {
    const next = hex([darker ? L * (1 - step / 100) : L + (1 - L) * (step / 100), C, H]);
    if (pass(next)) return next;
  }
  return darker ? "#000000" : "#ffffff";
}

/* ---------- Tokens ---------- */

export type Tokens = Record<string, string>;
export type Report = { token: string; on: string; ratio: number; min: number; derived: boolean }[];

/** Body text reads at 7:1 or more; secondary text, links and code at AA 4.5:1; borders people must find at 3:1. */
export const BODY = 7;
export const TEXT = 4.5;
export const UI = 3;
/** A derived ink aims for this, so body text on a derived theme reads as firmly as on a book black. */
export const DERIVED_INK = 12;

const contrastAll = (colour: string, grounds: string[]) => Math.min(...grounds.map((g) => contrast(colour, g)));

export function tokens(theme: Theme): { tokens: Tokens; report: Report } {
  const colour = (name: string) => book(theme.id, name);
  const base = colour(theme.paper);
  const [, , hue] = oklch(base);
  const white = hex([0.99, 0.004, hue]);

  const stage = base;
  const paper = mix(base, white, 0.42);
  const sheet = mix(base, white, 0.16);
  const grounds = [paper, sheet, stage];

  const report: Report = [];
  // A colour that fails is derived to `aim`, which can sit above the floor.
  const check = (token: string, value: string, min: number, source: string, on = grounds, aim = min) => {
    const derived = contrastAll(value, on) >= min ? value : derive(value, on, aim);
    for (const ground of on) {
      report.push({ token, on: ground, ratio: contrast(derived, ground), min, derived: derived !== source });
    }
    return derived;
  };

  const inkBook = colour(theme.ink);
  const accentBook = colour(theme.accent);
  const ink = check("--ink", inkBook, BODY, inkBook, grounds, DERIVED_INK);
  const ink2Mix = mix(ink, stage, 0.72);
  const ink2 = check("--ink-2", ink2Mix, TEXT, ink2Mix);
  const accent = check("--accent", accentBook, TEXT, accentBook);
  const accentInk = contrast(sheet, accent) >= TEXT ? sheet : ink;
  check("--accent-ink", accentInk, TEXT, accentInk, [accent]);
  const codeMix = mix(accent, ink, 0.55);
  const codeString = check("--code-string", codeMix, TEXT, codeMix);
  const secondary = colour(theme.secondary);
  // A crease is the paper's own shadow: the stage colour, darker.
  const [sl, sc, sh] = oklch(stage);
  const rule = hex([sl * 0.8, sc, sh]);
  const strongMix = mix(secondary, ink, 0.5);
  const ruleStrong = check("--rule-strong", strongMix, UI, strongMix);

  const crease = rgb(ink).map((c) => Math.round(c * 255)).join(" ");

  return {
    report,
    tokens: {
      "--paper": paper,
      "--sheet": sheet,
      "--stage": stage,
      "--ink": ink,
      "--ink-2": ink2,
      "--rule": rule,
      "--rule-strong": ruleStrong,
      "--accent": accent,
      "--accent-ink": accentInk,
      "--code-string": codeString,
      "--fold-face": theme.face === "ink" ? ink : colour(theme.face),
      "--fold-back": theme.back === "ink" ? ink : colour(theme.back),
      "--fold-crease": crease,
      "--fibre": `rgb(${crease} / 0.07)`,
    },
  };
}

/* ---------- CSS ---------- */

const block = (selector: string, values: Tokens) =>
  `${selector} {\n${Object.entries(values).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n`;

/** The whole of app/theme.css. */
export function themeCss() {
  const sections: string[] = Object.values(MIXED.sections);
  const inMixed = (id: string) => (sections.includes(id) ? `,\n:root[data-theme="mixed"] [data-wada="${id}"]` : "");
  const list = THEMES.map(
    (t) => ` *   No. ${t.id.padEnd(4)} ${t.name.padEnd(8)} ${bookColours(t.id).map((c) => `${c.name} ${c.hex}`).join(", ")}`,
  ).join("\n");

  let css = `/*
 * Generated by scripts/themes.mjs from lib/themes.ts. Do not edit by hand:
 * change lib/themes.ts and run \`pnpm themes\`.
 *
 * Every colour on the site. Each theme is one combination from Sanzo Wada,
 * "A Dictionary of Color Combinations", Vol. 1. Book values come from
 * lib/wada/combinations.json (MIT, Matt DesLauriers).
${list}
 *
 * <html data-theme="mixed"> keeps each section's own combination
 * (data-wada on the section). Any other value paints the whole page in one.
 */

`;
  const page = THEMES.find((t) => t.id === MIXED.page)!;
  css += block(`:root,\n:root[data-theme="mixed"],\n:root[data-theme="${page.id}"]${inMixed(page.id)}`, tokens(page).tokens);
  for (const theme of THEMES) {
    if (theme.id === page.id) continue;
    css += "\n" + block(`:root[data-theme="${theme.id}"]${inMixed(theme.id)}`, tokens(theme).tokens);
  }
  css += `
:root[data-theme="mixed"] [data-wada] {
  background-color: var(--paper);
  color: var(--ink);
}
`;
  return css;
}
