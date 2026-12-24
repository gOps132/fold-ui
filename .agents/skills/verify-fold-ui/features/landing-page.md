# landing-page

The front page at `/`: hero, header nav, sections, the paper settings list, the agent letter and the `/sdk` redirect.

## Sub-features

- The `h1` reads "Interface components that fold like paper."
- The header nav (`nav[aria-label="Main"]`) has Components, Write your own, Install and GitHub.
- Sections `#top`, `#components`, `#element`, `#install` exist once each, and the headings "Style it from CSS", "Fold it by scrolling" and "Hand it to an agent".
- Scrolling folds the hero into the mark beside the name (`[data-dock]`).
- "All N paper settings" starts shut, opens to N rows, and Enter shuts it.
- The agent letter opens when reached, Copy puts the prompt on the clipboard and seals it, the seal opens it again.
- `/sdk#calendar` lands on `/#calendar`.
- At 375px, no horizontal overflow.
- No console errors or page errors.
- Screenshots: `landing-page-hero.png`, `-docked.png`, `-settings-open.png`, `-letter-open.png`, `-letter-sealed.png`, `-mobile.png`.

## How to get to it (user POV)

Open `/` and scroll to the end. Open the settings list under Install; copy the letter and press its seal.

## Driving it with Playwright

- The dock: clip a screenshot to the `[data-dock]` box before and after `mouse.wheel`.
- The letter: `.s-letter` has `data-sealed` while it is shut.
- The list: the button matching `/^All \d+ paper settings$/`, then the table named by it.

## Gotchas

- `scripts/e2e-sdk.mjs` covers more: the blocked copy, focus moves, reduced motion, 1440 and 390 px, and that the three CSS examples draw their hearts.
- The header has no menu button. On a phone "Write your own" is hidden and the other links stay.
