# playground

The playground at `/playground/editor` (the single fold editor): a live preview with Play, Reverse and Progress; the Fold switch (Text, SVG or Chain); Shapes in SVG mode; and generated Config and React output.

## Sub-features

- `section[aria-label="Preview"]` contains a `canvas[role="img"]`.
- Every preset, the one already chosen included, folds the paper again from flat and ends folded, with reduced motion too (as a cross-fade). Play at 100% does the same, and presets picked quickly end in one still, folded picture.
- The Fold group (fieldset with legend "Fold", read by screen readers only) switches to SVG: the "SVG" button gets `aria-pressed="true"`, and the Shapes list (`[aria-label="Shapes"]`) appears. The journey switches back to Text afterwards.
- Play carries the output (`<output>`) to "100%".
- The preview canvas holds still once it has played through.
- `[aria-label="Config"]` and `[aria-label="React"]` sections exist; the React output contains an `<OrigamiText` or `<OrigamiSvg` snippet.
- The palette control (`button[aria-label^="Colours:"]`) is present.
- The page title is read by screen readers only.
- In SVG mode the View group (Tilt, Turn, "Drag to look around", "Straight above") changes the angle the paper is seen from. The React output gains `view` and `orbit` only when they are set.
- Shapes not seen before are worked out in the background. The hint under the preview and the SVG panel then read "Working out the folds…", the Save buttons are disabled, and the paper from before (or a flat sheet) stays in view. The page keeps running: with thirty circles no task holds it up for half a second.
- "Fold on a table" in the View group puts a shadow under the paper and adds `surface="table"` to the React output. It is hidden in Cut mode.
- The Steps group (SVG and Chain) styles one moment of the fold. Choosing Sheet, Strip or Figure moves the preview there; the outputs gain `steps` once something is set. Cut mode has no Strip.
- Text has a Font group ("Paper strips", listed faces, or a typed name) and "Add 🦊"-style emoji buttons. Choosing a font changes the picture and adds `font` to the React output; "Paper strips" removes it. In Chain, "Add text" uses the chosen font and an emoji button adds that emoji as a target.
- With "Drag to look around" on, the canvas has `role="application"`; dragging right lowers Turn and Home restores the picture from straight above.
- The Save group: "Save picture" downloads `fold.png` (2048 pixels on the long side, no background) and leaves the preview as it was. "Save video" plays the whole fold and downloads `fold.mp4` or `fold.webm`, whichever the browser can record; its last frame matches the preview. Hiding the page while recording holds both the paper and the recording, and a setting changed while recording carries on to the end: the video always has the whole fold. While recording, the button is "Stop and save". The line below says what happened.
- No console or page errors.
- Screenshots: `playground-played.png`, `playground-outputs.png`, `playground-on-a-table.png`, `playground-complex.png`, `playground-looked-around.png`, `playground-styled-strip.png`, `playground-font.png`, `playground-emoji.png`, `playground-saved.png`.

## How to get to it (user POV)

Open `/playground`, then "Single fold editor" in its header. Press Play to watch the preview fold; drag Progress to scrub it. Choose Text or SVG under Fold. Save a picture or a video of the fold under Save. Read the generated Config and React code below.

## Driving it with Playwright

- Fold buttons: `page.getByRole("group", { name: "Fold", exact: true }).getByRole("button", { name: "SVG", exact: true })`.
- Progress value: `page.locator('input[type="range"]').first()`. The label wraps the output, so `getByLabel("Progress")` does not match exactly.
- Output percent: `page.locator("output").first()`; wait for its text to be "100%".

## Gotchas

- Shapes only renders in SVG source mode. The journey switches first.
- Progress is the first range input on the page, inside a `<label>`; its `<output>` follows. The journey finds the input directly.
- The palette control is only checked for presence here; the full palette menu is covered by `theme-switch`, also on `/playground/editor`.
