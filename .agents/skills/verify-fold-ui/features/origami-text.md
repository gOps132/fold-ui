# origami-text

The origami text component on the front page's stage, and the `/origami-engine` page.

## Sub-features

- `/#origami-text`: the word folds itself; a press on the paper unfolds it and another folds it.
- "Your word" with **Fold it** folds what was typed, in Latin and in Japanese letters.
- `/origami-engine`: the "Text" input accepts text; the "Crease map" style is selected (`aria-pressed="true"`); Play carries "Progress" to 1; "Copy config JSON" is present.
- No console or page errors.
- Screenshots: `origami-text-word-folded.png`, `-word-typed.png`, `-engine-played.png`.

## How to get to it (user POV)

Open `/` and choose **origami-text** in the list of components. Press the word, or type your own. `/origami-engine` is the bare engine page with Strip and Crease map styles and Play, Pause, Reverse.

## Driving it with Playwright

- The paper: `#stage canvas`. Its `aria-label` starts with the word.
- Wait for the intro first, then read `canvasHash`, click, and `settleCanvas`; compare the last picture with the first.

## Gotchas

- Do not start watching before the click: on a busy machine the watch can end before the click lands.
- `/origami-lab` is not covered by any journey.
