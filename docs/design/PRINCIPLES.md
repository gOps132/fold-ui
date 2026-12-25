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

## 2. The front page, and the framed pages

**`/` is one long sheet.** A wrap of at most 72rem holds, in this order: the hero, the components, the editor, style, folding by scrolling, install, a folded "or" and the letter for agents. Sections are separated by space and thin rules, not by colour blocks or gutters.

- **Hero.** A pleated sheet fills the first screen under a sticky header. The headline is a paper label stuck on it. Scrolling folds the sheet into the logo in the header.
- **Components.** A grouped index sits beside one stage sheet that shows the chosen component. Choosing another folds the sheet to show it, each component with its own fold. The face of the sheet alternates between paper and a tinted back.
- **One component, one source.** The stage renders the registry components themselves. When the page needs something to look or move better, change the registry component, so people who install it get the same result.

**`/playground` keeps the frame** of the Seigensha cover of *A Dictionary of Color Combinations*: `main` is one `.frame`, partitioned into blocks (`.leaf`, and `.leaf-1` to `.leaf-3` for colour blocks) on 12 columns, separated by one gutter (`--seam`) of the ground, with square corners. Colour blocks carry headings. Demos, code and controls sit in paper blocks, because they need the calmest ground.

## 3. Ma (間): the space is part of the work

Empty space is placed, not left over. On the front page it separates sections. On the framed pages it lives inside blocks (`--pad`), and the gutters stay thin so the page reads as one sheet. Spacing inside a group is tighter than between groups.

## 4. Kanso (簡素): only what is needed

Remove before adding. Shippori Mincho for display and the index, Zen Kaku Gothic New for text and M PLUS 1 Code for code, on every page. Three type sizes per section at most (display or title, name, text) plus code. One action is primary per surface. Advanced controls sit one level down (the pleated list of paper settings), not in the first view.

## 5. Shibui (渋い): quiet until touched

Surfaces are plain at rest and show their depth in the hand: a corner folds back on hover or focus, a drawer hinges as you open it, letters fold when you flick them. One strong fold idea per surface. Nothing moves on its own except a fold that plays once as it comes into view.

## 6. Fukinsei (不均整): balance without symmetry

Columns pair unevenly: the index is narrow beside the stage, and a section's words are narrower than its working sheet. Edges still line up; asymmetry is in the weights, not in sloppy alignment.

## 7. Seijaku (静寂): calm

No auto-playing loops, no parallax, no attention-seeking motion. A palette change on `/playground` eases the blocks and ink over 240 ms.

## 8. Colour

`/` is printed in one fixed set, whatever `/playground` saved: cool washi, sumi ink, one red, pale blue on the back of the paper and a muted tint per component group. It is light only. `app/_landing/landing.css` holds the values.

Elsewhere the site uses one Wada-inspired palette at a time. Every colour comes from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (first published in the 1930s, republished by Seigensha in 2010). The values are from Matt DesLauriers' dataset ([dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations), MIT), which builds on Dain M. Blodorn Kim's transcription. Only what the site uses is vendored, in `lib/wada/combinations.json`.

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

DOM order is the reading order, and a narrow screen stacks in that order. Nothing scrolls sideways at 390px.

## Folds are turned, never scaled

A folding surface keeps its layout size and rotates in 3D about its hinge. Whatever paints it (background, border, shadow) is on the turning face. Only the layout box may shrink, and nothing is clipped to it. No fold uses `scale`, `height` or `width` on the painted surface.
