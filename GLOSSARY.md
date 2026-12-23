# Glossary

Terms for the uncut folding solver. See `docs/uncut-solver.md` for the design.

**Sheet**
The single uncut square of paper every fold starts from.
_Avoid_: canvas, page

**Target**
The shape the sheet is asked to become, taken from a pasted SVG.

**Silhouette**
The outline you see when the folded sheet is viewed flat from above.

**Footprint**
The region of the plane covered by at least one layer of folded paper. The visible silhouette is the footprint.

**Layer count**
How many layers of paper lie over a point of the footprint. Summed over the footprint it equals the sheet's area.

**Island**
A connected piece of the target. A target with two islands has empty space between them.

**Hole**
A region fully enclosed by the target that stays empty. A hole comes from folding the paper around it, never from cutting.

**Gap**
The empty distance between two islands.

**Bridge**
A thin folded band of paper that crosses a gap so the sheet stays one piece.

**Band**
A strip-shaped part of the target, of roughly constant width, that the sheet follows when it is folded.

**Laminate**
The whole sheet pleated into one straight multi-layer band, ready to be folded along its length.

**Crease**
A straight line along which the paper folds.

**Hinge**
A crease shared by exactly two panels. It stays closed throughout the motion.

**Panel**
A flat piece of the sheet between creases. It moves rigidly.

**Tuck**
Paper stacked as layers behind visible panels so the sheet's area is conserved.

**Fold mode**
The default mode. The sheet is never cut.

**Cut mode**
An opt-in mode where the sheet may be cut along shared edges.

**Surface**
What the paper is folded on: nothing, so it turns freely in the air, or a table it lies on and never passes through. It is nothing unless asked for.

**View**
Where the folded paper is seen from: a tilt and a turn. It changes the picture, never the fold.
_Avoid_: camera angle, perspective

**Tilt**
How far the eye is lowered from straight above towards the table's near edge, in degrees.

**Turn**
How far the paper is turned clockwise on the table, in degrees. The lamp stays where it is.

**Orbit**
Changing the view by dragging. It is off unless asked for.

**Moment**
A recognisable state of the paper while it folds: the sheet, the strip, or the figure.
_Avoid_: phase, stage

**Step**
A moment of the fold with the style and view the paper has there. In between steps they blend.
_Avoid_: keyframe

**Print**
Colours that lie on the paper of a finished figure, such as an emoji's. They follow the paper as it folds and never add a crease.
_Avoid_: texture, decal
