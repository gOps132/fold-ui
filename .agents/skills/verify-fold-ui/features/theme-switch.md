# theme-switch

The colour palette control on `/playground`, under "Colours". It changes the page ground and remembers the choice. The front page is always printed in 221.

## Sub-features

- The trigger (`button[aria-label^="Colours:"]`) opens a `role="menu"` labelled "Colour palettes", and `aria-expanded` becomes `true`.
- The menu lists one `menuitemradio` per palette in `lib/themes.ts`. The count is read from that file at run time, so adding a palette is picked up automatically.
- Choosing a palette other than the current one changes `data-theme` on `<html>`.
- The page ground changes colour: the computed `background-color` of `<html>` differs from before (it is `var(--paper)`).
- The choice is stored in `localStorage` under `fold-ui:theme`, and matches the new `data-theme`.
- Escape closes the menu, moves focus back to the trigger, and the menu is hidden.
- After a reload, the same palette is applied (ThemeScript restores it before paint).
- The playground has exactly one palette control, in the region named "Colours".
- Following the header link to `/` without a reload shows the front page in 221 at 1280 and 390 wide, and its "Open the playground for every control" link leads back to the chosen palette.
- No console or page errors.
- Screenshots: `theme-switch-menu-open.png`, `theme-switch-after-switch.png`.

## How to get to it (user POV)

On `/playground` (with no piece selected, showing Canvas settings), click the colour swatches with the palette name (for example "Lacquer") under "Colours". A menu of palettes opens. Pick one: the page ground changes. Reload to see that it stayed.

## Driving it with Playwright

- `page.locator('button[aria-label^="Colours:"]').first()` for the trigger.
- `page.locator('[role="menu"][aria-label="Colour palettes"]').first()` and `[role="menuitemradio"]` for items. The journey picks the first item whose `aria-checked` is not `"true"`.
- `document.documentElement.dataset.theme` for the current palette.
- The ground: `getComputedStyle(document.documentElement).backgroundColor`. The change is polled because the colour transitions over 0.24 s.
- `localStorage.getItem("fold-ui:theme")`.

## Gotchas

- Palette colour values are in `app/theme.css` (one `:root[data-theme="ID"]` block each). Palette ids are in `lib/themes.ts`. These two files must agree; the journey checks the count against `lib/themes.ts` only.
- The journey always picks a palette other than the current one, so the ground check compares two different colours.
- The front page has a fixed palette and no control. Its tokens apply only while the landing page is shown: Next.js keeps the page left behind in the document, hidden.
