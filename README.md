<p align="center">
  <img src="public/brand/logo.svg" alt="fold-ui" width="56" height="56">
</p>

<p align="center">
  <a href="https://fold-ui.cedrake.dev">
    <img src="public/brand/banner.png" alt="Components for React and shadcn/ui that FOLD, the last word folded from a single strip of paper" width="100%">
  </a>
</p>

# fold-ui

Folding components for React and shadcn/ui. Drawers hinge open, headers fold away as you scroll, and sheets unfold into view. Each is one file the shadcn CLI copies into your project, built on CSS 3D transforms with shaded creases.

[Live site](https://fold-ui.cedrake.dev) · [Playground](https://fold-ui.cedrake.dev/playground) · [Issues](https://github.com/gOps132/fold-ui/issues)

## Install

You need a shadcn/ui project with Tailwind. There are no other dependencies.

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json
```

That installs every component and the origami engine. To add one at a time:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/scroll-fold-stack.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/viewport-unfold.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-text.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-svg.json
```

Or register the namespace in `components.json` and use `@fold-ui/fold-drawer`:

```json
{ "registries": { "@fold-ui": "https://fold-ui.cedrake.dev/r/{name}.json" } }
```

## Components

| Component | What it does |
| :-- | :-- |
| `FoldDrawer` | A disclosure that hinges open from one edge instead of sliding. Closed content leaves the accessibility tree. |
| `ScrollFoldStack` | A header made of flaps that fold flat, one after another, as the content under them scrolls. |
| `ViewportUnfold` | A sheet that opens out flat as it scrolls into view, and folds again as it leaves. |
| `OrigamiText` | Any string folded from one strip of paper per letter, drawn to a canvas. Drag it, flick it or tap it. |
| `OrigamiSvg` | The same paper folded into any SVG. Bad input never throws. |

A folding panel keeps its size and turns in 3D about its crease, so its paper, border and shadow turn with it. Only the layout box shrinks, by exactly what the fold hides. Nothing is scaled in 2D. With `prefers-reduced-motion` they cross-fade instead.

```tsx
const [open, setOpen] = useState(false)

<button aria-expanded={open} onClick={() => setOpen(!open)}>
  Details
</button>
<FoldDrawer open={open} flapClassName="bg-sheet">
  <SpecList />
</FoldDrawer>
```

```tsx
<OrigamiText text="Hello" preset="soft" scene={{ order: "center-out" }} />
```

## Colour

The site is printed in one combination from Sanzo Wada's *A Dictionary of Color Combinations* at a time, on a fixed paper ground. The default is No. 221: Carmine Red, Neutral Gray and Black. Set `--fold-face`, `--fold-back` and `--fold-crease` to paper your own.

## Develop

```bash
pnpm install
pnpm dev             # the site at http://localhost:3000
pnpm test            # unit tests
pnpm registry:build  # registry.json to public/r/*.json
pnpm e2e             # browser checks against BASE_URL (default http://localhost:3100)
```

## Credits

- Latin letters use Erik Demaine's [strip-folding font](https://github.com/edemaine/font-strip), MIT licensed. See `THIRD_PARTY_NOTICES`.
- Colours from [Sanzo Wada's Dictionary of Color Combinations](https://github.com/mattdesl/dictionary-of-colour-combinations).
- Registry architecture and CLI from [shadcn/ui](https://ui.shadcn.com).

## License

MIT.
