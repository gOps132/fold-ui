# landing-page

The home page at `/`: hero, section navigation, sections present, the sheet-unfold behaviour as sections come on screen, and the mobile menu.

## Sub-features

- Hero title reads "Components for React and shadcn/ui that" (the `fold` word is screen-reader text folded into the same heading).
- Section nav (`nav[aria-label="Sections"]`) lists Components, Origami text, Origami SVG, Install.
- Sections `#top`, `#components`, `#origami-text`, `#origami-svg`, `#install` exist once each; component articles `#fold-drawer`, `#scroll-fold-stack`, `#viewport-unfold` exist.
- Clicking a section link sets `aria-current="true"` on that link.
- Sheets that are on screen after the Origami text jump are flat (computed transform `none` or identity).
- At 375px, no horizontal overflow.
- Mobile "Menu" button opens the `nav[aria-label="Menu"]` drawer: the nav is visible and has 7 links. Escape closes it: the nav is hidden and `aria-expanded` returns to `false`.
- No console errors or page errors on desktop or mobile.
- Screenshots: `landing-page-hero.png`, `landing-page-components-in-view.png`, `landing-page-origami-text-in-view.png`, `landing-page-menu-open.png`.

## How to get to it (user POV)

Open `/`. The top of the page shows the hero. Click a link in the header nav to jump to a section. At narrow widths, the header shows a "Menu" button instead of the links.

## Driving it with Playwright

- `page.locator("#hero-title").textContent()` for the title.
- `nav[aria-label="Sections"] a` with `hasText` to click a link; then wait for `a[aria-current="true"]`.
- Sheets are siblings of the sections, not ancestors (`#components` is not inside any `[data-slot="viewport-unfold-sheet"]`). The flatness check looks at every sheet whose box meets the viewport and waits for all of them to be flat: `onScreenSheetsFlat` in `journeys.mjs`.
- Mobile: `getByRole("button", { name: "Menu", exact: true })`, then `nav[aria-label="Menu"]`. Check visibility with `isVisible()`, not `count()`: the nav stays in the DOM when closed.
- Overflow: `document.documentElement.scrollWidth - innerWidth` must be ≤ 0.

## Gotchas

- Scrolling a sheet section into view starts its fold. The flatness check waits (up to 8 s) instead of sampling once.
- The sheets are the 38° / 76° sheets from `components/landing/sections.tsx`. Their inline `rotateX(...)` is the starting state; "flat" means the computed transform, not the inline style.
- `scroll-behavior: smooth` is set on `html`, so a nav jump takes a moment. Waits are polled, not fixed sleeps.
