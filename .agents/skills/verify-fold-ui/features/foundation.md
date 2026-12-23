# foundation

The Fold Foundation documentation page at `/foundation`: plain building blocks, all nine CSS 3D components, standalone `OrigamiFigure`, light and dark paper mode, live keyboard/focus/inert checks, and `/llms.txt` documentation.

## Sub-features

- Hero renders `Fold Foundation`, install command for `fold-foundation.json`, and links to `/concept` and `/llms.txt`.
- All 11 documented sections render: `#primitives`, `#fold-button`, `#fold-nav`, `#fold-card`, `#fold-dialog`, `#fold-accordion`, `#fold-tabs`, `#fold-menu`, `#fold-field`, `#fold-section`, and `#origami-figure`.
- `FoldCard` turns over on click and swaps `inert` and `aria-hidden` between its front and back faces; controlled toggle stays synchronized.
- `FoldDialog` opens over a locked body scroll, grows when dynamic content is added, stacks a second dialog with LIFO Escape dismissal, restores scroll on close, and returns focus to its trigger.
- `FoldAccordion` keeps collapsed rows `inert`, grows cleanly when extra content is added while open, and moves header focus with Arrow keys.
- `FoldTabs` activates tabs with ArrowRight/Home/End and marks inactive panels `inert`.
- `FoldMenu` closes Menu A when Menu B opens, dismisses on Escape, and returns focus to the active menu trigger.
- `FoldField` unfolds its validation slip with `aria-invalid="true"` and `aria-describedby`.
- Dark paper toggle flips `html.dark` and updates the page surface background.
- `/llms.txt` includes both `fold-origami` and `Fold Foundation` (`fold-foundation`).
- No horizontal overflow at 1440px, 768px, or 390px, and zero console or page errors.
- Screenshots: `foundation-hero.png`, `foundation-dark.png`, `foundation-dialog-open.png`, `foundation-mobile.png`.

## How to get to it (user POV)

Click `Foundation` in the site header on `/` (or visit `/foundation` directly). Try the live controls, toggle light/dark paper mode, or jump to `/concept` to see all pieces composed into a full page.

## Driving it with Playwright

- Wait for `h1` with text `Fold Foundation`.
- Use section IDs (`#fold-card`, `#fold-dialog`, `#fold-accordion`, `#fold-tabs`, `#fold-menu`, `#fold-field`) and explicit `data-testid` handles (`open-dialog-1`, `open-dialog-2`, `dialog-toggle-height`, `accordion-toggle-extra`, `field-validate-btn`, `color-mode-toggle`).
- Verify hidden-content isolation via `el.inert && el.getAttribute("aria-hidden") === "true"`.
- Verify overflow with `document.documentElement.scrollWidth <= innerWidth` at desktop (1440px), tablet (768px), and phone (390px).

## Gotchas

- `FoldDialog` uses a ref-counted body scroll lock (`useBodyScrollLock`): if two dialogs are open, closing only the topmost dialog must keep `document.body.style.overflow === "hidden"` until the first dialog also closes.
- `FoldMenu` checks `document.activeElement` before returning focus to its trigger so clicking a sibling menu on the same page transfers focus smoothly instead of snapping back to the first menu.
