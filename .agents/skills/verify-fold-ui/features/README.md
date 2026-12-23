# fold-ui features

Each feature has a journey in `scripts/journeys.mjs`, keyed by the slug below. Run one with `verify.sh run --feature <slug>`.

| Slug | Journey covers | Route |
| --- | --- | --- |
| [`landing-page`](landing-page.md) | Hero, section nav, section presence, sheet unfold, mobile menu, overflow | `/` |
| [`theme-switch`](theme-switch.md) | Colour palette menu, ground change, persistence, keyboard close | `/` |
| [`component-demos`](component-demos.md) | FoldDrawer details, ScrollFoldStack inbox and flaps, ViewportUnfold receipt | `/` |
| [`origami-text`](origami-text.md) | Hero word self-demo, text fold and unfold, examples, `/origami-engine` | `/`, `/origami-engine` |
| [`origami-svg`](origami-svg.md) | SVG samples, description, toggle, invalid markup fallback | `/` |
| [`playground`](playground.md) | Preview play to 100%, Source switch, Shapes, Config and React outputs | `/playground` |
| [`sdk`](sdk.md) | Live element editor, problems, safe markup, CSS styling, guide and schema | `/sdk` |
| [`foundation`](foundation.md) | Fold Foundation primitives, 9 plain components, OrigamiFigure, dark mode, `/llms.txt` | `/foundation` |

Not yet covered: `/origami-lab` (see [`origami-text`](origami-text.md#gotchas)).

Each feature file has the same sections:

- **Sub-features**: what the journey checks, one line each.
- **How to get to it (user POV)**: the path a visitor takes.
- **Driving it with Playwright**: the selectors and waits the journey uses.
- **Gotchas**: what has bitten us or is easy to get wrong.
