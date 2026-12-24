# Design principles

The baseline for every surface on the fold-ui site and every component in the registry. When a change breaks a rule here, change the rule here first or don't make the change.

## 1. Paper

The folding surfaces are washi, an opaque, fibrous paper, set against woven cloth.

- **Two faces.** Every sheet that folds has a face and a back, `--fold-face` and `--fold-back`. A fold always shows the back. Nothing is two-sided on one face.
- **Real creases.** A crease is a 1px line in `--rule`, the paper's own shadow. Where two sheets meet, the valley line sits above a lit ridge (`.crease`). Fold shading comes from the angle of the paper, `1 − cos θ`, never from a painted gradient.
- **Cut edges.** `border-radius` is 0 everywhere: buttons, cards, inputs, code blocks, focus rings, demos. The only break in a rectangle is a folded corner (`.fold-corner`), and that shows the back face.
- **Contained, not floating.** Blocks partition one frame (see 2). Inside a demo, a sheet that sits on another shows the sheet below as a crisp offset edge (`--lift`). No soft drop shadows.
- **Honest texture.** Static fibre texture (`--washi`) on paper, low-contrast weave under text and full-strength dyes on unlettered cloth.
- **Never:** glass, backdrop blur, glow, gradients, gradient text, metallic sheen, or shadows with blur used as decoration.

## 2. One sheet, partitioned (the cover of Wada's dictionary)

This section is for every page except `/sdk`, which is laid out as described at the end of it.

The reference is the Seigensha cover of *A Dictionary of Color Combinations*: a kraft ground, one contained rectangle split into flat colour blocks of different sizes, thin even gutters of the ground between them, the title inside a block in the ground colour and the small text in another block.

- **One frame.** `main` is a single `.frame`. Every section, the hero included, is a set of blocks (`.leaf`) that partition the same 12 columns. Nothing floats on the ground and nothing sits outside a block except the header and the frame's own margin.
- **One gutter.** Blocks are separated by `--seam` (4px on the landing page) of the ground, everywhere: between blocks in a row, between rows, between sections. Square corners.
- **Different sizes, one container.** The hero is a tall title block, the widest block for the folding word, two small blocks for the lead and the combination, and a full-width block for the install command. Each section opens with a title block (4 columns, in colour), a one-column textile and a lead block (7 columns, paper), then its working blocks.
- **Colour blocks and paper blocks.** A colour block (`.leaf-1`, `.leaf-2`, `.leaf-3`) is a flat book colour carrying headings and lead text. Working content (demos, code, controls) sits in paper blocks (`.leaf`, `--sheet`; demos on `--stage`), because code and controls need the calmest ground.

**`/sdk` is an index and one stage.** A grouped index of components sits beside one stage sheet that shows the chosen one. Choosing another folds the sheet to show it, each component with its own fold. The face of the sheet alternates between paper and a back tinted by group. The rest of the page is one column with thin rules, without colour blocks or gutters.

## 3. Ma (間): the space is part of the work

Empty space is placed, not left over. It lives inside blocks (`--pad`, 16 to 28px on the landing page), not between them: the gutters stay thin so the page reads as one sheet. Spacing inside a group is tighter than between groups.

## 4. Kanso (簡素): only what is needed

Remove before adding. One display face and one text face (Bricolage Grotesque, set with optical sizing for both roles) and Azeret Mono for code only. Three type sizes per section at most (display or title, name, text) plus code. Display type sits inside a colour block in the ground colour; small supporting text sits in a different block. One action is primary per surface. Advanced controls sit one level down (the "Paper, feel and order" disclosure), not in the first view.

`/sdk` uses Shippori Mincho for display and the index, Zen Kaku Gothic New for text and M PLUS 1 Code for code, with one fixed palette: cool washi, sumi ink, one red, pale blue on the back of the paper and a muted tint per group. The palette switch and section 8 do not apply there.

## 5. Shibui (渋い): quiet until touched

Surfaces are plain at rest and show their depth in the hand: a corner folds back on hover or focus, a drawer hinges as you open it, letters fold when you flick them. One strong fold idea per surface. Nothing moves on its own except a fold that plays once as it comes into view.

## 6. Fukinsei (不均整): balance without symmetry

Blocks pair unevenly on the 12-column grid: 5 and 7, 7 and 5, 4 and 3. Title blocks sit left with their lead to the right, so the eye travels. Which colour leads changes from section to section (hero and origami text lead with the first colour, components and SVG with the second, install with the first again), so the page has rhythm without a second combination. Edges still line up to the grid; asymmetry is in the weights, not in sloppy alignment.

## 7. Seijaku (静寂): calm

No auto-playing loops, no parallax, no attention-seeking motion. A theme change eases the blocks and ink over 240 ms. Sound plays only when someone presses a pad.

## 8. Colour: one Wada-inspired palette at a time

Every colour comes from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (first published in the 1930s, republished by Seigensha in 2010). The values are from Matt DesLauriers' dataset ([dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations), MIT), which builds on Dain M. Blodorn Kim's transcription. Only what the site uses is vendored, in `lib/wada/combinations.json`.

- **Two plates, one palette.** Choose five or six colours from two plates. The first plate number remains the storage key. The switch shows every dye and the palette name. These are site palettes, not numbered reproductions of individual plates.
- **Ground and navigation.** Print `--nav-dye` at 25% over `--paper` to make `--nav`. Both source colours come from the selected plates. `--sheet` and `--stage` are lighter cuts of that ground for code and demos.
- **Roles.** Use exact book colours for the three blocks and two fold faces. Use `--stitch` for woven accents. Reserve full-strength prints for unlettered swatches; only use contrast-checked shades behind text.
- **Legibility.** Body ink reaches 7:1 on paper and navigation. Secondary text and text on colour blocks must pass 4.5:1. Adjust lightness when needed. Test both the base fill and the printed thread.

`lib/themes.ts` lists each palette and its sources. Run `pnpm themes` to generate `app/theme.css` and print contrast ratios. `tests/themes.test.mjs` checks the colours against the source plates and the generated stylesheet.

## 9. Motion

From Apple's *Designing Fluid Interfaces*:

1. Respond on pointer-down. Feedback starts on contact, not on release.
2. Track the hand 1:1 and keep the grab offset.
3. Everything is interruptible. Animations start from the live value and keep velocity when retargeted.
4. Springs, not durations: damping 1 by default, below 1 only after a flick.
5. Hand the release velocity to the spring.
6. Project momentum to choose the resting state.
7. Leave the way you came; open from the trigger.
8. Resist at the edges with a rubber band instead of a hard stop.
9. `transform` and `opacity` only. Reduced motion turns every fold into a 180 ms cross-fade.

And Apple's eight principles, used as the names we reason with: purpose, agency, responsibility, familiarity, flexibility, simplicity (not minimalism), craft, and delight as the result of the other seven.

## 10. Review: the 16 nudge principles

Each layout pass is read against Shift Nudge's sixteen: typography, grids, colour, communication, proportion, clarity, precision, order, affordance, motion, efficiency, restraint, visuals, universal, accessibility, responsibility. Findings go in [`docs/landing/nudge.md`](../landing/nudge.md).

## 11. No kitsch, plain copy

No cherry blossoms, torii, brush fonts, rising suns, or decorative kanji. Japanese appears only where it means something: 折り紙 is an example word for the origami engine, because it folds. Copy says what a thing does, in short sentences, then shows it. No em dashes, no buzzwords, no "seamless".

## Reading path and text placement

Every block holds one phrase of a single sentence and sets it in a different place, as on the cover of the dictionary: bottom-left in one block, centred in the next, top-right in a third. The anchors zigzag so each phrase sits across from the one before it. DOM order is the reading order; on a narrow screen the blocks stack in that order and keep their anchors where they fit.

## Folds are turned, never scaled

A folding surface keeps its layout size and rotates in 3D about its hinge. Whatever paints it (background, border, shadow) is on the turning face. Only the layout box may shrink, and nothing is clipped to it. No fold uses `scale`, `height` or `width` on the painted surface.
