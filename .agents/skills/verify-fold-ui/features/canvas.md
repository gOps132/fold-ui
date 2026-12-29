# canvas

The playground at `/playground`: a full window sheet that holds as many folds as wanted, each set on its own.

## Sub-features

- A first visit shows one text, one shape and one sequence piece.
- "Add" opens "Text", "Shape" and "Sequence"; each puts a new piece on clear paper and selects it.
- Drag moves a fold, the corner handle sizes it, double click or Enter folds it. Arrows move, Delete removes, Ctrl or Cmd with D duplicates, Escape deselects.
- Drag the sheet to pan; pinch or Ctrl and scroll to zoom; the zoom control in the bottom left corner holds zoom out, the percentage (back to 100%), zoom in and "Show all", which fits everything. On a narrow window it is one "Zoom controls" button.
- One switch reads "Unfold all" while every piece is folded and "Fold all" otherwise. A selected fold's button reads Fold or Unfold, the one thing it will do next, as does the button under "Fold anything" on the front page.
- Settings (`aside` named "Settings"): the selected piece's content and what it is made from, then closed sections: "Start" (start sheet and trigger), "Presets", "Paper" (values and size), "Light", "Motion", "Detail", "Take it with you" (React and JSON code, "Save picture"). With nothing selected: colours, background, and a closed "Scene" section with code for the whole scene and "Remove every piece". "Done" or Escape closes it.
- A one line hint explains the canvas until it is first used.
- "Folds" in the settings lists each fold of uncut paper in order. "Previous fold", "Next fold", the arrow keys or a click choose one: its crease shows on the paper and the paper goes to the middle of that fold. "Starts at" and "Lasts" change when it happens; a timing that would make the paper collide is held at the nearest one that does not, and says so. "Usual timing" and "Reset every fold" take changes back. A sequence chooses its shape with "Folds of". Paper that folds all at once says so. Closing the group takes the mark away. Checked by `scripts/e2e-folds.mjs`.
- "Undo" (the toolbar, or Cmd or Ctrl with Z) takes back one change: one drag, one slider movement, one drag to look around, one add, delete or duplicate, or removing everything. Panning and zooming the sheet are not changes. In a text field the shortcut undoes the typing. "Remove every piece" asks in a fold-ui Alert Dialog. The history is not saved across a reload.
- The sheet is kept in this browser (`localStorage` key `fold-ui:canvas`).
- On a narrow window the settings are a bottom sheet and start closed.
- On a narrow window a tap on a fold selects it and opens its settings; dragging, panning and pinching do not. The view moves so the fold stays above the sheet. "Settings" closes it again.
- The header keeps Install on a phone, with every link a 44 px target.

## How to get to it (user POV)

"Playground" in the header of the front page.
