# component-demos

The three component demos on `/fixtures/motion`, a test route that no page links to: FoldDrawer (spec sheet), ScrollFoldStack (inbox), ViewportUnfold (receipt).

## Sub-features

- FoldDrawer: the "Details" button starts with `aria-expanded="false"`, and the panel (the `<dl>` inside `[data-slot="fold-drawer"]`) is hidden. Clicking it opens the drawer: the button reads "Hide details", `aria-expanded="true"`, the drawer has `data-state="open"` and `aria-hidden="false"`, and the panel and its "100 gsm, cream" line are visible. Clicking again folds it closed: the panel is hidden and `data-state="closed"`.
- ScrollFoldStack inbox: the `[data-slot="stack-demo-scroller"]` renders. The "Filter" group's "Unread" button changes the number of rows in `ul[aria-label="Messages"]`, and "All" restores the full count.
- ScrollFoldStack flaps: after scrolling through the stack, at least one `[data-slot="scroll-fold-flap-wrap"]` has `data-folded="true"`.
- ViewportUnfold receipt: "Paper & Co.", "Order 2041" and "$74.00" are visible; the sheet ends flat once in view.
- No console or page errors.
- Screenshots: `component-demos-drawer-open.png`, `component-demos-stack-unread.png`, `component-demos-unfold-in-view.png`.

## How to get to it (user POV)

Go to `/fixtures/motion`. Each article has a demo: press "Details" on the drawer, use the "Unread" filter in the inbox and scroll the stack, and scroll down to the receipt.

## Driving it with Playwright

- FoldDrawer: `#fold-drawer button` matching `^(Details|Hide details)$`, then `aria-expanded`. The panel is `#fold-drawer [data-slot="fold-drawer"] dl`, checked with `isVisible()`.
- Inbox: `#scroll-fold-stack [role="group"][aria-label="Filter"]` with `getByRole("button", { name, exact: true })`; rows in `#scroll-fold-stack ul[aria-label="Messages"] > li`. The Filter group sits inside `#scroll-fold-stack`; the scroller is `[data-slot="stack-demo-scroller"]`.
- Stack flaps: `mouse.wheel(0, 400)` a dozen times, then read `dataset.folded` on each `scroll-fold-flap-wrap`.
- Receipt: `#viewport-unfold` text. The sheet check takes the first `viewport-unfold-sheet` inside `#viewport-unfold` and polls (up to 8 s) until its computed transform is `none` or identity.

## Gotchas

- FoldDrawer keeps its closed content in the DOM (`visibility: hidden`, `inert`). Any check on the content must test the panel itself. A visibility check on the enclosing `#fold-drawer` article always passes, which is why the drawer check reads the `dl`.
- The inbox filter is checked by row count, not by button state, because the count is what a visitor sees change.
- The stack folds only when scrolled. A static screenshot taken before scrolling shows unfolded flaps.
- `scrollIntoViewIfNeeded` on the drawer button happens before the first assertion, so the drawer is in view when it is clicked.
