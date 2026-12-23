/**
 * Pure domain model and validation for Moment 4: Otake Paper Mill Sample Dispatch.
 */

export type PaperStockId = "kozo" | "mitsumata" | "gampi";
export type SampleFormatId = "a4-folio" | "b5-postcard" | "letter-trifold";

export type PaperStock = {
  id: PaperStockId;
  name: string;
  weight: string;
  origin: string;
  summary: string;
  grain: string;
  sizing: string;
  batch: string;
  drying: string;
  leadTime: string;
};

export type SampleFormat = {
  id: SampleFormatId;
  label: string;
  dimensions: string;
  foldNote: string;
};

export const PAPER_STOCKS: readonly PaperStock[] = [
  {
    id: "kozo",
    name: "Kozo Natural",
    weight: "48 gsm",
    origin: "Echizen vat 04",
    summary: "Long mulberry bast fibres beaten by hand on cedar planks. Holds a crisp fold line without cracking.",
    grain: "Long grain (parallel to 297 mm spine)",
    sizing: "Tororo-aoi root mucilage, unsized surface",
    batch: "Batch 26-K04 · pH 7.4 neutral",
    drying: "Brushed onto south-facing pine boards overnight",
    leadTime: "Ships from Fukui in 2 business days",
  },
  {
    id: "mitsumata",
    name: "Mitsumata Cream",
    weight: "62 gsm",
    origin: "Echizen vat 09",
    summary: "Shorter, silken inner bark with a warm ivory tone. Takes fountain ink cleanly without feathering.",
    grain: "Short grain (supple hinge along fold)",
    sizing: "Light nikawa gelatin wash for ink holdout",
    batch: "Batch 26-M11 · pH 7.2 archival",
    drying: "Air-cured on hinoki slats for 14 hours",
    leadTime: "Ships from Fukui in 2 business days",
  },
  {
    id: "gampi",
    name: "Gampi Thin",
    weight: "38 gsm",
    origin: "Echizen vat 02",
    summary: "Dense, luminous wild mountain shrub fibre with a natural sheen and quiet, papery snap.",
    grain: "Tight cross-laid sugeta screen",
    sizing: "Natural hemicellulose, zero added alum",
    batch: "Batch 26-G07 · pH 7.6 archival",
    drying: "Pressed cold under cedar weights, then sun-dried",
    leadTime: "Ships from Fukui in 3 business days",
  },
] as const;

export const SAMPLE_FORMATS: readonly SampleFormat[] = [
  {
    id: "a4-folio",
    label: "A4 Folio",
    dimensions: "210 x 297 mm",
    foldNote: "Scored once down the centre",
  },
  {
    id: "b5-postcard",
    label: "B5 Specimen Pack",
    dimensions: "182 x 257 mm",
    foldNote: "Three flat deckle-edge sheets",
  },
  {
    id: "letter-trifold",
    label: "Letter Tri-fold",
    dimensions: "216 x 279 mm",
    foldNote: "C-folded inside an Echizen sleeve",
  },
] as const;

export type DispatchState = {
  stockId: PaperStockId;
  formatId: SampleFormatId;
  recipient: string;
  address: string;
};

export type DispatchErrors = {
  recipient?: string;
  address?: string;
};

export type DispatchOrder = {
  referenceCode: string;
  stockId: PaperStockId;
  stockName: string;
  weight: string;
  formatId: SampleFormatId;
  formatLabel: string;
  dimensions: string;
  recipient: string;
  address: string;
};

export function createInitialDispatchState(): DispatchState {
  return {
    stockId: "kozo",
    formatId: "a4-folio",
    recipient: "",
    address: "",
  };
}

export function validateDispatchForm(input: {
  recipient: string;
  address: string;
}): DispatchErrors {
  const errors: DispatchErrors = {};
  if (input.recipient.trim().length < 2) {
    errors.recipient = "Enter a recipient name for the sample envelope.";
  }
  if (input.address.trim().length < 5) {
    errors.address = "Enter a studio or street address so the mill can post your sheet.";
  }
  return errors;
}

export function submitDispatchOrder(input: DispatchState): DispatchOrder {
  const stock =
    PAPER_STOCKS.find((item) => item.id === input.stockId) ?? PAPER_STOCKS[0];
  const format =
    SAMPLE_FORMATS.find((item) => item.id === input.formatId) ?? SAMPLE_FORMATS[0];
  const recipient = input.recipient.trim();
  const address = input.address.trim();

  // Deterministic, readable mill slip code derived from selection + recipient
  const seed = `${stock.id}:${format.id}:${recipient}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
  }
  const code = `OTK-${String(1000 + Math.abs(hash)).slice(0, 4)}`;

  return {
    referenceCode: code,
    stockId: stock.id,
    stockName: stock.name,
    weight: stock.weight,
    formatId: format.id,
    formatLabel: format.label,
    dimensions: format.dimensions,
    recipient,
    address,
  };
}
