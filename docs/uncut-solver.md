# Uncut solver: design spike

Status: design only. No engine code, no PR. Branch `spike/uncut-solver-design`.
Scope: fold one uncut square sheet into the silhouette of any pasted SVG, animated by 3D crease rotations only.

Verification legend used below:
- **[V]** read in this session from an abstract, listing or lecture page (links in section 2).
- **[M]** cited from memory, not re-read this session. Treat as a pointer to check, not as evidence.
- **[D]** derived here from first principles. Slice 0 must test it. It is not a literature result.

## 1. Problem statement and accepted relaxations

**Input.** An SVG (any path, fill rule, holes, several subpaths) and the standard start sheet: a flat 100 x 100 square, `STANDARD_AREA = 10,000`.

**Output.** A crease pattern on that square, plus a motion from flat sheet (t = 0) to a final pose (t = 1). Each step is a rotation about a straight crease. Every crease is a hinge shared by exactly two panels.

**Owner rules (hard).**
1. One uncut sheet. No visible cut, no stray shard.
2. Holes in the target come from folding only.
3. Cut mode stays a separate opt-in.
4. Area is conserved. Paper outside the visible silhouette sits as layers behind visible panels.
5. 60 fps while scrubbing and playing.

**Accepted relaxations (proposed, owner to confirm).**
- R1. Final-frame IoU >= 0.95, not exact equality. Sub-pixel features may drop.
- R2. A small gap between islands may be bridged by a thin folded band. Its visible area is capped (default 2 % of target area, see 4.4).
- R3. The final silhouette may sit at a smaller scale than the sheet. Section 3.5 shows this is forced by the paper budget, not a choice. The camera may zoom to fit. The owner has to confirm this, see Q1.
- R4. Tapered tips may be approximated by a few width steps.
- R5. Layers separate by a tiny z-offset in the final pose. The pose is flat to within that offset.

**Current failure.** Meta infinity (one band, two holes, one crossing) renders a 2 % visible sliver from 3613 panels. Star (IoU ~0.34), apple (leaf island, IoU ~0.78) fail. Only heart, arrow and two convex islands work.

**Root cause in the code (read from the repo).** `registry/fold-ui/lib/fold-ui/origami/uncut.ts` is 3222 lines of shape-class solvers (`foldAnnularRing`, `foldEllipticalRing`, `foldTwoLobeConcave`, `foldTwoConvexUComb`, `foldSymmetricArrow`). `morph.ts:328` sets `AREA_RATIO_GOAL = 0.55`, i.e. it scales every target to 55 % of the sheet. For a thin band that scale is not reachable (3.5), so the planner tucks 98 % of the sheet and the band collapses. There is no decomposition step, so each new shape class needs a new special case.

## 2. Survey

| Topic | Result | Use here | Status |
|---|---|---|---|
| Silhouettes | Demaine, Demaine, Mitchell: one sheet folds flat into the scaled shape of any connected polygonal region, holes allowed. Three methods: thin strip, wider strips, strip width varied to reduce visible seams. | The existence proof for holes and for arbitrary connected shapes. Strip/laminate is the backbone of the pipeline. | [V] abstract |
| Tree method | Lang and Meguro: circle/river packing builds a uniaxial base for any weighted tree. TreeMaker implements it. Packing step is a local optimum only. | Skeleton-as-tree view of the target. We borrow the model, not the optimiser. | [V] |
| Tree method hardness | Demaine, Fekete, Lang: the general tree-method optimisation is NP-hard (3-Partition); circle packing into square, triangle or rectangle is NP-hard. | Do not search for an optimal packing. Use a constructive heuristic and accept a non-optimal scale. | [V] |
| Origamizer | Demaine, Tachi (SoCG 2017): folds any oriented polyhedral manifold, with a "watertight" boundary within epsilon. | Shows tucking with bounded waste is practical. It targets 3D surfaces, so it does not directly solve silhouettes. | [V] abstract |
| Universal hinge patterns | Benbernou, Demaine, Demaine, Ovadya: one hinge pattern folds many orthogonal shapes. Follow-up for strips into grid polyhedra. | Fixed grid hinge families give shape-independent motion. Candidate for the letters and orthogonal icon fixtures. | [V] titles |
| Maze folding | Demaine, Demaine, Ku: folds an n x n orthogonal maze from an O(n) x O(n) square. | Evidence that layered tucking from a square works at O(n) scale for orthogonal shapes. | [V] abstract |
| Box pleating | Demaine et al. on box pleating (Origami 5). Lang's box pleating and tree method books. | Axis-aligned crease patterns make layer ordering tractable. | [V] listing |
| Fold and cut | Demaine, Demaine, Lubiw (straight skeleton), Bern, Demaine, Eppstein, Hayes (disk packing): any straight-line cut pattern from folding plus one cut. | Only relevant to cut mode. Not used for fold mode. | [V] |
| Complexity | Bern and Hayes 1996: deciding flat foldability of a general crease pattern is NP-hard. Arkin et al.: map folding variants are polynomial or NP-complete. | General crease search is out. We construct patterns that are foldable by design. | [V] |
| Rigid foldability | Not every flat-foldable pattern has a collision-free continuous motion that keeps panels rigid. Hardness of rigid foldability appears in the literature (`RIGID_HARD` paper). | Animation must be planned per construction and checked by a sweep test. | [V] title only. Details [M] |
| Skeletons | Straight skeleton: Aichholzer, Aurenhammer, Alberts, Gaertner 1995. Medial axis: Blum 1967. | Skeleton plus radius function gives the band decomposition. | straight skeleton [V]; Blum [M] |
| Route inspection | Edmonds and Johnson 1973: shortest closed walk covering every edge (Chinese postman), polynomial by matching. | Routing of the laminate through the skeleton graph (3.3). | [M] |
| Textbook | Demaine, O'Rourke, *Geometric Folding Algorithms* (2007): ch. 15 Silhouettes and gift wrapping, ch. 16 The tree method, ch. 17 One complete straight cut. | Primary reference for the pieces above. | [V] chapter titles |

**What the literature does not give us.** I found no source for a real-time, browser-sized, general algorithm that takes an arbitrary SVG to an animated rigid-motion fold. Origamizer and TreeMaker are offline tools. Demaine et al. give existence and constructions, not a performance-bounded planner with an animation. The pipeline in section 3 is therefore a synthesis, and its feasibility numbers are [D].

**Holes.** Demaine, Demaine, Mitchell state holes are allowed [V]. The mechanism is a strip routed around the hole whose ends overlap, so the image of the disk-shaped sheet encloses a region.

### 2.1 What is provably impossible, and what the small-gap relaxation buys

1. **Disconnected silhouette with zero gap.** A flat folding is a continuous map of a connected sheet, and the image of a connected set is connected [D, elementary topology]. Two islands with empty space between them need a piece of paper crossing that space. That piece is visible unless it is edge-on, which a flat final pose is not.
   - Gap relaxation: the bridge is a pleated band of width w_b. Visible cost is about w_b * g (g = gap length). Making w_b small costs 100 / w_b layers behind it, so the cost moves from area error to layer count. An N_max cap (4.4) bounds it.
2. **Holes are not impossible.** A sheet is a disk, but its flat image can enclose a hole (a ring from a strip with overlapping ends). Cut-free holes need a band routed around the hole whose ends meet or overlap. Required: the hole's boundary is covered by band along its full length. A hole narrower than one band width cannot be formed exactly (the band has a minimum width, 3.5), so thin slits are lost within IoU tolerance.
3. **Area bound.** Folded image area <= sheet area, and layers add up to the sheet area: sum over the footprint of the layer count = 10,000 [D]. A silhouette larger than the sheet is impossible. A silhouette smaller than the sheet needs the leftover paper stacked behind it, so the average layer count is at least A0 / A_target.
4. **Distance bound.** Folding does not stretch paper, so any two image points are no further apart than their paper distance (<= 141 on a 100 x 100 square) [D]. Combined with 3.5 this limits the scale of long thin shapes.
5. **Infinitely thin features.** A feature of width 0 needs unbounded layers. Anything thinner than w_min (3.5) is dropped, and the oracle must show the loss stays inside IoU 0.95.
6. **Optimal packing.** NP-hard [V]. We do not promise the largest possible scale.

## 3. Proposed pipeline: SVG to crease pattern to animated fold

### 3.1 Stages

```
SVG -> A. ingest -> B. decompose -> C. connect -> D. route -> E. width plan
    -> F. laminate (crease pattern) -> G. motion plan -> H. render
```

**A. Ingest.** Keep the existing `svg.ts` parser. Output: polygons with holes (fill rule resolved), curves flattened at tolerance, simplified for the compile budget.

**B. Decompose.** Compute the skeleton and radius function r(p) (medial axis or straight skeleton; both are available as polygon algorithms in O(n log n)). Build the skeleton graph G: nodes are ends, junctions and crossings, edges carry a length and a width profile 2 r(s).
- Islands = connected components of the target polygon.
- Holes = independent cycles of G (first Betti number). Ring: 1. Meta infinity: 2 holes, one crossing node.
- Classify each region as band-like (r varies by less than a tolerance along the edge) or solid (r large, area-dominated, such as heart and arrow bodies).

**C. Connect.** For each pair of islands, take the minimum-gap bridge. Build a minimum spanning tree over islands. Each tree edge adds a thin band edge to G. The gap `g_max` and the visible-area cap are parameters, and every bridge is reported in `report.warnings`.

**D. Route.** A *route* is a walk through G that the laminate follows (3.2). Rules:
- A cycle is walked once, and the two ends of the walk overlap by one band width (the lap).
- A tree branch is walked out and back, so its layer count doubles. The turn at a tip is a 180-degree reverse fold.
- General G: route inspection (shortest walk covering all edges) [M]. G is small, so exact matching is cheap.
- A crossing node is simply a node visited twice. Layers cross there.
- The route length L at the final scale must fit the laminate (3.5).

**E. Width plan.** Quantise the width along the route to a few steps (bounded by w_min and by 3.5). A step between widths is a local crimp: a row of layers added or removed. Tips taper to a few steps (R4).

**F. Laminate.** Pleat the square into a straight band of width w = 100 / N with N layers (parallel accordion creases, rigidly foldable). Then fold the band, as one thick strip, along each route turn at the miter line. Because all layers fold along the same lines, each turn is a crease family that runs through the band only. The leftover paper never needs a crossing crease in the sheet interior, so Kawasaki-type vertex conditions never arise [D]. A turn of angle theta is a symmetric pair of creases through the outer mitre corner, with normals rotated theta/4 and 3 theta/4, so the band keeps its paper side. (A single crease along the bisector reverses the band; it is used only for dead ends.) Curves become miter polylines (each vertex one crease), so smooth bands need roughly 12 to 24 creases per turn of 360 degrees.

**G. Motion plan.** 1. Accordion pleat the sheet to the laminate (all layers move together). 2. Apply route turns in route order, each tail rotating about its crease with a small lift. 3. Check swept-volume collisions numerically at 64 time samples (self-crossing is the risk, slice 4). Every step is a pure 3D rotation about a hinge. No 2D scale, no cut.

**H. Render.** Instanced meshes, one transform per panel, poses from the hinge tree (budget 4.2).

### 3.2 Why a laminate (the central idea) [D]

Folding the whole sheet into one straight multi-layer band first means every later crease lies inside the band. There are no crossings with the pleat creases, so the pattern is flat-foldable and rigidly foldable by construction. This is the same family as the thin-strip method in Demaine, Demaine, Mitchell [V], and it is what the repo's `strip.ts` already does for letters.

### 3.3 Handling each failure case

| Fixture | Skeleton | Route | Handling |
|---|---|---|---|
| **Meta infinity** | One closed curve with one self-crossing, two holes | One closed walk, crossing visited twice, lap at one point | Band of constant width, 2 holes by routing around them. The crossing is two layers over each other. Risk: collision during motion (slice 4). |
| **Ring** | One cycle | Walked once, end lap | Same as Meta without the crossing. First hole slice. |
| **Star** (5 point-touching tips) | Hub with 5 branches | Out-and-back along each branch | The tips touch at points, so the target is *connected* but pinched. The five tips taper (width steps). Hub is a wide node. Expect the tip loss to dominate IoU. Needs measuring in slice 1, not assumed. |
| **Apple** | Body (solid) plus leaf island | Body by the existing solid planner or a band fill. Leaf by a bridge band across the stem gap. | Small-gap relaxation. The leaf must be reachable by a bridge of cost <= 2 % of area, else the report says so. |
| **Heart, arrow** | Solid, single island | Keep the current planner | Regression guard: dispatcher must not change them. |
| **Letters** | Strokes, loops for A, B, O, P, R | Open path or cycle with branches | `strip.ts` encodings stay as the fast path. Others go through the band route. |

### 3.4 Dispatcher

Select the solver per decomposition: `solid` (existing), `band` (new laminate), `composite` (solid body plus bands plus bridges). The dispatcher is the only change to existing code in early slices. Fallbacks are never silent: any approximation adds a plain-text warning.

### 3.5 The paper budget [D]

Let A0 = 10,000, N the layer count of the laminate, w its width, L the route length (all in layout units at the *final scale*).
- A0 = N * w * L (single-width laminate, no waste).
- The laminate is the sheet, so L <= about 100 (the side; up to about 141 on a diagonal pleat) and w = 100 / N.
- Visible area = w * L = A0 / N.

Example: with L = 100 and N = 20, w = 5, so the visible footprint is 500 units², 5 % of the sheet, and the band's aspect ratio L / w is 20. Meta infinity, with a centreline about 10 to 20 band widths long, lands at roughly 5 to 10 % of the sheet area. That is far below the current 55 % goal in `AREA_RATIO_GOAL`, which explains the 2 % sliver: the planner demands a scale the construction cannot reach and tucks the rest.

Consequences:
1. The final silhouette is a **small copy** of the target relative to the sheet. IoU is scale invariant, so this passes the oracle, but it changes how the demo looks. This is Q1.
2. Visible width of a band is w = 100 / N. N is an integer, so band width quantises. Relative width error is about 1 / (2N), under 3 % for N >= 17.
3. w_min = 100 / N_max. With N_max = 100 layers, w_min = 1 unit. Features thinner than that are dropped.
4. Constant width bands are the cheap case. Varying width needs the crimp gadget (E) and costs complexity.

If this law is wrong (for example a smarter 2D crimp beats it), the whole width plan changes. That is why slice 0 tests it first.

## 4. Complexity and the 60 fps budget

### 4.1 Compile time (once per SVG, in a worker)

| Stage | Cost | Notes |
|---|---|---|
| Flatten and simplify | O(n log n) | Already present. Cap n at about 500 vertices after simplification. |
| Skeleton and radius | O(n log n) | Medial axis from a Voronoi of the boundary, or a straight skeleton. |
| Graph, MST, route | O(V^3) at worst | V is small (tens). Matching on odd nodes. |
| Laminate panels | O(N * K) | K creases (about 60 to 150). N <= 100. |
| Collision sweep | O(P * T) with a grid | P panels, T = 64 samples. |

Target: under 200 ms for n = 500 on a mid laptop. Measure, don't trust this [D].

### 4.2 Per frame (60 fps = 16.6 ms, target under 4 ms CPU)

- Pose of each panel is a product of at most K hinge rotations along its path in the hinge tree. With P panels, the cost is O(P * depth) matrix products. Cache the prefix product per laminate so a layer shares its band's transform: cost drops to O(K) per frame plus O(P) offsets.
- P = N * K can reach 6000 (N = 60, K = 100). One instanced draw call, per-instance 4 x 4 matrix, uploaded as a typed array. About 0.3 to 1 ms CPU at P = 6000 [D, estimate].
- The current engine already runs 3613 panels for Meta, so P of this size is the same order of cost as today. The failure was geometry, not frame rate.
- No per-frame allocation. Pre-allocate the matrix buffer. Motion is a pure function of t, so scrubbing is O(P).
- Layers hidden by a stack above them may be culled to the top and bottom layer at t = 1 (LOD). Optional, only if the benchmark needs it.

### 4.3 Budgets as test gates

Compile < 200 ms (n = 500). Frame CPU < 4 ms at P = 6000. Heap growth per frame = 0. Slice 9 owns these.

### 4.4 Parameters

`N_max` = 100 (minimum band width), `gapMax` (island bridging, default 15 % of the target's bounding diagonal), `bridgeAreaCap` = 2 % of target area, `iouFloor` = 0.95, `maxPanels` raised from 180 for band routes (open question Q4).

## 5. Test oracle and fixtures

### 5.1 Oracle (final frame, all must hold)

1. **IoU >= 0.95.** Rasterise the union of the *folded final pose* of every panel, projected on the sheet plane. Compare with the SVG mask at 256 x 256 after the best similarity alignment (scale and translation; the solver reports the scale s). This differs from `tests/svg.test.mjs`, whose golden test compares the *unfolded* panel union to the SVG. That checks the panel decomposition, not the folded result, so it cannot catch the Meta failure. A new final-pose check is needed. [verified by reading the test]
2. **Area conserved.** Sum of panel areas = 10,000 within 1e-6. Sum over the footprint of layer count (from the raster) matches 10,000 / footprint area within 1 %.
3. **No cut.** Every interior edge is a hinge shared by exactly two panels with gap < 1e-12 at all sampled t. Reuse `auditUncutSheet`. No panel pair is disconnected.
4. **No stray visible shard.** Zero visible pixels outside the target mask dilated by 1 px, except accounted bridge area.
5. **Hole check.** For every target hole, >= 95 % of the hole mask is background in the final frame. Hole count equals the SVG's.
6. **Rigid motion.** Panel edge lengths are constant over 64 samples (no 2D scale), and the swept-collision check reports no panel interpenetration.
7. **Monotone smoothness.** No pose jump larger than a bound between consecutive samples at 60 Hz.
8. **Budget.** The gates in 4.3.

### 5.2 Fixtures

| Fixture | Expected class | Status today |
|---|---|---|
| Meta infinity (new, committed to `tests/fixtures`) | band, 2 holes, 1 crossing | fails (2 % sliver) |
| Ring (annulus) | band, 1 hole | handled by a special-case solver |
| Star (5 tips) | hub and spokes | fails (IoU ~0.34) |
| Apple (with leaf) | solid plus island | fails (~0.78) |
| Heart | solid | passes (regression guard) |
| Arrow | solid | passes (regression guard) |
| Letters A, B, O, R, S, g | strokes, loops | partly via `strip.ts` |
| Two convex islands | solid composite | passes (regression guard) |
| Hairline (stroke narrower than w_min) | negative test | expected dropped, IoU still reported |
| Disjoint far islands (gap > gapMax) | negative test | must warn, not cut |

Fixtures for Meta, star, apple must be recorded as *failing* in slice 0 with their measured IoU, so each slice shows a number moving.

## 6. Staged plan (vertical slices, riskiest first)

Each slice ships alone, behind the existing `morphMode="fold"` default or a flag, and never makes an existing fixture worse.

| # | Slice | Tests the assumption | Done when |
|---|---|---|---|
| 0 | **Oracle and fixtures**, plus an offline **band-approximation ceiling tool**: for each fixture, the best achievable IoU of a union of constant-width bands, and the scale implied by 3.5. No folding. | Riskiest: the paper-budget law (3.5) and whether band unions can reach IoU 0.95 on Meta, star, apple. | Fixture table with measured IoU ceiling and scale. Kill or re-plan if Meta or ring ceilings are < 0.95. |
| 1 | **Decomposition report**: skeleton, radius, islands, holes, solver class per fixture, shown in `/playground`. Analysis only. | Skeleton robustness on thin or holey shapes. | Hole and island counts correct on all fixtures. |
| 2 | **Open band route**: straight and bent single strokes (letters I, L, Z) as laminate with miter turns, real animation. | Laminate construction and motion. | Oracle passes on letters I, L, Z at 60 fps. |
| 3 | **Closed band with lap: ring.** | Cut-free holes. | Ring passes the oracle, hole >= 95 % open. |
| 4 | **Self-crossing loop: Meta infinity.** Adds swept collision test. | Collision-free motion where the band crosses itself (second riskiest). | Meta passes the oracle. Today's sliver gone. |
| 5 | **Tree routes**: out-and-back branches (T, Y, A). | Layer doubling, tip reverse folds. | Letters A, Y, T pass. |
| 6 | **Width steps** and tapered tips: star spokes. | Crimp gadget, tip loss within tolerance. | Star >= 0.95 or a documented ceiling from slice 0. |
| 7 | **Island bridges**: apple leaf. | Small-gap relaxation. | Apple >= 0.95 with bridge cost <= 2 %. |
| 8 | **Dispatcher**: solid, band, composite, with heart and arrow untouched, plus warnings for anything approximated. | Regression safety. | All fixtures run through one entry point. |
| 9 | **Performance**: instanced rendering, matrix cache, worker compile, budget gates in CI. | 60 fps at P = 6000. | 4.3 gates green in the verify-fold-ui run. |
| 10 | **Cleanup**: retire special-case solvers once covered. Docs and `report.warnings` text. | n/a | Old paths deleted, tests green. |

Run `.agents/skills/verify-fold-ui` before claiming any UI slice works (per `AGENTS.md`).

## 7. Open questions

- **Q1 (owner).** Is a final silhouette that is 5 to 25 % of the sheet area acceptable, with the camera zooming to fit? Without it, thin shapes cannot meet the area rule (3.5). The alternative is dropping `AREA_RATIO_GOAL = 0.55` only for band-like targets.
- **Q2.** Is the gap bound for bridges (default 15 % of diagonal, 2 % visible area) right? Should a bridge show a colour change so it reads as a fold?
- **Q3.** Is the "slightly flat" final pose (R5, z-offset layers) fine, or must it be exactly planar?
- **Q4.** Panel budget: `maxPanels` is 180 today. Band routes need up to about 6000 instanced panels. Does the verify run accept that on mobile?
- **Q5.** Does the band-union IoU ceiling pass 0.95 for the 5-tip star? Unknown until slice 0. Tips narrower than w_min may force a hub-plus-flaps design instead.
- **Q6.** Does a 2D crimp beat the budget law in 3.5? If yes, thin shapes could be larger. Needs a small proof or a counter-example from slice 0.
- **Q7.** Rigid foldability of every route (especially nested crossings) is not proven. Slice 4 tests one crossing. More crossings are unproven [D].
- **Q8.** Smooth curves: how many miter creases per full turn keep IoU >= 0.95 on the ring, and what does that do to K?
- **Q9.** Strokes with caps and joins from SVG `stroke-*`: treat as band directly (no skeleton needed)?

## References

- Demaine, Demaine, Mitchell, "Folding flat silhouettes and wrapping polyhedral packages: New results in computational origami", Computational Geometry 16(1), 2000, 3-21. SoCG 1999 version. https://erikdemaine.org/papers/CGTA2000/ , https://arxiv.org/pdf/cs/9908006
- Demaine, Fekete, Lang, "Circle Packing for Origami Design Is Hard", Origami 5, 2011. https://arxiv.org/pdf/1008.1224
- Lang, tree method and TreeMaker. Chapter 16 of Demaine and O'Rourke. https://www.cambridge.org/core/books/geometric-folding-algorithms/tree-method/D707B38D6059199B14D27EC3A48E2621 , MIT 6.849 notes https://courses.csail.mit.edu/6.849/fall12/lectures/L05_images.pdf
- Demaine, Tachi, "Origamizer: A Practical Algorithm for Folding Any Polyhedron", SoCG 2017. https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.SoCG.2017.34
- Benbernou, Demaine, Demaine, Ovadya, "Universal Hinge Patterns to Fold Orthogonal Shapes", Origami 5. https://dspace.mit.edu/handle/1721.1/62667
- Demaine, Demaine, Ku, "Folding Any Orthogonal Maze". https://erikdemaine.org/papers/MazeFolding_Origami5/paper.pdf
- Demaine et al., box pleating. https://erikdemaine.org/papers/BoxPleating_Origami5/
- Demaine, Demaine, Lubiw, "Folding and One Straight Cut Suffice". https://erikdemaine.org/foldcut/
- Bern, Hayes, "The complexity of flat origami", SODA 1996. https://www.osti.gov/biblio/416799
- Arkin et al., "When Can You Fold a Map?". https://arxiv.org/pdf/cs/0011026
- Aichholzer, Aurenhammer, Alberts, Gaertner, "A Novel Type of Skeleton for Polygons", J.UCS 1(12), 1995. https://publications.ist.tugraz.at/abstracts/aaag-ntsp-95/index.html
- Demaine, O'Rourke, *Geometric Folding Algorithms*, Cambridge UP, 2007. https://www.cambridge.org/universitypress/subjects/computer-science/algorithmics-complexity-computer-algebra-and-computational-g/geometric-folding-algorithms-linkages-origami-polyhedra
- Not re-read this session [M]: Blum 1967 (medial axis); Edmonds and Johnson 1973 (route inspection); Lang, "A computational algorithm for origami design", SoCG 1996.
