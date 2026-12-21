# Uncut solver: Meta crossing (slice 2/4), stop-and-report

Status: **not built.** The crossing needs a new planner, not a patch to the existing solver zoo. No source changed.

## Baseline final-pose IoU (oracle, stretch off = stretch on)

| fixture | IoU | fixture | IoU |
|---|---|---|---|
| arrow | 0.993 | apple | 0.685 |
| two-islands | 0.989 | letter-a | 0.237 |
| heart | 0.949 | star | 0.193 |
| ring | 0.929 | meta | 0.117 |
| | | star-evenodd | 0.091 |

No fixture is a regression. All `todo` gates stay `todo`. Final frame for Meta: `docs/assets/uncut-meta-final-frame.png`. It is a 14-segment ring with a lap gap, not an infinity.

## Why it does not fit

`compileUncutTarget` picks a template solver per class. Meta (1 island, 2 holes) lands in `foldEllipticalRing`, a single-cycle ring built by `foldAnnularRing`-style radial wedges. Nothing in that code has a route, a width, or a notion of a band crossing itself. Stretch cannot help: the oracle is scale-invariant and the error is shape.

## Minimal design

1. **Route** from `skeletonStats`: a closed walk through the single junction twice (figure-eight: two loops, the crossing node visited twice). Needs the skeleton's edge geometry (polylines), not only counts. Slice 1 only exposes counts.
2. **Laminate**: with stretch on, a single-layer band of width w = stroke width; off, an N-layer accordion pleat with w = 100/N. Use the existing `foldRibbonFromStrip` strip machinery for the straight band.
3. **Turns**: miter creases at each polyline vertex across the whole band, about 12-24 per 360 degrees. One new hinge-tree builder that composes strip panels along the route (the current `FoldableSheet` API assumes a tree of hinges applied from a flat start).
4. **Crossing**: the band passes over itself at the junction. Two sub-risks: (a) the closed loop needs a lap or an open end, because a closed band cannot be rigidly folded from a flat strip without it; (b) swept collision at the crossing (slice 4 in `uncut-solver.md`, Q7: rigid foldability unproven). Add a 64-sample swept check in the oracle first, as a failing test.
5. **Dispatch**: route Meta-class bands (band island, cycles >= 1, junctions >= 1) to the new planner, leaving all other classes untouched.

Estimate: several hundred lines plus a collision test, more than a 75-minute slice. Suggested split: (i) expose skeleton polylines and route (tests on Meta/ring), (ii) open-band laminate plus miter turns on letters I/L/Z (slice 2 proper), (iii) closed loop plus crossing (slice 3/4).
