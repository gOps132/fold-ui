# Uncut fold: uniform stretch (non-physical)

`compileFromStandardStart(target, { stretch: true })` (also `ChainOptions.stretch`, playground toggle "Stretch paper (non-physical)", fold mode only, default off). The sheet is scaled uniformly about the solver's silhouette centre by `1 + (G - 1) t`. G is the normalised target's longest side divided by the solver's silhouette side, capped at `MAX_STRETCH = 4`, and only applied when the solver shrank the target by more than 1%. Folds are unchanged 3D crease rotations; no cuts. OFF is byte-identical to before. Tests: `tests/uncut-stretch.test.mjs`.

## Final-pose IoU (256 px oracle, similarity fit)

| Shape | IoU off | IoU on | Final side (sheet = 1) off / on | Growth G |
|---|---|---|---|---|
| heart | 0.949 | 0.949 | 0.58 / 0.88 | 1.51 |
| ring | 0.929 | 0.929 | 0.39 / 0.88 | 2.23 |
| apple | 0.685 | 0.685 | 0.53 / 0.66 | 1.24 |
| Meta stand-in | 0.117 | 0.117 | 0.35 / 0.35 | 1.00 (none applied) |
| star | 0.193 | 0.193 | 0.37 / 0.37 | 1.00 (none applied) |

The `todo` 0.95 gates stay `todo`: none passes.

## Why IoU does not move

The oracle fits a similarity transform, and uniform growth is one. So uniform stretch cannot change IoU. It only fixes final size: heart and ring now reach the normalised target outline (0.88 of the sheet) within 4%. The IoU gaps are solver shape errors, not paper shortage:

- **heart 0.949:** two-lobe concave template approximates the cusp. Not a size problem.
- **ring 0.929:** the annular template. Ring width and radius ratio differ from the SVG.
- **apple 0.685:** two islands, the solver folds the primary silhouette only (leaf missing).
- **Meta 0.117:** the figure-8 band with a crossing goes to the elliptical ring template, which cannot make a crossing. Needs the band/crossing solver.
- **star 0.193:** five point-touch islands, only one folded. Needs the composite solver.

Meta and star report no solver scale, so stretch applies nothing there.

## Local growth

Uniform growth is not enough for Meta or star. They need new topology (a crossing, several islands), not more area. Local growth would not fix that either, so the next gain is the Slice 2+ solvers. For heart and ring, local growth (a wider ring wall, a sharper cusp) could close the last 0.5 to 2 points; not built.
