# Design principles

The baseline for every surface on the fold-ui site and every component in the registry. When a change breaks a rule here, change the rule here first or don't make the change.

## 1. Paper

The site is made of one material: washi, an opaque, fibrous paper.

- **Two faces.** Every sheet that folds has a face and a back, `--fold-face` and `--fold-back`. A fold always shows the back. Nothing is two-sided on one face.
- **Real creases.** A crease is a 1px line in `--rule`, the paper's own shadow. Where two sheets meet, the valley line sits above a lit ridge (`.crease`). Fold shading comes from the angle of the paper, `1 − cos θ`, never from a painted gradient.
- **Cut edges.** `border-radius` is 0 everywhere: buttons, cards, inputs, code blocks, focus rings, demos. The only break in a rectangle is a folded corner (`.fold-corner`), and that shows the back face.
- **Layered, not floating.** A sheet that sits on another shows the sheet below as a crisp offset edge (`--lift`). No soft drop shadows.
- **Honest texture.** One static fibre texture (`--washi`), faint enough that text never sits on noise you can see. It does not move.
- **Never:** glass, backdrop blur, glow, gradients, gradient text, metallic sheen, or shadows with blur used as decoration.

## 2. Ma (間): the space is part of the work

Empty space is placed, not left over. Each section has one job and room around it. Spacing inside a group is tighter than between groups, and section padding steps on the 4px scale (`py-20 lg:py-28`), not by eye.

## 3. Kanso (簡素): only what is needed

Remove before adding. Three type sizes per section at most (display or title, name, text) plus code. One action is primary per surface. Advanced controls sit one level down (the "Paper, feel and order" disclosure), not in the first view.

## 4. Shibui (渋い): quiet until touched

Surfaces are plain at rest and show their depth in the hand: a corner folds back on hover or focus, a drawer hinges as you open it, letters fold when you flick them. One strong fold idea per surface. Nothing moves on its own except a fold that plays once as it comes into view.

## 5. Fukinsei (不均整): balance without symmetry

The layout is a 12-column grid with uneven pairs: 5 and 7, 7 and 5. Headings sit left with their text to the right, so the eye travels. Edges still line up to the grid; asymmetry is in the weights, not in sloppy alignment.

## 6. Seijaku (静寂): calm

No auto-playing loops, no parallax, no attention-seeking motion. Theme changes ease the ground and ink over 240 ms. Sound plays only when someone presses a pad.

## 7. Colour: Sanzo Wada's combinations

Every colour comes from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (first published in the 1930s, republished by Seigensha in 2010). The values are from Matt DesLauriers' dataset ([dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations), MIT), which builds on Dain M. Blodorn Kim's transcription. Only the combinations the site uses are vendored, in `lib/wada/combinations.json`.

A **theme is one combination**, two to four book colours, with a role for each: paper, ink, secondary, accent, and the two origami faces. Lighter grounds (`--paper`, `--sheet`) are the paper colour mixed toward white in OKLCH; `--stage` is the book colour itself. The faces are always book colours (or the theme's ink).

Text must pass WCAG AA on every ground it sits on. Body ink aims higher: 7:1 when the book colour is used, 12:1 when it has to be derived. When a book colour fails as text, the theme keeps it for surfaces and **derives** a text colour from it: same hue, lightness moved until it passes. It never drops the combination.

| No. | Book colours | Ink (min ratio) | Secondary text | Accent text | Text on accent | Strong rule (3:1) | Faces |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 104 Carmine | Carmine Red `#a62c37`, Sulpher Yellow `#f5ecc2` | `#590412` derived, 12.17 | `#8c4445` 5.83 | `#a62c37` 5.82 | `#fbf9f0` 6.56 | `#7e1824` 8.64 | `#590412` / `#a62c37` |
| 52 Sumi | Sulpher Yellow `#f5ecc2`, Black `#111314` | `#111314` 15.67 | `#49473c` 7.85 | `#111314` 15.67 | `#fbf9f0` 17.67 | `#111314` 15.67 | `#111314` / `#f5ecc2` |
| 221 Slate | Carmine Red `#a62c37`, Neutral Gray `#b6bfc1`, Black `#111314` | `#111314` 9.95 | `#393d3e` 5.87 | `#95192a` derived, 4.58 | `#eef2f3` 7.60 | `#111314` 9.95 | `#111314` / `#a62c37` |
| 228 Lemon | Carmine Red `#a62c37`, Pale Lemon Yellow `#ffefae`, Neutral Gray `#b6bfc1` | `#252c2e` derived, 12.32 | `#615c48` 5.81 | `#a62c37` 6.00 | `#fdfaed` 6.61 | `#697173` 4.33 | `#b6bfc1` / `#a62c37` |
| 190 Buff | Ivory Buff `#ebd3a2`, English Red `#d96629`, Black `#111314` | `#111314` 12.75 | `#474135` 6.92 | `#99420f` derived, 4.58 | `#faf5eb` 6.15 | `#6f3b22` 6.18 | `#111314` / `#d96629` |

Ratios are the lowest across `--paper`, `--sheet` and `--stage`. `tests/themes.test.mjs` checks every one, and that `app/theme.css` matches the generator.

**Wada mix** (the default) lays each section on its own combination: the page in No. 52, the hero in No. 104, origami text in No. 221, origami SVG in No. 228, install in No. 190. The switch in the header paints the whole page in one combination instead, and remembers the choice. To add a theme, add the combination to the JSON, a row to `THEMES` in `lib/themes.ts`, and run `pnpm themes`.

## 8. Motion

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

## 9. Review: the 16 nudge principles

Each layout pass is read against Shift Nudge's sixteen: typography, grids, colour, communication, proportion, clarity, precision, order, affordance, motion, efficiency, restraint, visuals, universal, accessibility, responsibility. Findings go in [`docs/landing/nudge.md`](../landing/nudge.md).

## 10. No kitsch, plain copy

No cherry blossoms, torii, brush fonts, rising suns, or decorative kanji. Japanese appears only where it means something: 折り紙 is an example word for the origami engine, because it folds. Copy says what a thing does, in short sentences, then shows it. No em dashes, no buzzwords, no "seamless".
