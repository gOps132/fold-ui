# canvas

The playground at `/playground`: a full window sheet that holds as many folds as wanted, each set on its own.

## Sub-features

- A first visit shows one text, one shape and one sequence piece.
- "Add text", "Add shape" and "Add sequence" put a new piece on clear paper and select it.
- Drag moves a fold, the corner handle sizes it, double click or Enter folds it. Arrows move, Delete removes, Ctrl or Cmd with D duplicates, Escape deselects.
- Drag the sheet to pan; pinch or Ctrl and scroll to zoom; "Show all" fits everything.
- "Fold all" and "Unfold all". A selected fold's button reads Fold or Unfold, the one thing it will do next, as does the button under "Fold anything" on the front page.
- Settings (`aside` named "Settings"): the selected piece's content, what it is made from, start sheet, paper values, own colours, size, React and JSON code, and "Save picture". With nothing selected: background, remove all, and code for the whole scene.
- "Undo" (the toolbar, or Cmd or Ctrl with Z) takes back one change: one drag, one slider movement, one drag to look around, one add, delete or duplicate, or removing everything. Panning and zooming the sheet are not changes. In a text field the shortcut undoes the typing. "Remove every piece" asks in a fold-ui Alert Dialog. The history is not saved across a reload.
- The sheet is kept in this browser (`localStorage` key `fold-ui:canvas`).
- On a narrow window the settings are a bottom sheet and start closed.
- On a narrow window a tap on a fold selects it and opens its settings; dragging, panning and pinching do not. The view moves so the fold stays above the sheet. "Settings" closes it again.
- The header keeps Install on a phone, with every link a 44 px target.

## How to get to it (user POV)

"Playground" in the header of the front page.
