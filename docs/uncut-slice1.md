# Uncut solver, Slice 1: decomposition report

Analysis only. `decompose(svgMarkup)` in `registry/fold-ui/lib/fold-ui/origami/decompose.ts` reports islands, holes, pinches, skeleton, width and a solver class. It is shown in `/playground` (SVG source) under `data-slot="decomposition"`. Tests: `tests/uncut-slice1.test.mjs`, shapes in `tests/fixtures/uncut-shapes.mjs`.

## Result per fixture (islands / holes / solver class)

| Fixture | Islands | Holes | Solver |
|---|---|---|---|
| heart | 1 | 0 | solid |
| apple | 2 | 0 | composite |
| letter-a | 1 | 1 | band |
| star-evenodd | 1 | 1 | solid |
| Meta stand-in | 1 | 2 | band (one crossing, 2 cycles) |
| ring | 1 | 1 | band |
| star (pentagram) | 5 | 0 | composite (5 point-touch pinches) |
| arrow | 1 | 0 | band |
| two-islands | 2 | 0 | composite |

Done-when ("hole and island counts correct on all fixtures") is met. Empty or shapeless markup returns solver `none` with a warning.

## Conventions

- Islands and holes come from the resolved polygons, not the skeleton. Pinches are island pairs whose outer rings come within 1e-3 of the diagonal.
- Band if skeleton length / median width is at least 4 and width cv is at most 0.4, otherwise solid.
- Skeleton: Zhang-Suen thin plus chamfer distance at 256 px. Spurs shorter than 0.75 x median width are pruned and branch nodes joined by edges shorter than the median width are contracted. Widths and lengths are divided by the raster scale, so they are in normalised units (about 0 to 1000), not sheet units.

## Slice 0 final-pose IoU (unchanged, no gate unflipped)

| Shape | IoU |
|---|---|
| heart | 0.949 |
| apple | 0.685 |
| ring | 0.929 |
| Meta stand-in | 0.117 |
| star | 0.193 |

No 0.95 gate passes, so all stay `todo`.

## What Slice 2 needs changed

- Trust polygon hole counts, not skeleton cycles. On fat or noisy shapes the skeleton is wrong (star-evenodd reads 6 junctions and 16 cycles). Skeleton cycles and junctions are only reliable on band islands.
- Width and length are normalised units. Convert before comparing to the sheet budget.
- Q1 is answered yes, so `AREA_RATIO_GOAL = 0.55` must not apply to band targets.
- Pinched islands (star) are a composite of islands, not one island with a hole.
- The Slice 0 band-ceiling tool was not needed for Slice 1 and is still not built.
- Heart sits at 0.949 against the 0.95 gate. The oracle tolerance decision is still open.
