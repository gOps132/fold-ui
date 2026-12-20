/**
 * Site themes. The whole site shows one combination from Sanzo Wada's
 * "A Dictionary of Color Combinations", Vol. 1, at a time, with the
 * book's values (lib/wada/combinations.json). Wada pairs two or three
 * colours, so a theme has two or three blocks. They sit on one paper
 * ground, Ivory Buff, which never changes: the ground is what holds the
 * site together, the combination is what the switch changes.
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
  /** Book colour names, the leading block first. Two or three, as in the book. */
  blocks: [string, string] | [string, string, string];
  /** The colour links and focus rings use. */
  accent: string;
  /** Origami paper: the two faces of the sheet. */
  face: string;
  back: string;
};

/** Curated so that every combination works across the whole page. The first is the default. */
export const THEMES: Theme[] = [
  { id: "221", name: "Carmine and black", blocks: ["Black", "Carmine Red", "Neutral Gray"], accent: "Carmine Red", face: "Black", back: "Carmine Red" },
  { id: "117", name: "Carmine", blocks: ["Carmine", "Black"], accent: "Carmine", face: "Black", back: "Carmine" },
  { id: "177", name: "Burnt lake", blocks: ["Pale Burnt Lake", "Buffy Citrine", "Grayish Lavender - A"], accent: "Pale Burnt Lake", face: "Pale Burnt Lake", back: "Buffy Citrine" },
  { id: "219", name: "Dusky green", blocks: ["Dusky Green", "Jasper Red", "Chromium Green"], accent: "Dusky Green", face: "Dusky Green", back: "Jasper Red" },
  { id: "212", name: "Pompeian", blocks: ["Pompeian Red", "Orange Citrine", "Salvia Blue"], accent: "Pompeian Red", face: "Pompeian Red", back: "Orange Citrine" },
];

export const DEFAULT_THEME = THEMES[0].id;
export const THEME_IDS = THEMES.map((theme) => theme.id);
export const STORAGE_KEY = "fold-ui:theme";
export const GROUND = wada.ground;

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
  const ground = GROUND.hex;
  const [gl, gc, hue] = oklch(ground);
  const white = hex([0.99, 0.004, hue]);

  // One ground, two lighter cuts of the same paper for code and demos.
  const paper = ground;
  const stage = mix(ground, white, 0.6);
  const sheet = mix(ground, white, 0.3);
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

  const fills = theme.blocks.map(colour);
  // Ink is the combination's own black when it has one, otherwise sumi mixed from the ground's hue.
  const darkest = [...fills].sort((a, b) => luminance(a) - luminance(b))[0];
  const sumi = hex([0.24, Math.min(gc, 0.03), hue]);
  const inkSource = contrastAll(darkest, grounds) >= DERIVED_INK ? darkest : sumi;
  const ink = check("--ink", inkSource, BODY, inkSource, grounds, DERIVED_INK);
  const ink2Mix = mix(ink, paper, 0.72);
  const ink2 = check("--ink-2", ink2Mix, TEXT, ink2Mix);
  const accentBook = colour(theme.accent);
  const accent = check("--accent", accentBook, TEXT, accentBook);
  const accentInk = contrast(sheet, accent) >= TEXT ? sheet : ink;
  check("--accent-ink", accentInk, TEXT, accentInk, [accent]);
  const codeMix = mix(accent, ink, 0.55);
  const codeString = check("--code-string", codeMix, TEXT, codeMix);
  // A crease is the paper's own shadow: the ground, darker.
  const rule = hex([gl * 0.8, gc, hue]);
  const strongMix = mix(fills[0], ink, 0.5);
  const ruleStrong = check("--rule-strong", strongMix, UI, strongMix);

  // Each block carries text in the ground colour, as on the book's cover, when it can;
  // otherwise in ink, otherwise in a lighter cut of the ground.
  const blocks: Tokens = {};
  [0, 1, 2].forEach((i) => {
    const fill = fills[i] ?? stage;
    const on = [paper, sheet, ink].find((c) => contrast(c, fill) >= TEXT) ?? derive(paper, [fill], TEXT);
    check(`--on-block-${i + 1}`, on, TEXT, on, [fill]);
    blocks[`--block-${i + 1}`] = fill;
    blocks[`--on-block-${i + 1}`] = on;
    // Shift only lightness. Keep the entire thread on the safe side of AA,
    // including when a dark fill is already too close to black to shade.
    const [lightness, chroma, angle] = oklch(fills[i] ?? fills[0]);
    const direction = luminance(on) > luminance(fill) ? -1 : 1;
    const shade = (delta: number) => hex([Math.max(0, Math.min(1, lightness + delta)), chroma, angle]);
    const toward = shade(-direction * 0.14);
    // A two-colour combination uses a pale tint of its first dye on paper.
    const thread = !fills[i] ? hex([0.84, chroma * 0.22, angle])
      : contrast(on, toward) >= TEXT ? toward : shade(direction * 0.14);
    blocks[`--thread-${i + 1}`] = thread;
    check(`--on-thread-${i + 1}`, on, TEXT, on, [thread]);
  });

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
      ...blocks,
      "--fold-face": colour(theme.face),
      "--fold-back": colour(theme.back),
      "--fold-crease": crease,
      "--fibre": `rgb(${crease} / 0.07)`,
    },
  };
}

/* ---------- CSS ---------- */

const rule = (selector: string, values: Tokens) =>
  `${selector} {\n${Object.entries(values).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n`;

/** The whole of app/theme.css. */
export function themeCss() {
  const list = THEMES.map(
    (t) => ` *   No. ${t.id.padEnd(4)} ${t.name.padEnd(18)} ${bookColours(t.id).map((c) => `${c.name} ${c.hex}`).join(", ")}`,
  ).join("\n");

  let css = `/*
 * Generated by scripts/themes.mjs from lib/themes.ts. Do not edit by hand:
 * change lib/themes.ts and run \`pnpm themes\`.
 *
 * Every colour on the site. The ground is ${GROUND.name} ${GROUND.hex} in every theme;
 * each theme is one combination from Sanzo Wada, "A Dictionary of Color
 * Combinations", Vol. 1. Book values come from lib/wada/combinations.json
 * (MIT, Matt DesLauriers).
${list}
 *
 * <html data-theme="ID"> picks the combination for the whole page.
 */

`;
  const [first, ...rest] = THEMES;
  css += rule(`:root,\n:root[data-theme="${first.id}"]`, tokens(first).tokens);
  for (const theme of rest) css += "\n" + rule(`:root[data-theme="${theme.id}"]`, tokens(theme).tokens);
  return css;
}
