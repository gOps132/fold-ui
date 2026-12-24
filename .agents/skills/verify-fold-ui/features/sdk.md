# Origami SDK

## Sub-features

- **Live editor**: samples and typed markup drive one `<fold-origami>`; edits restyle it without starting the fold again.
- **Problems**: `element.problems` is listed under the editor in plain words.
- **Safe markup**: scripts, event handlers and outside addresses are dropped before the markup reaches the page.
- **CSS**: `--fold-*` properties restyle the paper, and three examples differ only by them.
- **Scrolling**: `scroll` folds the paper as the page scrolls; a tall section with a sticky paper holds it still meanwhile.
- **For agents**: `/llms.txt` serves `docs/origami-sdk.md`, `/origami.schema.json` serves the options.

## How to get to it (user POV)

Open `/` and scroll to "Write it yourself", or choose **Write your own** in the header. `/sdk` redirects to `/`. The component stage above has its own [journey](components.md).

## Driving it with Playwright

- The paper: `#element .s-stage fold-origami`. Read `el.progress` and `el.problems` with `evaluate`.
- The markup: `getByRole("textbox", { name: "HTML" })`. Changes apply after a 250 ms pause.
- The problems: `#element .s-says`.
- Samples are buttons with `aria-pressed`, such as **Drawing**, **Every step** and **Mistakes**.

## Gotchas

- The paper in `[data-scroll-track]` follows the scroll position at once, so read `el.progress` one frame after scrolling.
- The canvas is in the element's shadow root. `canvasHash` cannot see it: read `el.shadowRoot.querySelector("canvas")`.
- The editor, the CSS screen and the scroll paper are built only once they are near. Scroll to each section first.
- `autoplay` waits until the paper is on screen. Scroll to it before waiting for progress.
- Choosing a sample makes a new element; typing changes the one that is there. Event listeners are lost on a new sample.
- `el.ready` is `false` while shapes are worked out in the background; wait for it before reading `el.report` or comparing pictures.
