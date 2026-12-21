# playground

The playground at `/playground`: a live preview with Play, Reverse and Progress; and generated Config and React output.

## Sub-features

- `section[aria-label="Preview"]` contains a `canvas[role="img"]`.
- Play carries the output (`<output>`) to "100%".
- The preview canvas holds still once it has played through.
- `[aria-label="Config"]` and `[aria-label="React"]` sections exist; the React output contains an `<OrigamiText` snippet.
- The palette control (`button[aria-label^="Colours:"]`) is present.
- No console or page errors.
- Screenshots: `playground-played.png`, `playground-outputs.png`.

## How to get to it (user POV)

Open `/playground` from the header. Press Play to watch the preview fold; drag Progress to scrub it. Read the generated Config and React code below.

## Driving it with Playwright

- Progress value: `page.locator('input[type="range"]').first()`. The label wraps the output, so `getByLabel("Progress")` does not match exactly.
- Output percent: `page.locator("output").first()`; wait for its text to be "100%".

## Gotchas

- Progress is an `<input type="range">` inside a `<label>` that also holds the `<output>`. `getByLabel("Progress", { exact: true })` did not match it in practice, so the journey finds the range input directly.
- The palette control is only checked for presence here; the full palette menu is covered by `theme-switch` on `/`.
