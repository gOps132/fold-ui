# Uncut band solver

`origami/band.ts` folds one uncut square into any shape made of strokes, including shapes with holes. Holes are formed by walking the strip around them. Nothing is cut.

## Method

1. Rasterise the target, joining pieces that touch (within 2 px), and thin it to a stroke graph.
2. Remove spurs and specks, then find a walk that covers every stroke. Dead ends are walked out and back.
3. Fit a route and band width to the target by coordinate descent on overlap, with a penalty for paper outside the outline.
4. Pleat the square into a strip, then fold it at every corner. A turn is two creases through the outer mitre corner (normals at theta/4 and 3 theta/4), which keeps the paper side. A dead end is one crease along the bisector.
5. Each piece of the strip lies below the previous one, so the layer order never cycles.

Motion: the first 40 % pleats the square, the rest folds all turns together. Every step is a rotation about a hinge.

## Measured (independent final-pose oracle)

| Shape | Before | Now | 0.95 gate |
|---|---|---|---|
| heart | 0.949 | 0.949 | below |
| apple | 0.685 | 0.685 | below |
| letter-a | 0.237 | 0.884 | below |
| star-evenodd | 0.091 | 0.695 | below |
| meta | 0.117 | 0.977 | pass |
| ring | 0.929 | 0.993 | pass |
| star | 0.193 | 0.600 | below |
| arrow | 0.993 | 0.993 | pass |
| two-islands | 0.989 | 0.989 | pass |

No shape is cut. Below 0.95 the compiler adds a plain-text approximation warning.

## Limits

- **Solid shapes** (disc, apple body, heart) are not strokes and stay with the older solvers. The apple's separate leaf is still dropped.
- **Pointed tips** come out blunt, because the strip has one width. This is what holds the stars down.
- **Size**: the final figure is a small copy of the target, about 0.2 to 0.35 of the target size for shapes with holes. The strip can be no longer than the sheet.
- The collision sweep in `tests/uncut-band.test.mjs` covers the turning stage (65 samples per shape) and treats the stacked plies of one piece as one sheet of zero thickness. The pleating stage is a plain accordion and is not swept.
