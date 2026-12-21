# origami-svg

The SVG folding section: sample shapes, the markup box, the live description, the fold/unfold toggle, and the fallback for invalid markup.

## Sub-features

- Sample buttons (Ring, and the others) set `aria-pressed="true"` on the one chosen.
- The live description (`p[aria-live="polite"]`) reports shapes, points and strips for a valid sample (the text is built in `components/landing/svg-playground.tsx`; the journey matches the words, not the numbers).
- The canvas (`canvas[role="img"]`) is labelled with the chosen sample name ("The Ring, folded from paper strips").
- The `[data-slot="origami-svg-toggle"]` button folds the shape: the canvas picture changes and settles.
- Invalid markup ("this is not svg") gives the fallback text and ends with "so it folds a plain square instead."
- No console or page errors.
- Screenshots: `origami-svg-ring-folded.png`, `origami-svg-ring-toggled.png`, `origami-svg-invalid-fallback.png`.

## How to get to it (user POV)

On `/`, scroll to "Origami SVG". Pick a sample, or edit the "SVG markup" box. Read the line under the box. Press the toggle to fold or unfold the shape.

## Driving it with Playwright

- Samples: `section.getByRole("button", { name: "Ring", exact: true })`, then `aria-pressed`.
- Description: `section.locator('p[aria-live="polite"]')`. Do not use the first `[aria-live]` on the page; it is not this one.
- Markup: `section.getByLabel("SVG markup")`.
- Toggle: `[data-slot="origami-svg-toggle"]`, with `settleCanvas` on `#origami-svg canvas` started before the click.

## Gotchas

- The description text is built by `describe()` in `svg-playground.tsx`. A valid sample must produce the words "shape", "point" and "strip" for the check to pass; if the wording changes, update the journey.
- The toggle's label changes between Fold and Unfold, like the text section. The journey only checks that the canvas moves and settles.
