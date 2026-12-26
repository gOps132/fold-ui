# Origami SVG & Chains

`OrigamiSvg` and `OrigamiChain` fold any SVG, letter, or standard shape out of a shared standard paper sheet using pure 3D hinge rotations (hinge gaps `< 1e-12`, zero 2D scaling).

## Standard start shapes

Every shape folds out of a chosen standard start shape, and the start state at progress `0` is **identical** regardless of the target silhouette:

| Start shape | Geometry at `t = 0` | Area |
| :-- | :-- | :-- |
| `square` (default) | Flat `100 × 100` square sheet (`[0, 100] × [0, 100]`) | `10,000` (`1 em²`) |
| `strip` | Flat `500 × 20` horizontal letter strip on the baseline (`[0, 500] × [80, 100]`) | `10,000` (`1 em²`) |
| `diamond` | Flat 45°-rotated `100 × 100` square sheet | `10,000` (`1 em²`) |

Register additional standard shapes with `registerStandardShape({ id, label, polygon })`; polygons are automatically area-normalized to `STANDARD_AREA` (`10,000`).

## Area normalization rule

Because targets cover different amounts of area (a solid circle vs. a star vs. a thin letter), every target is normalized to the standard sheet's area:

1. Every standard start shape has the exact canonical sheet area **`STANDARD_AREA = 10,000` layout units² (`1 em²`)**.
2. Non-standard targets are uniformly scaled toward a balanced **`55%` reference area (`5,500`)**, clamped so the silhouette fits strictly inside the sheet's safe inscribed bounds.
3. In **`fold` mode** (default), the paper starts as a **single uncut 2-manifold sheet** (`totalArea === 10,000` within `< 1e-6`) and is shaped **exclusively by legal straight-line full-sheet folds** (zero cuts, zero loose shards, every interior edge shared by exactly two panels with `< 1e-12` hinge gap at every progress `t`). Excess paper is recursively accordion-folded and tucked completely behind the visible silhouette (`0` pixels outside the 1px-dilated target outline at progress `1`).

## Morph modes (`fold` vs `cut`)

Pass `morphMode` to `OrigamiSvg`, `OrigamiChain`, `compileChain`, or `OrigamiEngine`:

- **`"fold"` (default — strictly uncut 2-manifold)**: Never cuts the paper. Every interior edge is a hinge shared by exactly one neighbour across the entire fold, and `totalArea === 10,000` is conserved within `< 1e-6` using pure 3D rotations only. Solid silhouettes are carved by folding excess flaps behind the boundary (including concave pockets). Shapes with interior holes (such as a donut ring or the Letter `A` counter) are formed by accordion-pleating the uncut sheet into a continuous ribbon and folding it around the hole perimeter (double-miter ring wrap or mitered polygon loop) so every hole edge is a folded crease with `>= 90%` open background inside the hole. In chains `A → B`, target `A` cleanly unfolds to the shared standard sheet and refolds into `B` (or folds/unfolds directly when either end is the standard sheet).
- **`"cut"` (explicit opt-in only)**: Allowed to cut panels along shared edges. Overlapping area (`A ∩ B`) stays flat in place while departing panels (`A \ B`) fold away and arriving panels (`B \ A`) unfold along cut edges.

## Chains (`A → B → C → D → E`)

Letters, SVGs, and standard shapes share the exact same `OrigamiTarget` representation (`textTarget`, `svgTarget`, `standardTarget`), so a letter can fold to any SVG and back, or through an arbitrary chain over `progress` in `0 .. targets.length - 1`:

```tsx
import { OrigamiChain } from "@/components/ui/origami-chain";
import { standardTarget, svgTarget, textTarget } from "@/lib/fold-ui/origami/morph";

const targets = [
  standardTarget("square", "Square"),
  svgTarget(appleSvg, undefined, "Apple"),
  textTarget("A", "Letter A"),
  svgTarget(heartSvg, undefined, "Heart"),
  standardTarget("strip", "Strip"),
];

<OrigamiChain
  targets={targets}
  label="Square to Apple to Letter A to Heart to Strip"
  startShape="square"
  morphMode="fold"
  preserveColors
/>
```

Programmatic API (`compileChain` + `OrigamiChainEngine`):

```ts
import { compileChain, OrigamiChainEngine } from "@/lib/fold-ui/origami/chain";

const chain = compileChain(targets, { startShape: "square", morphMode: "fold" });
const frame = chain.evaluate(1.5); // 0 .. targets.length - 1
const engine = new OrigamiChainEngine(chain.maxProgress);
engine.stepTo(2); // spring to target index 2; cross-fades under prefers-reduced-motion
```

## Fonts and emoji

`textTarget` folds any text the browser can draw. Without a font, Latin letters use the built-in strip alphabet; emoji and other characters it lacks are drawn with the system's own font.

```tsx
textTarget("Fold", undefined, { font: { family: "Georgia", weight: 700 } });
textTarget("折り紙", undefined, { font: { family: "var(--font-display)" } });
textTarget("🦊");                                        // in its own colours
textTarget("🦊", undefined, { preserveColors: false }); // in the colour of the paper
textTarget("I❤️U", undefined, { perLetter: true });       // one sheet for each letter
```

- `font` takes `family` (any CSS family list, or `var(--name)`), `weight` and `style`. `OrigamiText` takes the same `font` prop, or `font` in its scene.
- A web font must be declared on the page, for example with `@font-face` or `next/font`. The components load it and draw again when it arrives. When you call `compileChain` yourself, `await loadFont(font, text)` from `glyph.ts` first.
- Text in one target is drawn as a whole, so kerning and joined scripts such as Arabic come out right. `OrigamiText` folds each letter on its own and cannot join them.
- `perLetter: true` folds or cuts every letter and emoji from a sheet of its own, side by side. An emoji folds from one square sheet with its colours printed on it. (`OrigamiText` folds it from rows of strips instead.) Every other target in the chain must be the sheet it starts from (`startShape`) or text with as many letters. Otherwise the text is folded from one sheet.
- An emoji folds from its outline. Its colours are then printed on the paper that shows, and fade in as it folds. A real sheet needs no crease where its print changes colour. `morphMode: "cut"` does the same with any target that has several colours: only the outline is cut, and the colours are printed on the pieces.
- Fonts are drawn in the browser. Without one, `compileChain` uses a plain block for each missing character and says so in `report.warnings`; pass `drawText` to supply outlines yourself.
- A drawing keeps at most 7 colours. Small shades and gradients join the nearest one.

## Strips and sheets for a drawing

`OrigamiText` can fold a drawing in place of its text, with the same strips, sheets and styles. Put it in the scene:

```tsx
<OrigamiText text="" scene={{ drawing: { svg, preserveColors: true } }} label="A fox" />
```

- It starts as flat strips, or as one flat sheet with `method: "sheet"`. These may be several pieces of paper. For one uncut sheet use `OrigamiSvg`.
- `preserveColors` prints the drawing's own colours on the paper.

## Folding on a table

By default the paper folds in the air. With `surface="table"`, `OrigamiSvg` and `OrigamiChain` fold it on a flat table instead:

```tsx
<OrigamiSvg svg={markup} label="Folded crane" surface="table" view={{ tilt: 50 }} />
```

- The folds are the same ones. What changes is how the sheet is held: it is leaned to lie as low as it can and always touches the table, and no point of it ever goes below.
- The finished figure is the same as without a table.
- The paper casts a shadow on the table, which tightens as it comes down. The table itself is not drawn, so your own background shows through.
- Working out how to hold the sheet adds roughly 0.03 to 0.3 seconds to compiling a shape, in the background.
- It applies to `morphMode="fold"` only; cut mode ignores it. `OrigamiText` does not take a surface yet.

## View angle and looking around

`OrigamiSvg` and `OrigamiChain` take a `view`, the side the paper is seen from:

```tsx
<OrigamiSvg svg={markup} label="Folded crane" view={{ tilt: 50, turn: -30 }} />
```

| Prop | Default | Meaning |
| :-- | :-- | :-- |
| `view.tilt` | `0` | How far the eye leans down from straight above, in degrees, `0` to `75`. |
| `view.turn` | `0` | How far the table is turned, in degrees. Wraps around at 180. |
| `orbit` | `false` | Lets people drag the paper to look around it. |
| `onViewChange` | none | Called with the new view while someone looks around. |

- Changing the view never recompiles the fold or restarts its animation. The lamp stays with the table as the eye leans, and the camera zooms so the paper stays inside the canvas.
- With `orbit`, dragging sideways turns the paper and dragging up tilts it. A flick glides to rest, except under `prefers-reduced-motion`. A tap, Enter or Space folds or unfolds, which replaces drag-to-fold. The arrow keys look around and Home goes back to the `view` you passed.
- On touch screens a drag that starts on the paper looks around instead of scrolling the page, so leave room beside the canvas to scroll.
- `view` works as a starting point on its own. To control it, store what `onViewChange` gives you and pass it back.
- `OrigamiText` does not take a view yet.

## Styling each step

`OrigamiSvg` and `OrigamiChain` take `steps`, which work like CSS keyframes: each one names a moment of the fold and the style there, and everything in between is blended.

```tsx
<OrigamiSvg
  svg={markup}
  label="Folded crane"
  themed={false}
  steps={[
    { at: "sheet", scene: { back: "#f3e9d2" } },
    { at: "strip", scene: { back: "#c8553d", shading: 0.9 }, view: { tilt: 55, turn: -40 } },
    { at: "figure", scene: { paper: "#2d3047" }, view: { tilt: 0, turn: 0 } },
  ]}
/>
```

| Field | Meaning |
| :-- | :-- |
| `at` | `"sheet"` (the whole sheet lying flat), `"strip"` (pleated into a narrow strip), `"figure"` (the finished shape), or a progress number from `0` to the last target. |
| `target` | Limits a named moment to the fold of one target, by its place in the chain. Without it the step applies at every such moment. |
| `scene` | `paper`, `back`, `shading`, `light`, `ambient`, `shadow`, `lines`, `lineWidth`, `overlay`, `thickness`, `grain`. |
| `view` | `tilt` and `turn`. `turn` counts on: from `0` to `360` is a full spin. |

- A setting blends only between the steps that name it. Where no step names it at the start or end of the chain, the base `scene` and `view` hold there.
- Numbers and colours blend smoothly and never go past the values on either side. `light` swings the shorter way round. `lines` and `overlay` switch halfway.
- The sheet starts with its back facing up, so colour the start with `back`.
- Going from one figure to the next passes through strip, sheet and strip again: `0.3`, `0.5` and `0.7` of the way. From the start sheet to a figure, the strip is at `0.4`.
- `morphMode="cut"` has no strip, and a sheet only where the chain has a start shape.
- A step's colours win over the theme's. Shape, spring, seed and surface stay the same for the whole fold; changing `steps` never recompiles it.
- With `orbit`, what someone drags is added to the steps' view.
- Out-of-range numbers are brought into range. Unusable steps and values are ignored.
- `OrigamiText` does not take steps yet.

## Supported SVG features

- **Paths**: `M`, `L`, `H`, `V`, `C`, `S`, `Q`, `T`, `A`, `Z` (absolute and relative, packed flags and implicit linetos). Curves and arcs are adaptively flattened to polylines within the configured chord tolerance.
- **Basic shapes**: `rect` (including rounded `rx`/`ry`), `circle`, `ellipse`, `polygon`, `polyline`, and `line`.
- **Structure & transforms**: nested `<g>` transforms (`matrix`, `translate`, `scale`, `rotate`, `skewX`, `skewY`), `<defs>`, `<symbol>`, `<use href="#id">`, simple `<style>` class/id/tag rules, and `viewBox` with `preserveAspectRatio` (`meet`, `slice`, `none`).
- **Fills & holes**: `fill-rule="nonzero"` and `fill-rule="evenodd"`, compound subpath holes, self-intersecting rings, and painter's-order multi-shape occlusion.
- **Strokes**: converted to filled outline polygons using `stroke-width`, `stroke-linecap` (`butt`, `round`, `square`), `stroke-linejoin` (`miter`, `round`, `bevel`), `stroke-miterlimit`, and `stroke-dasharray`.
- **Colours**: hex, `rgb()`/`rgba()`, `hsl()`/`hsla()`, named CSS colours, `currentColor`, and opacity. Pass `preserveColors` (or toggle **Keep SVG colours** in `/playground`) to keep the SVG's own colours instead of the active Wada palette.

## Unsupported features & honest warnings

Features that cannot be converted directly to uncut flat paper panels are reported in plain text in `report.warnings` (and shown in `/playground`) instead of being dropped silently:

- `<linearGradient>` / `<radialGradient>` fills and strokes are flattened to the average colour of their stops.
- `<pattern>` fills are flattened to a solid colour.
- `<clipPath>`, `<mask>` and line markers are applied. A soft mask folds with a hard edge at half brightness, and markers along the middle of a `<path>` are skipped; both give a notice.
- `<filter>`, `<image>`, `<text>` (use `textTarget` instead), and `<foreignObject>` are skipped with a plain-text notice.
- Holes and separate islands fold from the one uncut sheet (see `docs/uncut-band.md`). A result that matches the outline by less than 95 % reports a plain-text warning in `report.warnings` (and in `/playground`).

## Verification frame strips

Before/after visual frame strips (`progress = 0.0 … 1.0`) for `square → apple`, `square → letter A`, `square → donut`, and `apple → letter → square` are stored in `docs/origami-chain/` (`before-uncut-*.png` vs `after-uncut-*.png`).

## Fidelity setting

Pass `fidelity` to `OrigamiSvg`, `OrigamiChain`, or `foldSvg(markup, options)`:

| Option | Default | Effect |
| :-- | :-- | :-- |
| `tolerance` | `0.0025` (`0.25%`) | Maximum chord error as a fraction of shape size when flattening curves and arcs. Lower values preserve finer curves; higher values use fewer vertices. |
| `maxPanels` | `180` | Panel budget per drawing to keep interactive dragging at 60fps. Complex paths (such as 5,000-node outlines) are simplified with Visvalingam–Whyatt until they fit within `maxPanels`, and the reduction is reported in `report.warnings`. |

```tsx
<OrigamiSvg
  svg={svg}
  label="Folded emblem"
  startShape="square"
  morphMode="fold"
  fidelity={{ tolerance: 0.0025, maxPanels: 180 }}
  preserveColors
  onReport={(report) => console.log(report.panels, report.warnings)}
/>
```
