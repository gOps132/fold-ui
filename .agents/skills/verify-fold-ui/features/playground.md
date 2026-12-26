# playground

The playground canvas at `/playground`: selecting any piece shows Play, Fold/Unfold, Progress scrub, Presets, Paper, Light, Motion, View, Steps, Detail, and Take it with you (Copy React, Copy JSON, Save picture, Save video). `/playground/editor` redirects permanently to `/playground`.

## Sub-features

- `/playground/editor` redirects to `/playground` and the page has no editor tabs.
- Every preset, the one already chosen included, folds the selected text piece again from flat and ends folded, with reduced motion too (as a cross-fade). Play at 100% does the same, and presets picked quickly end in one still, folded picture.
- Play carries the output (`<output>`) to "100%".
- The selected canvas holds still once it has played through.
- Take it with you offers Copy React and Copy JSON; Copy React shows an `<OrigamiText` or `<OrigamiSvg` snippet.
- The palette control (`button[aria-label^="Colours:"]`) is present on the canvas settings panel.
- The page title is read by screen readers only.
- On a shape piece, the Shapes list (`[aria-label="Shapes"]`) is present, and the View group (Tilt, Turn, "Drag to look around", "Straight above") changes the angle the paper is seen from. The React output gains `view` and `orbit` only when they are set.
- Shapes not seen before are worked out in the background. The shape panel reads "Working out the folds…", Save picture is disabled, and the paper from before (or a flat sheet) stays in view. The page keeps running: with thirty circles no task holds it up for half a second.
- "On a table" in the View group puts a shadow under the paper and adds `surface="table"` to the React output. It is hidden with cut paper.
- The Steps group (shape, sequence, and morphed text) styles one moment of the fold. Adding Strip moves the piece there; the React output gains `steps` once something is set. Cut paper has no Strip.
- Text has a Font group ("Paper strips", listed faces, or a typed name) and "Add 🦊"-style emoji buttons. Choosing a font changes the picture and adds `font` to the React output; "Paper strips" removes it.
- With "Drag to look around" on, the selected canvas has `role="application"`; dragging right lowers Turn and Home restores the picture from straight above.
- Under Take it with you: "Save picture" downloads `fold.png` (2048 pixels on the long side, no background) and leaves the piece as it was. "Save video" plays the whole fold and downloads `fold.mp4` or `fold.webm`, whichever the browser can record; its last frame matches the piece. Hiding the page while recording holds both the paper and the recording, and a setting changed while recording carries on to the end: the video always has the whole fold. While recording, the button is "Stop and save". The line below says what happened.
- No console or page errors.
- Screenshots: `playground-played.png`, `playground-outputs.png`, `playground-on-a-table.png`, `playground-complex.png`, `playground-looked-around.png`, `playground-styled-strip.png`, `playground-font.png`, `playground-emoji.png`, `playground-saved.png`.

## How to get to it (user POV)

Open `/playground`. Click any piece on the canvas to open its settings on the right. Press Play or drag Progress to scrub it, apply presets, open View, Steps, or Detail to tune it, and copy React/JSON or save a picture or video under Take it with you.

## Driving it with Playwright

- Starter pieces: `.c-grab` nth(0) is Text, nth(1) is Shape, nth(2) is Sequence; the selected piece is `.c-fold[data-selected]`.
- Collapsible groups (`View`, `Steps`, `Detail`, `Light`, `Motion`) start closed; click the group trigger button (`aria-expanded="false"`) to open them.
- Progress slider: `settings.getByLabel("Progress")` and its output `settings.locator("output").first()`.

## Gotchas

- The palette control sits on Canvas settings (visible when no piece is selected); the full palette menu is covered by `theme-switch`, also on `/playground`.
