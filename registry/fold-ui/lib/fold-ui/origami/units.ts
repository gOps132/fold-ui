import { CAP, UNIT } from "./strip";

/** Cap height in layout units; one strip is a fifth of it, as in the designed font. */
export const EM = 100;

export const STRIP = (EM / CAP) * UNIT;

/** Space between strips at progress 0, and between glyphs. */
export const GAP = 12;
