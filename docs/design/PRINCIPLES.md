# Design principles

The baseline for every surface on the fold-ui site and every component in the registry. When a change breaks a rule here, change the rule here first or don't make the change.

## 1. Paper

The site is made of one material: washi, an opaque, fibrous paper.

- **Two faces.** Every sheet that folds has a face and a back, `--fold-face` and `--fold-back`. A fold always shows the back. Nothing is two-sided on one face.
- **Real creases.** A crease is a 1px line in `--rule`, the paper's own shadow. Where two sheets meet, the valley line sits above a lit ridge (`.crease`). Fold shading comes from the angle of the paper, `1 − cos θ`, never from a painted gradient.
- **Cut edges.** `border-radius` is 0 everywhere: buttons, cards, inputs, code blocks, focus rings, demos. The only break in a rectangle is a folded corner (`.fold-corner`), and that shows the back face.
- **Contained, not floating.** Blocks partition one frame (see 2). Inside a demo, a sheet that sits on another shows the sheet below as a crisp offset edge (`--lift`). No soft drop shadows.
- **Honest texture.** One static fibre texture (`--washi`), faint enough that text never sits on noise you can see. It does not move.
- **Never:** glass, backdrop blur, glow, gradients, gradient text, metallic sheen, or shadows with blur used as decoration.

## 2. One sheet, partitioned (the cover of Wada's dictionary)

The reference is the Seigensha cover of *A Dictionary of Color Combinations*: a kraft ground, one contained rectangle split into flat colour blocks of different sizes, thin even gutters of the ground between them, the title inside a block in the ground colour and the small text in another block.

- **One frame.** `main` is a single `.frame`. Every section, the hero included, is a set of blocks (`.leaf`) that partition the same 12 columns. Nothing floats on the ground and nothing sits outside a block except the header and the frame's own margin.
- **One gutter.** Blocks are separated by `--seam` (6px) of the ground, everywhere: between blocks in a row, between rows, between sections. Square corners.
- **Different sizes, one container.** The hero is a tall title block, the widest block for the folding word, two small blocks for the lead and the combination, and a full-width block for the install command. Each section opens with a title block (5 columns, in colour) beside a lead block (7 columns, paper), then its working blocks.
- **Colour blocks and paper blocks.** A colour block (`.leaf-1`, `.leaf-2`, `.leaf-3`) is a flat book colour carrying headings and lead text. Working content (demos, code, controls) sits in paper blocks (`.leaf`, `--sheet`; demos on `--stage`), because code and controls need the calmest ground.

## 3. Ma (間): the space is part of the work

Empty space is placed, not left over. It lives inside blocks (`--pad`, 20 to 40px), not between them: the gutters stay thin so the page reads as one sheet. Spacing inside a group is tighter than between groups.

## 4. Kanso (簡素): only what is needed

Remove before adding. One display face and one text face (Bricolage Grotesque, set with optical sizing for both roles) and Azeret Mono for code only. Three type sizes per section at most (display or title, name, text) plus code. Display type sits inside a colour block in the ground colour; small supporting text sits in a different block. One action is primary per surface. Advanced controls sit one level down (the "Paper, feel and order" disclosure), not in the first view.

## 5. Shibui (渋い): quiet until touched

Surfaces are plain at rest and show their depth in the hand: a corner folds back on hover or focus, a drawer hinges as you open it, letters fold when you flick them. One strong fold idea per surface. Nothing moves on its own except a fold that plays once as it comes into view.

## 6. Fukinsei (不均整): balance without symmetry

Blocks pair unevenly on the 12-column grid: 5 and 7, 7 and 5, 4 and 3. Title blocks sit left with their lead to the right, so the eye travels. Which colour leads changes from section to section (hero and origami text lead with the first colour, components and SVG with the second, install with the first again), so the page has rhythm without a second combination. Edges still line up to the grid; asymmetry is in the weights, not in sloppy alignment.

## 7. Seijaku (静寂): calm

No auto-playing loops, no parallax, no attention-seeking motion. A theme change eases the blocks and ink over 240 ms. Sound plays only when someone presses a pad.

## 8. Colour: one Wada combination at a time

Every colour comes from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (first published in the 1930s, republished by Seigensha in 2010). The values are from Matt DesLauriers' dataset ([dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations), MIT), which builds on Dain M. Blodorn Kim's transcription. Only what the site uses is vendored, in `lib/wada/combinations.json`.

- **The ground never changes.** Every theme is printed on Ivory Buff `#ebd3a2`, a warm kraft from the book, with the same static fibre texture. The ground is what unifies the site. `--sheet` and `--stage` are lighter cuts of the same paper, mixed toward white in OKLCH, for code and demos.
- **One combination for the whole page.** Wada pairs two or three colours, so a view uses at most three book colours plus the ground and ink. Sections change which colour leads and how much area it takes, never the combination. The switch in the header swaps the whole site at once and remembers the choice.
- **Roles.** `--block-1` to `--block-3` are the combination's colours, exact book values, the leading one first. A two-colour combination's third block is the paper stage. `--fold-face` and `--fold-back` are two of the same colours, so folds belong to the page. Ink is the combination's own black when it has one, otherwise a sumi mixed from the ground's hue. The accent (links, focus) is one book colour of the combination.
- **Flat fills.** Blocks are flat book colour with the fibre texture over them. No gradients, ever.

Text must pass WCAG AA on every ground it sits on; body ink reaches 7:1 at least and aims for 12:1. Text in a colour block is the ground colour when it passes 4.5:1, as on the cover; otherwise ink; otherwise a colour derived from the ground. The leading block always carries ground-coloured text. When a book colour fails as text it stays a surface and a text colour is **derived** from it: same hue, lightness moved until it passes.

Curated so each one works as a whole site (red and black first, the tones the site started with). The first is the default.

| No. | Blocks, leading first | Ink (min ratio) | Accent text | Text on blocks 1 · 2 · 3 (ratio) | Faces |
| --- | --- | --- | --- | --- | --- |
| 221 Carmine and black | Black `#111314`, Carmine Red `#a62c37`, Neutral Gray `#b6bfc1` | `#111314` 12.75 | `#a62c37` 4.73 | #ebd3a2 12.75 · #ebd3a2 4.73 · #111314 9.95 | `#111314` / `#a62c37` |
| 117 Carmine | Carmine `#cc1236`, Black `#111314` | `#111314` 12.75 | `#b71832` 4.51 derived | #f8f0df 5.00 · #ebd3a2 12.75 | `#111314` / `#cc1236` |
| 177 Burnt lake | Pale Burnt Lake `#802626`, Buffy Citrine `#96874d`, Grayish Lavender - A `#b5b1d8` | `#261e0e` 11.28 | `#802626` 6.46 | #ebd3a2 6.46 · #261e0e 4.61 · #261e0e 8.04 | `#802626` / `#96874d` |
| 219 Dusky green | Dusky Green `#004f46`, Jasper Red `#eb5324`, Chromium Green `#719470` | `#261e0e` 11.28 | `#004f46` 6.51 | #ebd3a2 6.51 · #261e0e 4.55 · #261e0e 4.84 | `#004f46` / `#eb5324` |
| 212 Pompeian | Pompeian Red `#ab2439`, Orange Citrine `#986f2d`, Salvia Blue `#97acc8` | `#261e0e` 11.28 | `#ab2439` 4.72 | #ebd3a2 4.72 · #080400 4.52 · #261e0e 7.10 | `#ab2439` / `#986f2d` |

Ratios are the lowest across `--paper`, `--sheet` and `--stage`. `tests/themes.test.mjs` checks every one, that each theme is a whole book combination of two or three colours, that the ground, blocks and faces are exact book values, and that `app/theme.css` matches the generator. To add a theme, add the combination to the JSON, a row to `THEMES` in `lib/themes.ts`, and run `pnpm themes`.

Dropped: No. 52, 104, 190 and 228. Each had a pale colour that could only serve as the ground, which the fixed ground now does, leaving one or two colours too few to partition a page.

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
