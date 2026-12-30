/** One strip is 2 units wide; capitals are 5 strips tall. */
export const UNIT = 2;
export const CAP = 10;

/** Cap height in layout units; one strip is a fifth of it, as in the designed font. */
export const EM = 100;

export const STRIP = (EM / CAP) * UNIT;

/** Space between strips at progress 0, and between glyphs. */
export const GAP = 12;
