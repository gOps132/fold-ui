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

[Live site](https://fold-ui.cedrake.dev) · [Component docs](docs/fold-foundation.md#each-component) · [Playground](https://fold-ui.cedrake.dev/playground) · [Issues](https://github.com/gOps132/fold-ui/issues)

## Install

You need a shadcn/ui project with Tailwind. There are no other dependencies.

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json
```

That installs the 18 components on the front page (button, card, dialog, drawer, menu, tabs, accordion, field, select, checkbox, switch, number, calendar, tooltip, toast, progress, text and figure), plus the nav, the section, the scroll and SVG folds and the origami engine. Each one's install command, usage and props are in [docs/fold-foundation.md](docs/fold-foundation.md#each-component). To add one at a time:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/scroll-fold-stack.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/viewport-unfold.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-text.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-svg.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-chain.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-sdk.json
```

Or register the namespace in `components.json` and use `@fold-ui/fold-drawer`:

```json
{ "registries": { "@fold-ui": "https://fold-ui.cedrake.dev/r/{name}.json" } }
```

## Scroll and origami components

Beyond the 18, these are installed one at a time.

| Component | What it does |
| :-- | :-- |
| `FoldDrawer` | A disclosure that hinges open from one edge instead of sliding. Closed content leaves the accessibility tree. |
| `ScrollFoldStack` | A header made of flaps that fold flat, one after another, as the content under them scrolls. |
| `ViewportUnfold` | A sheet that opens out flat as it scrolls into view, and folds again as it leaves. |
| `OrigamiText` | Any string folded from strips of paper, in the built-in letters or any font, emoji included, drawn to a canvas. Drag it, flick it or tap it. |
| `OrigamiSvg` | Any SVG folded out of a shared standard start sheet (`square`, `strip`, `diamond`) via hinged paper panels. Supports `fold` and `cut` modes; bad input never throws. |
| `OrigamiChain` | Morphs paper through an ordered chain of letters, SVGs, and standard shapes (`A → B → C → D → E`) over progress `0..n-1`. |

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

### Origami SVG & Chains

`OrigamiSvg` and `OrigamiChain` fold any SVG, letter, or standard shape out of a shared standard start shape (`square`, `strip`, `diamond`, or a custom registered shape) so every target begins from the exact same flat sheet rather than a shape-specific crumpled blob.

- **Standard start shapes & area rule**: every standard sheet has canonical area `10,000` (`1 em²`: a `100 × 100` square, a `500 × 20` letter strip, or a `100 × 100` diamond). Targets scale uniformly toward a `55%` reference area clamped to the sheet's safe inscribed bounds; in `fold` mode (default), 100% of unused paper is conserved as tucked hidden layers behind visible panels (area conserved within `< 1e-6`, hinge gaps `< 1e-12`, 3D rotations only).
- **Unified targets & chains**: letters and SVGs use the same `OrigamiTarget` format (`textTarget`, `svgTarget`, `standardTarget`), so a letter can fold to any SVG and back, or through multi-step chains (`A → B → C → D → E`) over progress `0..n-1`.
- **Fonts and emoji**: `textTarget("Fold", undefined, { font: { family: "Georgia" } })` folds text in any font the page can use, and `textTarget("🦊")` keeps the emoji's colours. `OrigamiText` takes the same `font`. See [docs/origami-svg.md](docs/origami-svg.md#fonts-and-emoji).
- **Morph modes**: `"fold"` (default; paper conserved, only 3D creases) or `"cut"` (allowed to cut panels along edges for direct overlap-preserving morphs).
- **View angle**: `view={{ tilt, turn }}` shows the fold from another side, and `orbit` (off by default) lets people drag the paper, or use the arrow keys, to look around it. See [docs/origami-svg.md](docs/origami-svg.md#view-angle-and-looking-around).
- **Folding on a table**: `surface="table"` keeps the paper on a flat table it never passes through, with its shadow under it. See [docs/origami-svg.md](docs/origami-svg.md#folding-on-a-table).
- **Style per step**: `steps={[{ at: "strip", scene: { shading: 0.9 }, view: { tilt: 55 } }]}` changes colours, light and view at moments of the fold and blends in between. See [docs/origami-svg.md](docs/origami-svg.md#styling-each-step).
- **Supported SVG features**: all path commands (`M L H V C S Q T A Z`, absolute and relative) with adaptive curve flattening; basic shapes (`rect` including `rx`/`ry`, `circle`, `ellipse`, `polygon`, `polyline`, `line`); nested group transforms; `<use>`, `<symbol>`, `<defs>`, and `<style>` class rules; `viewBox` and `preserveAspectRatio` (`meet`, `slice`, `none`); `fill-rule` (`nonzero` and `evenodd`), subpath holes, and multi-shape occlusion; strokes converted to filled outlines; fill and stroke colours (`preserveColors`).
- **SDK and web component**: `<fold-origami>` folds an SVG, text or emoji with no React, `createOrigami` does the same from code, and `--fold-*` CSS properties style both. `scroll` folds the paper as the page scrolls. `checkOrigami` explains mistakes in plain words. See [docs/origami-sdk.md](docs/origami-sdk.md), which is also the guide for agents at [/llms.txt](https://fold-ui.cedrake.dev/llms.txt).
- **Unsupported features & fidelity**: filters, masks, clip paths, `<image>`, `<text>`, `<foreignObject>`, patterns, gradients, holes, multi-piece silhouettes, and panel simplification are reported honestly in `report.warnings`. See [docs/origami-svg.md](docs/origami-svg.md).

```tsx
<OrigamiSvg
  svg={markup}
  label="Folded icon"
  startShape="square"
  morphMode="fold"
  fidelity={{ tolerance: 0.0025, maxPanels: 180 }}
  preserveColors
/>
```

## Colour

The front page is printed in cool washi, sumi ink, one red and a pale blue. The playground is printed in one combination from Sanzo Wada's *A Dictionary of Color Combinations* at a time; the default is No. 221: Carmine Red, Neutral Gray and Black. Set `--fold-face`, `--fold-back` and `--fold-crease` to paper your own.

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
