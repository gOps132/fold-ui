# fold-ui features

Each feature has a journey in `scripts/journeys.mjs`, keyed by the slug below. Run one with `verify.sh run --feature <slug>`.

| Slug | Journey covers | Route |
| --- | --- | --- |
| [`landing-page`](landing-page.md) | Hero and its dock, header nav, sections, settings list, agent letter, `/sdk` redirect, overflow | `/` |
| [`theme-switch`](theme-switch.md) | Colour palette menu, ground change, persistence, keyboard close | `/playground/editor` |
| [`component-demos`](component-demos.md) | FoldDrawer details, ScrollFoldStack inbox and flaps, ViewportUnfold receipt | `/fixtures/motion` |
| [`origami-text`](origami-text.md) | Word on the stage, fold and unfold, your own word, `/origami-engine` | `/`, `/origami-engine` |
| [`origami-svg`](origami-svg.md) | SVG samples, description, invalid markup fallback, `OrigamiSvg` toggle | `/playground/editor`, `/fixtures/motion` |
| [`playground`](playground.md) | Preview play to 100%, Fold switch, Shapes, Config and React outputs | `/playground/editor` |
| [`canvas`](canvas.md) | Add, move, fold, delete, code, reload, phone | `/playground` |
| [`sdk`](sdk.md) | Live element editor, problems, safe markup, CSS styling, guide and schema | `/` |
| [`components`](components.md) | All 18 components from the index, hash links, `/llms.txt` | `/` |

Not yet covered: `/origami-lab` (see [`origami-text`](origami-text.md#gotchas)).

Each feature file has the same sections:

- **Sub-features**: what the journey checks, one line each.
- **How to get to it (user POV)**: the path a visitor takes.
- **Driving it with Playwright**: the selectors and waits the journey uses.
- **Gotchas**: what has bitten us or is easy to get wrong.
