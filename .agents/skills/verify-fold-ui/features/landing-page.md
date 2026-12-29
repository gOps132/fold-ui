# landing-page

The front page at `/`: hero, header nav, sections, the paper settings list, the word "or", the agent letter and the `/sdk` redirect.

## Sub-features

- The `h1` reads "Interface components that fold like paper."
- The header nav (`nav[aria-label="Main"]`) has Components, Playground, Install and GitHub, in that order. On a phone (below 52rem) Install is hidden and Playground stays.
- Sections `#top`, `#components`, `#element`, `#install` exist once each, and the headings "Style it from CSS", "Fold it by scrolling" and "Hand it to an agent".
- "Playground" in the header and "Open the playground for every control" under the editor both lead to `/playground`.
- After the components the order is: the editor ("Fold anything"), style, folding by scrolling, install, a folded "or", the agent letter.
- Scrolling folds the hero into the mark beside the name (`[data-dock]`).
- "All N paper settings" starts shut, opens to N rows, and Enter shuts it.
- The agent letter stays sealed until pressed, then opens as a modal. Copy puts the prompt on the clipboard and the letter returns sealed; Esc puts it back too.
- `/sdk#calendar` lands on `/#calendar`.
- At 375px, no horizontal overflow.
- At 320px and 375px, scrolled: the name and nav share one line, the docked mark sits beside the name, the headline stays painted, no horizontal overflow.
- No console errors or page errors.
- Screenshots: `landing-page-hero.png`, `-docked.png`, `-settings-open.png`, `-or.png`, `-letter-sealed.png`, `-letter-open.png`, `-mobile.png`.

## How to get to it (user POV)

Open `/` and scroll to the end. Open the settings list under Install; press the sealed letter and copy it.

## Driving it with Playwright

- The dock: clip a screenshot to the `[data-dock]` box before and after `mouse.wheel`.
- The letter: `.s-letter` has `data-sealed` while it is shut, and its `dialog` matches `:modal` while it is being read.
- The list: the button matching `/^All \d+ paper settings$/`, then the table named by it.

## Gotchas

- `scripts/e2e-sdk.mjs` covers more: the blocked copy, Close and click outside, focus moves, reduced motion, four screen sizes, the accessible "or", and that the three CSS examples draw their hearts.
- The header has no menu button. On a phone "Playground" is hidden (the link under the editor stays) and the other links stay.
