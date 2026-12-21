# origami-text

The origami text component: the hero word that folds itself, the "Your text" section with Fold/Unfold and examples, and the `/origami-engine` page.

## Sub-features

- Hero word (`[aria-label="Fold the word"]`) reaches `aria-pressed="true"` by itself within 15 s (the self-demo).
- The section's intro fold (it runs when the section scrolls in) settles before any click.
- Typing "Hello" in "Your text" sets the input value.
- The Fold/Unfold toggle reads "Fold" or "Unfold" (the label reflects formed state). Clicking it animates the canvas (picture changes) and settles; the label flips; a second click reverses both.
- An Examples chip ("折り紙") replaces the input text.
- `/origami-engine`: the "Text" input accepts text; the "Crease map" style is selected (`aria-pressed="true"`); Play carries "Progress" to 1; "Copy config JSON" is present.
- No console or page errors on both pages.
- Screenshots: `origami-text-hero-folded.png`, `origami-text-text-typed.png`, `origami-text-text-first-state.png`, `origami-text-text-second-state.png`, `origami-text-engine-played.png`.

## How to get to it (user POV)

On `/`, the hero word folds on its own. Scroll to "Origami text": type in "Your text", press Fold, press Unfold. Use the example chips for other scripts. `/origami-engine` is the bare engine page with Strip and Crease map styles and Play, Pause, Reverse.

## Driving it with Playwright

- Canvases are sampled with `toDataURL` (`canvasHash` / `settleCanvas` in `journeys.mjs`). The fold is "moved" if the hash changes, "settled" if it holds for four samples.
- Wait for the intro first: `settleCanvas` on `#origami-text canvas` before the first click. Then start watching, then click.
- Toggle: `section.getByRole("button", { name: /^(Fold|Unfold)$/ }).first()`.
- Engine page: `getByLabel("Text", { exact: true })`, `getByRole("button", { name: "Crease map", exact: true })`, `getByLabel("Progress", { exact: true })` (an input with an aria-label).

## Gotchas

- Clicking Fold while the intro is still running reverses the intro, so the journey waits for it to settle. A user who clicks during the intro sees the same reversal; that is intended behaviour (`toggle` in `use-origami.ts` reverses mid-flight).
- The label is driven by progress crossing 0.5, not by the click. Check the label after the canvas settles.
- `/origami-lab` (five modes, 2200 ms animation) is not covered. Add a journey before claiming it works.
- The engine page's Progress input has an aria-label; the playground's Progress input does not (see `playground.md`).
