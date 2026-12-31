# Uncut fold solver

`origami/band.ts` and `origami/fill.ts` fold one uncut rectangular sheet into the outline of an SVG: solid shapes, strokes, holes, sharp points and loose parts. Nothing is cut.

## Method

1. Join the visible regions into one outline (`silhouette`).
2. Cover it with a strip. Line-like shapes use a route along their centre lines. Solid shapes are filled lap by lap from the outline inwards (`fillWalk`). The laps form a tree and the strip walks it once, so holes stay open.
3. Pointed corners fold as a fan around the tip, so points stay sharp.
4. Loose parts are joined by a stretch of strip that stands on edge. It has no width from the front.
5. Try a range of strip widths. Keep the shortest strip whose match is within 0.01 of the best, because a shorter strip gives a larger figure.
6. Pleat the sheet into the strip, then fold every turn. Each piece lies below the previous one, so the layer order never cycles. Where the back of the paper would show, one run of pieces may fold in front instead. The solver tries the best runs first, a fixed number at most, and keeps one only when the paper can make it; routes with walls have none.
7. Keep an older direct fold (`uncut.ts`) or a designed letter fold instead when it matches within 0.01 and is larger.

Motion: the first 40 % pleats the sheet, the rest folds all turns together. Every step is a rotation about a hinge. The start sheet may be any rectangle at any angle.

## Paper

- The sheet has two sides: `paper.face` and `paper.back`. A chain shows the sheet back side up, turns it over while the pleats still stand apart (`turnOver` in `chain.ts`), and ends face up.
- The strip has an odd number of plies, so the face ends on top and the back shows where a turn exposes it, unless a run folded in front covers that spot.
- `material.ts` holds the shading: one light from above left, a shadow under each raised ply, relief on pressed faces, lit and shaded rims, crease lines and washi fibre. Shadows and rims shrink on narrow pleats.
- `paint-order.ts` paints back to front. Where two faces overlap on screen it compares their heights at that spot; faces pressed together go by layer. Pressed plies whose outer side faces away are skipped (`outward`).
- Pleats closer than 3 px on screen share one average tone, and each has its own from 9 px (`pleatDetail` in `chain.ts`). Finer detail would shimmer as the sheet moves. Rims, seams and crease lines fade as a face turns edge-on.
- The site uses the same light in `app/globals.css`: creases (`--creases`), fibre (`--kozo`), sheet edges (`--edge`) and turned corners in `--fold-back` (`.fold-corner`). They are off for increased contrast and forced colours, except the corner, which stays on for increased contrast.

## Measured (independent final-pose oracle, square sheet)

Size is the figure's scale compared with the target on the sheet.

| Shape | Match | Size | Compile |
|---|---|---|---|
| star | 1.000 | 0.17 | 0.2 s |
| heart | 0.991 | 0.14 | 0.4 s |
| disc | 0.997 | 0.19 | 0.3 s |
| apple | 0.989 | 0.07 | 1.1 s |
| letter-a | 0.996 | 0.13 | 0.5 s |
| ring | 0.993 | 0.32 | 0.2 s |
| meta | 1.000 | 0.11 | 0.5 s |
| two-islands | 0.998 | 0.15 | 0.4 s |
| gear | 0.986 | 0.12 | 0.3 s |
| crescent | 0.995 | 0.05 | 5.1 s |

All 28 test shapes match at 0.986 or better. 375 Lucide icons matched at 0.977 or better. Compile time over those icons: median 0.7 s, 90th percentile 1.2 s. Times are from Node on the development machine.

Below 0.95 the compiler adds a plain-text approximation warning.

## Limits

- **Size**: the final figure is small, because all of the paper stays in it. Fine detail needs a narrow strip, which makes it smaller. The camera zooms in on the result.
- **Not folded**: `<text>`, `<image>`, `<foreignObject>` and filters. Each gives a warning.
- **Simplified**: gradients and patterns become one colour. Soft masks become hard edges.
- **Start sheets** that are not rectangles use the older solver and warn when the match is low.
- **Colours**: where two colours touch, each paper face takes the closest one, so the border is approximate.
- The collision check in `tests/uncut-band.test.mjs` covers the turning stage and treats the stacked plies of a piece as one sheet of zero thickness. The pleating stage is a plain accordion and is not checked.
