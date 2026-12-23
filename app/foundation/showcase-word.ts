/**
 * Pure input normalization and unfold-then-fold state machine for the
 * interactive opening word/emoji showcase.
 */

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("en", { granularity: "grapheme" })
    : null;

/**
 * Trim and cap a showcase word to `maxGraphemes` grapheme clusters so emoji
 * (surrogate pairs and ZWJ sequences) are never split and the word always fits.
 */
export function normalizeShowcaseWord(raw: string, maxGraphemes = 8): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (segmenter) {
    const out: string[] = [];
    for (const { segment } of segmenter.segment(trimmed)) {
      out.push(segment);
      if (out.length >= maxGraphemes) break;
    }
    return out.join("").trim();
  }
  return Array.from(trimmed).slice(0, maxGraphemes).join("").trim();
}

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

/**
 * Returns true when `raw` is a single emoji grapheme cluster so the opening
 * band can size a solitary emoji to fill its full vertical height.
 */
export function isSingleEmoji(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const graphemes = segmenter
    ? Array.from(segmenter.segment(trimmed), (entry) => entry.segment)
    : Array.from(trimmed);
  return graphemes.length === 1 && EMOJI_PATTERN.test(graphemes[0]);
}

export type WordTransitionAction =
  | "none"
  | "fold"
  | "unfold"
  | "swap-and-fold";

export type WordTransitionSnapshot = {
  action: WordTransitionAction;
  shown: string;
  pending: string | null;
  empty: boolean;
  goal: 0 | 1;
};

const FLAT_THRESHOLD = 0.06;

/**
 * Coordinates unfolding the current paper before folding a newly requested
 * word or emoji. Latest request always wins during fast typing or rapid picks;
 * empty input unfolds the existing paper cleanly without clearing the glyph.
 */
export function createWordTransition(initialWord: string) {
  let shown = initialWord;
  let pending: string | null = null;
  let empty = initialWord.length === 0;
  let goal: 0 | 1 = empty ? 0 : 1;

  const snap = (action: WordTransitionAction): WordTransitionSnapshot => ({
    action,
    shown,
    pending,
    empty,
    goal,
  });

  return {
    state: (): WordTransitionSnapshot => snap("none"),

    request(nextRaw: string, currentProgress: number): WordTransitionSnapshot {
      const next = normalizeShowcaseWord(nextRaw);

      if (!next) {
        pending = null;
        empty = true;
        goal = 0;
        return snap(currentProgress <= FLAT_THRESHOLD ? "none" : "unfold");
      }

      empty = false;

      // Same word as currently displayed
      if (next === shown && pending === null) {
        if (currentProgress < 0.95) {
          goal = 1;
          return snap("fold");
        }
        goal = 1;
        return snap("none");
      }

      // Already unfolded flat: swap immediately and fold in
      if (currentProgress <= FLAT_THRESHOLD) {
        shown = next;
        pending = null;
        goal = 1;
        return snap("swap-and-fold");
      }

      // Otherwise record latest desired word and unfold current paper first
      pending = next;
      goal = 0;
      return snap("unfold");
    },

    tick(currentProgress: number): WordTransitionSnapshot {
      if (empty) {
        return snap("none");
      }
      if (pending !== null && currentProgress <= FLAT_THRESHOLD) {
        shown = pending;
        pending = null;
        goal = 1;
        return snap("swap-and-fold");
      }
      return snap("none");
    },
  };
}
