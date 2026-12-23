/**
 * Pure style state, CSS variable builder, code generator, and round-trip parser
 * for Moment 5 (styling one single folded heart).
 */

export type FigurePalette = {
  id: string;
  name: string;
  face: string;
  back: string;
};

/**
 * Paper front & back pairs drawn directly from the seven Sanzo Wada plates in
 * lib/themes.ts. Selecting one styles this single figure only.
 */
export const FIGURE_PALETTES: readonly FigurePalette[] = [
  { id: "lacquer", name: "Lacquer", face: "#a10b2b", back: "#a6d4cc" },
  { id: "camellia", name: "Camellia", face: "#d60036", back: "#80c4cc" },
  { id: "autumn-mist", name: "Autumn mist", face: "#ad5c66", back: "#c2b8cf" },
  { id: "tea-garden", name: "Tea garden", face: "#e53b2b", back: "#fce8de" },
  { id: "porcelain", name: "Porcelain", face: "#a82433", back: "#f5f5b8" },
  { id: "tidal-pool", name: "Tidal pool", face: "#f07a24", back: "#17304d" },
  { id: "wisteria", name: "Wisteria", face: "#6d3b9e", back: "#f5eb52" },
] as const;

export type FigureStyleConfig = {
  paletteId: string;
  shading: number;
  grain: number;
  lines: boolean;
  tilt: number;
  turn: number;
};

export const FIGURE_TILT_RANGE = { min: -30, max: 35 } as const;
export const FIGURE_TURN_RANGE = { min: -30, max: 30 } as const;

export const DEFAULT_FIGURE_STYLE: FigureStyleConfig = {
  paletteId: "lacquer",
  shading: 0.56,
  grain: 0.08,
  lines: true,
  tilt: 12,
  turn: -6,
};

export type FigureCssVars = {
  "--fold-face": string;
  "--fold-back": string;
  "--fold-shading": string;
  "--fold-grain": string;
  "--fold-lines": string;
};

const round2 = (n: number) => Number(n.toFixed(2));
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function resolveFigurePalette(paletteId: string): FigurePalette {
  return FIGURE_PALETTES.find((p) => p.id === paletteId) ?? FIGURE_PALETTES[0];
}

export function buildFigureCssVars(config: FigureStyleConfig): FigureCssVars {
  const palette = resolveFigurePalette(config.paletteId);
  return {
    "--fold-face": palette.face,
    "--fold-back": palette.back,
    "--fold-shading": round2(clamp(config.shading, 0, 1)).toFixed(2),
    "--fold-grain": round2(clamp(config.grain, 0, 0.25)).toFixed(2),
    "--fold-lines": config.lines ? "true" : "false",
  };
}

/**
 * Generates the exact scoped CSS + OrigamiChain JSX that reproduces the
 * currently displayed folded heart.
 */
export function buildFigureStyleSnippet(config: FigureStyleConfig): string {
  const vars = buildFigureCssVars(config);
  const tilt = Math.round(clamp(config.tilt, FIGURE_TILT_RANGE.min, FIGURE_TILT_RANGE.max));
  const turn = Math.round(clamp(config.turn, FIGURE_TURN_RANGE.min, FIGURE_TURN_RANGE.max));

  return [
    "/* Scoped paper style for this heart */",
    ".folded-heart {",
    `  --fold-face: ${vars["--fold-face"]};`,
    `  --fold-back: ${vars["--fold-back"]};`,
    `  --fold-shading: ${vars["--fold-shading"]};`,
    `  --fold-grain: ${vars["--fold-grain"]};`,
    `  --fold-lines: ${vars["--fold-lines"]};`,
    "}",
    "",
    "<OrigamiChain",
    '  className="folded-heart"',
    "  targets={[",
    '    standardTarget("square"),',
    '    textTarget("❤️", "Heart", {',
    "      preserveColors: false,",
    "    }),",
    "  ]}",
    "  progress={1}",
    "  themed",
    `  view={{ tilt: ${tilt}, turn: ${turn} }}`,
    '  label="Styled folded heart"',
    "/>",
  ].join("\n");
}

/**
 * Parse a copied Moment 5 snippet back into its CSS custom properties and
 * viewing angle props so tests can verify the copied code reproduces the figure.
 */
export function parseFigureStyleSnippet(snippet: string): {
  cssVars: Partial<FigureCssVars>;
  view: { tilt: number; turn: number } | null;
} {
  const cssVars: Partial<FigureCssVars> = {};
  const keys: Array<keyof FigureCssVars> = [
    "--fold-face",
    "--fold-back",
    "--fold-shading",
    "--fold-grain",
    "--fold-lines",
  ];

  for (const key of keys) {
    const match = snippet.match(new RegExp(`${key}:\\s*([^;\\n]+);`));
    if (match) {
      cssVars[key] = match[1].trim();
    }
  }

  const viewMatch = snippet.match(/view=\{\{\s*tilt:\s*(-?\d+),\s*turn:\s*(-?\d+)\s*\}\}/);
  const view = viewMatch
    ? { tilt: Number(viewMatch[1]), turn: Number(viewMatch[2]) }
    : null;

  return { cssVars, view };
}
