# origami-svg

SVG folding: the playground's SVG mode, and the `OrigamiSvg` component on `/fixtures/motion`.

## Sub-features

- On `/playground` with Fold set to "SVG", the Ring sample sets `aria-pressed="true"`.
- The description under the shapes reports panels, islands and holes.
- Markup that is not SVG falls back to a square sheet and says so.
- The `OrigamiSvg` canvas is labelled with its shape, and its Fold / Unfold button moves it to a new picture that settles.
- No console or page errors.
- Screenshots: `origami-svg-ring.png`, `-invalid-fallback.png`, `-ring-toggled.png`.

## How to get to it (user POV)

Open `/playground`, choose **SVG**, pick a shape or paste markup into "SVG markup".

## Driving it with Playwright

- `getByRole("list", { name: "Shapes" })` for the samples, the textbox "SVG markup" for the markup.
- The toggle: `[data-slot="origami-svg-toggle"]`, with `settleCanvas` on `#origami-svg canvas`.

## Gotchas

- Description numbers change with the engine; the journey matches the words.
- `scripts/e2e-svg.mjs` checks the playground's SVG mode more deeply.
