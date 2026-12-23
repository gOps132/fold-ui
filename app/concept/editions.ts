import type { SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

/**
 * Low-vertex closed single-contour geometric SVG marks (5–8 vertices each).
 * Chosen deliberately so the uncut-sheet origami solver compiles quickly on
 * both desktop and mobile while preserving unmistakable cartographic silhouettes.
 */
export const COMPASS_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M 50 6 L 61 39 L 94 50 L 61 61 L 50 94 L 39 61 L 6 50 L 39 39 Z"/></svg>`;

export const RIDGE_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M 8 82 L 34 22 L 50 52 L 70 16 L 92 82 Z"/></svg>`;

export const PAVILION_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M 50 14 L 90 42 L 78 46 L 78 86 L 22 86 L 22 46 L 10 42 Z"/></svg>`;

export type HeroSpecimen = {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  svg: string;
  face: string;
  back: string;
  note: string;
};

export const HERO_SPECIMENS: readonly HeroSpecimen[] = [
  {
    id: "compass",
    code: "FIG. 01",
    name: "Compass Rose",
    subtitle: "8-vertex cardinal star",
    svg: COMPASS_SVG,
    face: "#b83b2a",
    back: "#a8c2b9",
    note: "Cardinal index folded from one 540 × 540 mm kōzo square.",
  },
  {
    id: "ridge",
    code: "FIG. 02",
    name: "Tateyama Crest",
    subtitle: "5-vertex alpine profile",
    svg: RIDGE_SVG,
    face: "#1f463d",
    back: "#c99b49",
    note: "Twin-peak contour silhouette folded for ridge-line pocket indexing.",
  },
  {
    id: "pavilion",
    code: "FIG. 03",
    name: "Canal Pavilion",
    subtitle: "7-vertex roof elevation",
    svg: PAVILION_SVG,
    face: "#16202a",
    back: "#a8c2b9",
    note: "Higashiyama gable elevation scored on two-sided indigo stock.",
  },
];

export const SCROLL_STAGES = [
  {
    step: 0,
    code: "00 · UNSCORED SHEET",
    title: "One uncut 78 gsm kōzo square",
    body: "Every ORIHON folio begins as a single continuous mill sheet dyed two tones—mineral face on one side, quiet field-note ground on the reverse. No staples, no glued spine, no loose inserts.",
    metric: "540 × 540 mm flat",
  },
  {
    step: 1,
    code: "01 · RIDGE PLEAT",
    title: "Valley creases lock against crosswinds",
    body: "Pre-scored mountain and valley lines collapse cleanly along two diagonals. Open only the quadrant you are walking; the remaining panels stay braced like a timber truss.",
    metric: "1.4 s single-hand open",
  },
  {
    step: 2,
    code: "02 · ARCHITECTURAL ELEVATION",
    title: "Section cuts register on the reverse face",
    body: "Because the sheet is printed recto-verso before creasing, turning any panel over exposes elevation profiles, ferry piers, and water-level markings aligned to the plan above.",
    metric: "±0.2 mm recto-verso drift",
  },
  {
    step: 3,
    code: "03 · POCKET SEAL",
    title: "Cardinal index faces outward in the coat pocket",
    body: "A final tuck brings the vermilion cover face to the outside, shielding ink contours from rain and abrasion while keeping the edition code legible at a glance.",
    metric: "90 × 135 mm folded",
  },
] as const;

export type MapEdition = {
  id: string;
  code: string;
  title: string;
  region: string;
  coordinates: string;
  scale: string;
  foldPattern: string;
  price: string;
  backTone: SheetTone;
  stock: string;
  inks: string;
  flatSize: string;
  foldedSize: string;
  summary: string;
  fieldNotes: string;
  highlights: readonly string[];
  contourVariant: "canal" | "pier" | "ridge";
};

export const MAP_EDITIONS: readonly MapEdition[] = [
  {
    id: "kyoto-shirakawa",
    code: "ED. 01",
    title: "Kyoto Canal & Shirakawa",
    region: "Higashiyama · Kyoto",
    coordinates: "35.0116° N · 135.7824° E",
    scale: "1 : 4,000",
    foldPattern: "Orihon 12-Panel Concertina",
    price: "¥3,800",
    backTone: "celadon",
    stock: "Takeo Kōzo 78 gsm · Ivory / Celadon",
    inks: "Sumi Indigo, Hanko Vermilion, Slate Umber",
    flatSize: "720 × 270 mm",
    foldedSize: "90 × 135 mm",
    summary:
      "Footpaths, stone sluices, willow bridges, and timber machiya frontages along the Lake Biwa Canal and lower Shirakawa stream.",
    fieldNotes:
      "Reverse face indexes 18 stone culvert elevations, low-water crossing steps, and shaded cedar benches from Nanzen-ji aqueduct to Gion Tatsumi Bridge.",
    highlights: [
      "1 m contour intervals surveyed along canal towpaths",
      "Waterproof soy-wax crease seal along all 11 concertina hinges",
      "Bilingual Japanese / English architectural callouts",
    ],
    contourVariant: "canal",
  },
  {
    id: "naoshima-piers",
    code: "ED. 02",
    title: "Naoshima Sea Piers",
    region: "Seto Inland Sea · Kagawa",
    coordinates: "34.4596° N · 133.9957° E",
    scale: "1 : 6,500",
    foldPattern: "Miura-Ori 5 × 5 Tessellation",
    price: "¥4,200",
    backTone: "ochre",
    stock: "Takeo Kōzo 84 gsm · Cream / Ochre",
    inks: "Deep Cypress, Hanko Vermilion, Raw Ochre",
    flatSize: "540 × 540 mm",
    foldedSize: "108 × 108 mm",
    summary:
      "Ferry slips, tidal breakwaters, concrete museum approaches, and coastal cycle lanes across Honmura and Miyanoura.",
    fieldNotes:
      "Reverse face plots tidal swing windows, sheltered bicycle racks, and ferry sightlines to Teshima and Uno Port for single-pull opening on open decks.",
    highlights: [
      "Single-pull rigid Miura-ori opens flat with one diagonal pinch",
      "High-contrast ochre back stays legible in harsh marine glare",
      "Printed tidal timetable and wind-shelter bearings on reverse",
    ],
    contourVariant: "pier",
  },
  {
    id: "tateyama-ridge",
    code: "ED. 03",
    title: "Tateyama Alpine Ridge",
    region: "Northern Alps · Toyama",
    coordinates: "36.5758° N · 137.6194° E",
    scale: "1 : 12,500",
    foldPattern: "8-Panel Storm Gatefold",
    price: "¥4,500",
    backTone: "cypress",
    stock: "Takeo Kōzo 90 gsm · Ivory / Deep Cypress",
    inks: "Sumi Indigo, Hanko Vermilion, Snow Chalk",
    flatSize: "520 × 380 mm",
    foldedSize: "95 × 130 mm",
    summary:
      "Granite ridgelines, mountain huts, snowfield meltwater lines, and emergency stone shelters between Murodō and Ōnanjiyama.",
    fieldNotes:
      "Reverse face carries high-visibility ridge profiles, hut radio frequencies, and compass declination corrections printed in chalk ink on deep cypress stock.",
    highlights: [
      "Symmetrical gatefold isolates 2 panels at a time in 50 km/h gusts",
      "90 gsm wet-strength mulberry fibres resist damp glove handling",
      "Magnetic north grid lines scored parallel to the central valley fold",
    ],
    contourVariant: "ridge",
  },
];

export type FoldSystemSpec = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  actionTime: string;
  windRating: string;
  bestFor: string;
  mountainCount: number;
  valleyCount: number;
};

export const FOLD_SYSTEMS: readonly FoldSystemSpec[] = [
  {
    id: "miura",
    code: "SYS. A",
    name: "Miura-ori Tessellation",
    tagline: "Single degree of freedom · opens from two opposite corners",
    description:
      "Developed by astrophysicist Koryo Miura for deployable solar arrays, the slightly off-orthogonal parallelogram grid lets every crease move in lockstep. Pull two opposite corners and the entire 540 mm chart unfolds in one motion; push them together and it snaps shut with zero fumbling.",
    actionTime: "1.1 s full deploy",
    windRating: "Up to 40 km/h",
    bestFor: "Ferry decks, coastal cycling, rapid whole-area overview",
    mountainCount: 16,
    valleyCount: 16,
  },
  {
    id: "orihon",
    code: "SYS. B",
    name: "Orihon Concertina",
    tagline: "Continuous Z-pleat · reads like a book or panoramic scroll",
    description:
      "Borrowed from Heian-period sutra bindings, the Orihon folds a long river or canal corridor into sequential pocket spreads. You can leaf through two adjacent panels like a notebook while walking, or open six panels flat on a tea-house table to trace the full watershed.",
    actionTime: "0.6 s per spread",
    windRating: "Up to 35 km/h",
    bestFor: "River corridors, street walks, sequential architectural tours",
    mountainCount: 6,
    valleyCount: 5,
  },
  {
    id: "gatefold",
    code: "SYS. C",
    name: "8-Panel Storm Gatefold",
    tagline: "Nested flaps · shields interior inks and isolates quadrants",
    description:
      "Two outer wings fold inward over a central valley before halving vertically. In sleet or high ridge wind, the outer wings hold the remaining sheet clamped against your palm so only the active 1:12,500 quadrant catches air.",
    actionTime: "1.6 s quadrant view",
    windRating: "Up to 65 km/h",
    bestFor: "Alpine ridges, rainy field surveys, high-wind sites",
    mountainCount: 4,
    valleyCount: 6,
  },
];

export const LEDGER_ENTRIES = [
  {
    id: "stock",
    code: "01",
    title: "Takeo Kōzo 78–90 gsm uncut stock",
    summary: "Long mulberry fibres",
    body: "Ordinary coated map paper cracks and turns chalky along repeated folds. We press long-fibre kōzo and softwood pulp in Echizen so the hinge flexes thousands of times without splitting or exposing white clay core.",
  },
  {
    id: "inks",
    code: "02",
    title: "Two-sided mineral offset pigments",
    summary: "Recto-verso Wada palette",
    body: "Each sheet is run in two distinct surface worlds: high-legibility indigo and vermilion linework on warm ivory up front, paired with glare-cutting celadon, ochre, or deep cypress on the reverse for field elevation tables.",
  },
  {
    id: "wax",
    code: "03",
    title: "Soy-wax scored hinge lines",
    summary: "Water-shedding creases",
    body: "Creases are blind-scored with a blunt brass rule rather than perforated, then lightly sealed with plant wax so rain beads off the outer fold edges while the paper still takes graphite pencil annotations.",
  },
  {
    id: "fatigue",
    code: "04",
    title: "4,000-cycle crease endurance testing",
    summary: "Kyoto & Basel lab rig",
    body: "Every mill batch is clamped on our mechanical folding jig and cycled 4,000 times at 180° before approval. Any lot showing fibre fuzzing or ink flaking along the valley crease is rejected before cutting.",
  },
  {
    id: "commissions",
    code: "05",
    title: "Architectural studios & exhibition editions",
    summary: "Runs from 150 sheets",
    body: "We print bespoke folded site dossiers for architecture practices, biennials, and museum campuses—delivered pre-creased in flat archival boxes from our Kyoto bindery or Basel press partner.",
  },
] as const;

export const NAV_ITEMS = [
  { href: "#folding", label: "The Sheet", code: "01" },
  { href: "#editions", label: "Editions", code: "02" },
  { href: "#systems", label: "Fold Systems", code: "03" },
  { href: "#ledger", label: "Craft Ledger", code: "04" },
  { href: "#commission", label: "Press Proof", code: "05" },
] as const;
