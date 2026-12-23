# foundation

The Fold Foundation showcase at `/foundation`: an uncut washi sheet opening that folds into a live interface on scroll or drag, a nine-tile folded-paper object index, nine distinct component scenes with collapsible hash-linkable reference drawers, live Wada palette/dark/grain/speed controls, a closing composite mini-page linking to `/concept`, and `/llms.txt` documentation.

## Sub-features

- Opening renders `One sheet. Nine components.`, the `fold-foundation.json` install command, and one large uncut washi sheet whose creases fold smoothly into live `FoldNav`, `FoldCard`, `FoldField`, and `FoldButton` components on native scroll or 1:1 drag.
- Object index renders 9 uneven folded-paper tiles (`[data-index-tile]`) jumping directly to each scene.
- All 11 documented sections render: `#fold-nav`, `#fold-card`, `#fold-dialog`, `#fold-menu`, `#fold-tabs`, `#fold-accordion`, `#fold-field`, `#fold-button`, `#fold-section`, `#primitives`, and `#origami-figure` (deferred solver, zero canvas on first paint), plus `#closing`.
- Per-scene `Code and props` drawers start closed, unfold on click/keyboard, and open automatically via `#<id>-reference` hash links.
- `FoldCard` turns over and swaps `inert`/`aria-hidden` between faces; controlled toggle stays synchronized.
- `FoldDialog` opens over a locked body scroll, grows when dynamic postscript content is added, stacks a second dialog with LIFO Escape dismissal, restores scroll on close, and returns focus to its trigger.
- `FoldMenu` closes sibling menus cleanly, supports Arrow/Enter keyboard selection, and returns focus on Escape.
- `FoldTabs` activates leaves with ArrowRight/Home/End and marks inactive panels `inert`.
- `FoldAccordion` keeps collapsed rows `inert` and grows cleanly when connecting stops are added while open.
- `FoldField` unfolds its opaque folded-back error slip with `aria-invalid="true"` and `aria-describedby`.
- `PaperControls` in the page masthead switches Wada palettes live (updating both `html` ground and `FoldNav` header background), toggles `html.dark`, and adjusts grain and speed.
- `/llms.txt` includes both `fold-origami` and `Fold Foundation` (`fold-foundation`).
- No horizontal overflow at 1440px, 768px, or 390px, and zero console or page errors.
- Screenshots: `foundation-hero.png`, `foundation-folded.png`, `foundation-palette.png`, `foundation-mobile.png`.

## How to get to it (user POV)

Click `Foundation` in the site header on `/` (or visit `/foundation` directly). Scroll or drag the opening sheet to fold it into working controls, click any folded object tile to jump to its scene, open `Paper` in the header to switch Wada palettes or dark mode, or follow the closing link to `/concept`.

## Driving it with Playwright

- Wait for `h1` matching `/One sheet\. Nine components\./i`.
- Use section IDs (`#index`, `#fold-nav`, `#fold-card`, `#fold-dialog`, `#fold-menu`, `#fold-tabs`, `#fold-accordion`, `#fold-field`, `#fold-button`, `#fold-section`, `#primitives`, `#origami-figure`, `#closing`) and explicit `data-testid` handles (`opening-sheet`, `opening-fold-toggle`, `paper-controls-trigger`, `palette-option-211`, `color-mode-toggle`, `open-controlled-dialog`, `open-stacked-dialog`, `accordion-grow-btn`, `field-submit-btn`).
- Verify hidden-content isolation via `el.inert && el.getAttribute("aria-hidden") === "true"`.
- Verify overflow with `document.documentElement.scrollWidth <= innerWidth` at desktop (1440px), tablet (768px), and phone (390px).

## Gotchas

- `PaperControls` lives inside a popover toggled by `[data-testid="paper-controls-trigger"]`; open it before clicking `[data-testid="palette-option-*"]` or `[data-testid="color-mode-toggle"]`.
- `OrigamiFigure` is intentionally lazy-loaded behind `[data-testid="load-origami-solver"]` so zero origami solver JavaScript loads during initial `/foundation` paint.
