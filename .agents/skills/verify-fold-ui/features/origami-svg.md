# origami-svg

SVG folding: a shape piece on the `/playground` canvas, and the `OrigamiSvg` component on `/fixtures/motion`.

## Sub-features

- On `/playground` with the Shape piece selected, the Ring sample sets `aria-pressed="true"`.
- The description under the shapes reports panels, and the Detail group reports islands and holes.
- Markup that is not SVG falls back to a square sheet and says so.
- The `OrigamiSvg` canvas is labelled with its shape, and its Fold / Unfold button moves it to a new picture that settles.
- No console or page errors.
- Screenshots: `origami-svg-ring.png`, `-invalid-fallback.png`, `-ring-toggled.png`.

## How to get to it (user POV)

Open `/playground`, click the Shape piece on the canvas, pick a shape or paste markup into "SVG markup or an emoji".

## Driving it with Playwright

- Select the starter Shape piece with `page.locator(".c-grab").nth(1).click()`.
- `getByRole("list", { name: "Shapes" })` for the samples, the textbox "SVG markup or an emoji" for the markup, and open the `Detail` group for `Islands` and `Holes`.
- The toggle on `/fixtures/motion`: `[data-slot="origami-svg-toggle"]`, with `settleCanvas` on `#origami-svg canvas`.

## Gotchas

- Description numbers change with the engine; the journey matches the words.
- `scripts/e2e-svg.mjs` checks the canvas SVG mode more deeply.
