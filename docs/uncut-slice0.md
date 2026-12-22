# Uncut solver, Slice 0 results

Branch `spike/uncut-slice0`, from `spike/uncut-solver-design` (52c3820). Tests only, no engine change.
Files: `tests/uncut-slice0.test.mjs`, `tests/helpers/final-pose-oracle.mjs`.
Run: `node --import ./tests/register.mjs --test tests/uncut-slice0.test.mjs`.

## What was built

1. **Budget-law tests.** An N-layer accordion laminate (N = 2 to 100) is built as a `CreaseSheet`, evaluated at t = 1 with `evaluateSheet`, and every panel is projected and rasterised at 1024 px. The engine's own `buildSquareToAccordionStrip` (N = 5) is tested too.
2. **Final-pose oracle** (`runOracle`). Compiles an SVG with `compileFromStandardStart` (square, fold mode), evaluates t = 1 with `evaluateProgram`, projects the union of every panel, and compares it with the SVG mask from `parseSvg` + `rasterize` at 256 px. Alignment is a bounding-box fit (scale and translation), so the oracle reports the scale. It also reports area conservation, `auditCreaseSheet` (no cut, hinge gap), stray pixels, and footprint fraction.
3. **Fixtures:** heart, apple (from `svg-fixtures.mjs`), plus ring, Meta infinity and the pentagram star defined inline in the test file. Meta is a stroked figure-eight (stroke 9, two lobes, one crossing). It is a stand-in, not the committed Meta asset from the doc.

## Does the budget law hold?

Yes, as geometry. For every N tested, footprint = 10000 / N within 1 % plus one pixel row, the sum of layers over the footprint = 10000, the layer count = N, the band length is 100 and its width is 100 / N. The engine's 5-layer strip gives 2000 visible and 5 layers. Paper is conserved, so the stacked sheet cannot show more than 10000 / N.

Two limits on what this proves:
- It tests the construction (constant-width pleat). It does **not** settle Q6 (whether a 2D crimp beats the law). That needs a counter-example search, not done here.
- The L <= 100 premise is the pleat length. The note on L <= about 141 (diagonal pleat) doubles the ceilings below. Not tested.

## Numbers for band shapes

Ceiling from the law: route length L_c at target scale, band width w_c, final scale s <= 100 / L_c (or 141 / L_c), visible fraction = w_c * L_c * s^2 / 10000.

| Shape | Centreline L_c | w_c | Layers N = L_c / w_c | s max (L = 100) | Visible fraction (100 / 141) |
|---|---|---|---|---|---|
| Ring (r 38, stroke 12) | 238.8 | 12 | 20 | 0.419 | 5.0 % / 10.0 % |
| Meta stand-in (stroke 9) | 217.8 | 9 | 24 | 0.459 | 4.1 % / 8.2 % |

Measured today (current solver, final pose, oracle):

| Fixture | IoU | Scale s | Footprint of sheet | Stray px | No cut | Area error |
|---|---|---|---|---|---|---|
| heart | 0.949 | 0.58 | 22.9 % | 38 | yes | 3e-11 |
| apple | 0.685 | 0.53 | 23.5 % | 16095 | yes | 4e-12 |
| ring | 0.929 | 0.39 | 5.8 % | 1009 | yes | 5e-12 |
| Meta stand-in | 0.117 | 0.35 | 2.6 % | 10192 | yes | 7e-11 |
| star (pentagram) | 0.193 | 0.37 | 5.7 % | 19367 | yes | 0 |

The invariants (no cut, area, hinge gap < 1e-12) hold on all five. Only the IoU fails, as the doc said. The doc's apple 0.78 and star 0.34 come from the older metric against the effective target regions. This oracle uses the raw SVG mask and gives lower values, so the two must not be compared directly.

## What it implies for Meta and ring

- Ring and Meta are in the 4 to 10 % footprint range, a small copy of the sheet. This confirms section 3.5 and Q1: the camera must zoom, or `AREA_RATIO_GOAL = 0.55` must not apply to band-like targets.
- The ring is already near the ceiling (5.8 % measured vs 5.0 % at L = 100; the measured figure includes stray pixels). Its IoU gap (0.929) is shape quality, not scale. So the laminate does not buy scale for the ring; it buys shape.
- Meta needs about 24 layers and a 4 unit wide band at s = 0.46. That is well inside N_max = 100 (w_min = 1). A thin shape with R = L_c / w_c above 100 would be dropped by N_max.
- Meta today is at s = 0.35, below the 0.46 ceiling, and fails on IoU, not on the budget. The "2 % sliver" is a structure problem, which supports the doc's diagnosis.

## Does slice 1 still stand?

Slice 1 (decomposition report) stands as written. Changes needed around it:

1. **Slice 0 is not fully done.** The doc defines slice 0 as including the band-approximation ceiling tool (best IoU of a union of constant-width bands, per fixture). This task covered the budget law and the oracle only. The kill criterion ("Meta or ring ceilings < 0.95") is therefore still untested. Do the ceiling tool first, or as the first step of slice 1, since it needs the same skeleton and radius output.
2. **Oracle tolerance.** Heart, the regression guard, scores 0.949 (< 0.95) because the oracle counts every panel, including hidden and tucked ones, and fits by bounding box. Decide before slice 2: either compare only the front-visible layer, use the existing stray-pixel dilation rule, or set the gate at 0.94 for passing fixtures. The tests record all five IoU gates as `todo` with the measured values, and a separate regression test pins floors (heart 0.94, apple 0.68, ring 0.92, Meta 0.11, star 0.19).
3. **Q1 is a blocker for slices 3 and 4**, not only a design question: the measured ring and Meta scales confirm the 55 % goal cannot hold.
4. The Meta fixture here is a stand-in; the committed asset from the doc should replace it.

## Checks run (worker-reported)

- `pnpm test`: 97 tests, 90 pass, 0 fail, 7 todo (5 new IoU gates, 2 pre-existing).
- `pnpm exec tsc --noEmit`: no output (clean). Test `.mjs` files are not type-checked.
- `pnpm lint`: no output (clean).
- Not run: `verify-fold-ui` (no UI change).
