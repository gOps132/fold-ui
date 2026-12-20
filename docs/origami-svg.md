# Origami SVG

`OrigamiSvg` turns SVG markup into hinged convex paper panels that fold flat along shared creases at progress `0` and unfold in 3D to the SVG silhouette at progress `1`.

## Supported SVG features

- **Paths**: `M`, `L`, `H`, `V`, `C`, `S`, `Q`, `T`, `A`, `Z` (absolute and relative, packed flags and implicit linetos). Curves and arcs are adaptively flattened to polylines within the configured chord tolerance.
- **Basic shapes**: `rect` (including rounded `rx`/`ry`), `circle`, `ellipse`, `polygon`, `polyline`, and `line`.
- **Structure & transforms**: nested `<g>` transforms (`matrix`, `translate`, `scale`, `rotate`, `skewX`, `skewY`), `<defs>`, `<symbol>`, `<use href="#id">`, simple `<style>` class/id/tag rules, and `viewBox` with `preserveAspectRatio` (`meet`, `slice`, `none`).
- **Fills & holes**: `fill-rule="nonzero"` and `fill-rule="evenodd"`, compound subpath holes, self-intersecting rings, and painter's-order multi-shape occlusion.
- **Strokes**: converted to filled outline polygons using `stroke-width`, `stroke-linecap` (`butt`, `round`, `square`), `stroke-linejoin` (`miter`, `round`, `bevel`), `stroke-miterlimit`, and `stroke-dasharray`.
- **Colours**: hex, `rgb()`/`rgba()`, `hsl()`/`hsla()`, named CSS colours, `currentColor`, and opacity. Pass `preserveColors` (or toggle **Keep SVG colours** in `/playground`) to keep the SVG's own colours instead of the active Wada palette.

## Unsupported features (reported honestly)

Features that cannot be converted directly to flat paper panels are reported in plain text in `report.warnings` (and displayed in `/playground`) instead of being dropped silently:

- `<linearGradient>` / `<radialGradient>` fills and strokes are flattened to the average colour of their stops.
- `<pattern>` fills are flattened to a solid colour.
- `<filter>`, `<mask>`, `<clipPath>`, `<image>`, `<text>`, and `<foreignObject>` are skipped with a plain-text notice.

## Fidelity setting

Pass `fidelity` to `OrigamiSvg` or `foldSvg(markup, options)`:

| Option | Default | Effect |
| :-- | :-- | :-- |
| `tolerance` | `0.0025` (`0.25%`) | Maximum chord error as a fraction of shape size when flattening curves and arcs. Lower values preserve finer curves; higher values use fewer vertices. |
| `maxPanels` | `180` | Panel budget per drawing to keep interactive dragging at 60fps. Complex paths (such as 5,000-node outlines) are simplified with Visvalingam–Whyatt until they fit within `maxPanels`, and the reduction is reported in `report.warnings`. |

```tsx
<OrigamiSvg
  svg={svg}
  label="Folded emblem"
  fidelity={{ tolerance: 0.0025, maxPanels: 180 }}
  preserveColors
  onReport={(report) => console.log(report.panels, report.warnings)}
/>
```
