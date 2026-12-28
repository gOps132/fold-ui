/*
 * Sanzo Wada colour palettes for paper folding surfaces.
 *
 * Third-party attribution and license (shipped with this module):
 *
 * dictionary-of-colour-combinations (https://github.com/mattdesl/dictionary-of-colour-combinations)
 * Names, CMYK and hex values for the colour combinations these palettes are
 * built from. The colours and combinations are from Sanzo Wada, "A Dictionary
 * of Color Combinations", Vol. 1 (Seigensha). The dataset was first transcribed
 * by Dain M. Blodorn Kim (dblodorn/sanzo-wada).
 *
 * The MIT License (MIT)
 * Copyright (c) 2020 Matt DesLauriers
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export const WADA_ATTRIBUTION = {
  source: "https://github.com/mattdesl/dictionary-of-colour-combinations (colors.json)",
  book: "Sanzo Wada, A Dictionary of Color Combinations, Vol. 1 (Seigensha, 2010)",
  transcriber: "Dain M. Blodorn Kim (dblodorn/sanzo-wada)",
  license: "MIT",
  copyright: "Copyright (c) 2020 Matt DesLauriers",
  licenseText: [
    "The MIT License (MIT)",
    "Copyright (c) 2020 Matt DesLauriers",
    "",
    "Permission is hereby granted, free of charge, to any person obtaining a copy",
    'of this software and associated documentation files (the "Software"), to deal',
    "in the Software without restriction, including without limitation the rights",
    "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell",
    "copies of the Software, and to permit persons to whom the Software is",
    "furnished to do so, subject to the following conditions:",
    "",
    "The above copyright notice and this permission notice shall be included in all",
    "copies or substantial portions of the Software.",
    "",
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    "IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,",
    "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE",
    "AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER",
    "LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,",
    "OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE",
    "SOFTWARE.",
  ].join("\n"),
} as const;

export const WADA_PALETTE_ATTR = "data-fold-palette" as const;

export type WadaColour = {
  readonly name: string;
  readonly hex: string;
  readonly cmyk: readonly [number, number, number, number];
};

export const WADA_COMBINATIONS = {
  "72": [
    { name: "Sulpher Yellow", hex: "#f5ecc2", cmyk: [4, 4, 28, 0] },
    { name: "Pale King's Blue", hex: "#a7d4e4", cmyk: [33, 4, 7, 0] },
  ],
  "117": [
    { name: "Carmine", hex: "#cc1236", cmyk: [0, 100, 75, 16] },
    { name: "Black", hex: "#111314", cmyk: [20, 10, 15, 100] },
  ],
  "150": [
    { name: "Seashell Pink", hex: "#fdd4bd", cmyk: [0, 19, 23, 0] },
    { name: "Citron Yellow", hex: "#b2b73e", cmyk: [35, 17, 95, 0] },
    { name: "Glaucous Green", hex: "#b4cdc2", cmyk: [30, 9, 24, 0] },
  ],
  "169": [
    { name: "Corinthian Pink", hex: "#f8b6ba", cmyk: [0, 35, 15, 0] },
    { name: "Pale Lemon Yellow", hex: "#ffefae", cmyk: [0, 4, 38, 0] },
    { name: "Warm Gray", hex: "#a1a39a", cmyk: [37, 28, 36, 3] },
  ],
  "176": [
    { name: "Hermosa Pink", hex: "#f9c1ce", cmyk: [0, 30, 6, 0] },
    { name: "Seashell Pink", hex: "#fdd4bd", cmyk: [0, 19, 23, 0] },
    { name: "Calamine BLue", hex: "#78cdd0", cmyk: [50, 0, 20, 0] },
  ],
  "177": [
    { name: "Pale Burnt Lake", hex: "#802626", cmyk: [25, 90, 80, 40] },
    { name: "Buffy Citrine", hex: "#96874d", cmyk: [42, 40, 82, 8] },
    { name: "Grayish Lavender - A", hex: "#b5b1d8", cmyk: [28, 28, 0, 0] },
  ],
  "178": [
    { name: "Ivory Buff", hex: "#ebd3a2", cmyk: [8, 15, 40, 0] },
    { name: "Light Glaucous Blue", hex: "#a5c8d1", cmyk: [35, 10, 14, 0] },
    { name: "Green Blue", hex: "#099197", cmyk: [82, 24, 40, 3] },
  ],
  "211": [
    { name: "Apricot Orange", hex: "#f68c50", cmyk: [0, 55, 75, 0] },
    { name: "Olive Yellow", hex: "#a6a159", cmyk: [40, 30, 80, 0] },
    { name: "Deep Indigo", hex: "#051230", cmyk: [100, 92, 52, 60] },
  ],
  "212": [
    { name: "Pompeian Red", hex: "#ab2439", cmyk: [18, 97, 74, 19] },
    { name: "Orange Citrine", hex: "#986f2d", cmyk: [28, 48, 92, 24] },
    { name: "Salvia Blue", hex: "#97acc8", cmyk: [41, 25, 10, 0] },
  ],
  "219": [
    { name: "Jasper Red", hex: "#eb5324", cmyk: [2, 83, 100, 0] },
    { name: "Chromium Green", hex: "#719470", cmyk: [50, 16, 58, 20] },
    { name: "Dusky Green", hex: "#004f46", cmyk: [100, 30, 64, 50] },
  ],
  "221": [
    { name: "Carmine Red", hex: "#a62c37", cmyk: [25, 95, 80, 16] },
    { name: "Neutral Gray", hex: "#b6bfc1", cmyk: [29, 18, 20, 0] },
    { name: "Black", hex: "#111314", cmyk: [20, 10, 15, 100] },
  ],
  "307": [
    { name: "Carmine", hex: "#cc1236", cmyk: [0, 100, 75, 16] },
    { name: "Grayish Lavender - A", hex: "#b5b1d8", cmyk: [28, 28, 0, 0] },
    { name: "Aconite Violet", hex: "#a36aa5", cmyk: [39, 68, 5, 0] },
    { name: "Cotinga Purple", hex: "#501345", cmyk: [66, 100, 42, 40] },
  ],
  "317": [
    { name: "Light Pinkish Cinnamon", hex: "#fcc79b", cmyk: [0, 25, 40, 0] },
    { name: "Ecru", hex: "#c2ae93", cmyk: [20, 25, 40, 6] },
    { name: "Lemon Yellow", hex: "#f8ed43", cmyk: [5, 0, 85, 0] },
    { name: "Turquoise Green", hex: "#b5decc", cmyk: [29, 0, 24, 0] },
  ],
  "330": [
    { name: "Olive Buff", hex: "#c1c494", cmyk: [16, 6, 42, 12] },
    { name: "Nile Blue", hex: "#bce4e5", cmyk: [25, 0, 10, 0] },
    { name: "Salvia Blue", hex: "#97acc8", cmyk: [41, 25, 10, 0] },
    { name: "Green Blue", hex: "#099197", cmyk: [82, 24, 40, 3] },
  ],
} as const satisfies Record<string, readonly WadaColour[]>;

export type WadaCombinationId = keyof typeof WADA_COMBINATIONS;

export type WadaPaletteTokens = {
  /** Paper front colour (`--fold-face`). */
  readonly face: string;
  /** Reverse face and turned corner colour (`--fold-back`). */
  readonly back: string;
  /** High-contrast ink on the reverse face (`--fold-on-back`). */
  readonly onBack: string;
  /** Space-separated RGB triplet for crease shading (`--fold-crease`). */
  readonly crease: string;
};

export type WadaPaletteRoles = {
  readonly blocks: readonly [string, string, string];
  readonly ground: string;
  readonly nav: string;
  readonly thread: string;
  readonly accent: string;
  readonly face: string;
  readonly back: string;
};

export type WadaPaletteMode = "light" | "dark";

export type WadaPalette = {
  readonly id: WadaPaletteId;
  readonly companion: WadaCombinationId;
  readonly name: string;
  readonly plates: readonly [WadaPaletteId, WadaCombinationId];
  readonly roles: WadaPaletteRoles;
  readonly light: WadaPaletteTokens;
  readonly dark: WadaPaletteTokens;
};

export type WadaPaletteVarName =
  | "--fold-face"
  | "--fold-back"
  | "--fold-on-back"
  | "--fold-crease";

export type WadaPaletteVars = Record<WadaPaletteVarName, string>;

const PALETTE_LIST = [
  {
    id: "221",
    companion: "178",
    name: "Lacquer",
    plates: ["221", "178"],
    roles: {
      blocks: ["Black", "Carmine Red", "Neutral Gray"],
      ground: "Ivory Buff",
      nav: "Light Glaucous Blue",
      thread: "Green Blue",
      accent: "Carmine Red",
      face: "Carmine Red",
      back: "Light Glaucous Blue",
    },
    light: {
      face: "#a62c37",
      back: "#a5c8d1",
      onBack: "#111314",
      crease: "17 19 20",
    },
    dark: {
      face: "#d85a47",
      back: "#86aba2",
      onBack: "#111618",
      crease: "0 0 0",
    },
  },
  {
    id: "117",
    companion: "176",
    name: "Camellia",
    plates: ["117", "176"],
    roles: {
      blocks: ["Carmine", "Black", "Calamine BLue"],
      ground: "Seashell Pink",
      nav: "Hermosa Pink",
      thread: "Carmine",
      accent: "Carmine",
      face: "Carmine",
      back: "Calamine BLue",
    },
    light: {
      face: "#cc1236",
      back: "#78cdd0",
      onBack: "#3d0109",
      crease: "61 1 9",
    },
    dark: {
      face: "#e94e59",
      back: "#68b3b6",
      onBack: "#14080a",
      crease: "0 0 0",
    },
  },
  {
    id: "177",
    companion: "169",
    name: "Autumn mist",
    plates: ["177", "169"],
    roles: {
      blocks: ["Pale Burnt Lake", "Buffy Citrine", "Grayish Lavender - A"],
      ground: "Pale Lemon Yellow",
      nav: "Corinthian Pink",
      thread: "Warm Gray",
      accent: "Pale Burnt Lake",
      face: "Pale Burnt Lake",
      back: "Grayish Lavender - A",
    },
    light: {
      face: "#802626",
      back: "#b5b1d8",
      onBack: "#3d0105",
      crease: "61 1 5",
    },
    dark: {
      face: "#c66560",
      back: "#a39fc7",
      onBack: "#170a0b",
      crease: "0 0 0",
    },
  },
  {
    id: "219",
    companion: "150",
    name: "Tea garden",
    plates: ["219", "150"],
    roles: {
      blocks: ["Dusky Green", "Jasper Red", "Chromium Green"],
      ground: "Glaucous Green",
      nav: "Seashell Pink",
      thread: "Citron Yellow",
      accent: "Dusky Green",
      face: "Jasper Red",
      back: "Seashell Pink",
    },
    light: {
      face: "#eb5324",
      back: "#fdd4bd",
      onBack: "#01231e",
      crease: "1 35 30",
    },
    dark: {
      face: "#f25f34",
      back: "#d0a790",
      onBack: "#091916",
      crease: "0 0 0",
    },
  },
  {
    id: "212",
    companion: "72",
    name: "Porcelain",
    plates: ["212", "72"],
    roles: {
      blocks: ["Pompeian Red", "Orange Citrine", "Salvia Blue"],
      ground: "Pale King's Blue",
      nav: "Sulpher Yellow",
      thread: "Orange Citrine",
      accent: "Pompeian Red",
      face: "Pompeian Red",
      back: "Sulpher Yellow",
    },
    light: {
      face: "#ab2439",
      back: "#f5ecc2",
      onBack: "#3d010b",
      crease: "61 1 11",
    },
    dark: {
      face: "#db5762",
      back: "#c1b88e",
      onBack: "#1a090d",
      crease: "0 0 0",
    },
  },
  {
    id: "211",
    companion: "330",
    name: "Tidal pool",
    plates: ["211", "330"],
    roles: {
      blocks: ["Deep Indigo", "Apricot Orange", "Green Blue"],
      ground: "Nile Blue",
      nav: "Olive Buff",
      thread: "Olive Yellow",
      accent: "Green Blue",
      face: "Apricot Orange",
      back: "Deep Indigo",
    },
    light: {
      face: "#f68c50",
      back: "#051230",
      onBack: "#e7f6f6",
      crease: "5 18 48",
    },
    dark: {
      face: "#f68c50",
      back: "#2a416f",
      onBack: "#e7f6f6",
      crease: "0 0 0",
    },
  },
  {
    id: "307",
    companion: "317",
    name: "Wisteria",
    plates: ["307", "317"],
    roles: {
      blocks: ["Cotinga Purple", "Aconite Violet", "Grayish Lavender - A"],
      ground: "Turquoise Green",
      nav: "Light Pinkish Cinnamon",
      thread: "Lemon Yellow",
      accent: "Cotinga Purple",
      face: "Aconite Violet",
      back: "Lemon Yellow",
    },
    light: {
      face: "#a36aa5",
      back: "#f8ed43",
      onBack: "#36012e",
      crease: "54 1 46",
    },
    dark: {
      face: "#bd7fbf",
      back: "#c5bc3c",
      onBack: "#1c0819",
      crease: "0 0 0",
    },
  },
] as const;

export type WadaPaletteId = (typeof PALETTE_LIST)[number]["id"];

export const WADA_PALETTES: readonly WadaPalette[] = PALETTE_LIST;

export const WADA_PALETTE_IDS: readonly WadaPaletteId[] = PALETTE_LIST.map((palette) => palette.id);

export const DEFAULT_WADA_PALETTE: WadaPaletteId = "221";

export function getWadaPalette(id: WadaPaletteId): WadaPalette {
  const palette = WADA_PALETTES.find((entry) => entry.id === id);
  if (!palette) throw new Error(`Unknown Wada palette ${id}`);
  return palette;
}

export function wadaPaletteColours(id: WadaPaletteId): readonly WadaColour[] {
  const palette = getWadaPalette(id);
  const pool: readonly WadaColour[] = [
    ...WADA_COMBINATIONS[palette.id],
    ...WADA_COMBINATIONS[palette.companion],
  ];
  const names = new Set([
    ...palette.roles.blocks,
    palette.roles.ground,
    palette.roles.nav,
    palette.roles.thread,
  ]);
  return Array.from(names, (name) => {
    const colour = pool.find((entry) => entry.name === name);
    if (!colour) throw new Error(`Palette ${palette.name} has no "${name}"`);
    return colour;
  });
}

export function wadaPaletteVars(id: WadaPaletteId, mode: WadaPaletteMode = "light"): WadaPaletteVars {
  const set = getWadaPalette(id)[mode];
  return {
    "--fold-face": set.face,
    "--fold-back": set.back,
    "--fold-on-back": set.onBack,
    "--fold-crease": set.crease,
  };
}

const DARK_HOST = ':is(.dark, [data-theme="dark"], [data-color-mode="dark"])';

/** Scoped light and dark CSS rules matching the registry manifest format. */
export function wadaPaletteCssRules(): Record<string, WadaPaletteVars> {
  const rules: Record<string, WadaPaletteVars> = {};
  for (const palette of WADA_PALETTES) {
    const attr = `[${WADA_PALETTE_ATTR}="${palette.id}"]`;
    rules[`:root${attr}, ${attr}`] = wadaPaletteVars(palette.id, "light");
    rules[
      `:root${DARK_HOST}${attr}, ${DARK_HOST}${attr}, ${DARK_HOST} ${attr}, ${attr} ${DARK_HOST}:not([${WADA_PALETTE_ATTR}])`
    ] = wadaPaletteVars(palette.id, "dark");
  }
  return rules;
}
