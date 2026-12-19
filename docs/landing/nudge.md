# Landing critique against the Wada cover (after the baseline correction)

Read at 1280 px (1x) and 375 px from full-page captures, compared with the owner's reference: the Seigensha cover of *A Dictionary of Color Combinations* (not committed). On the cover, grey, green, orange, red and olive rectangles of different sizes sit on one buff sheet, separated by thin gutters of the same buff. The title is set in the ground colour inside the green block, and the small English line sits in a different block.

## Nudge (16 principles)

### Summary

The page sells a folding UI kit for React and shadcn/ui to a developer deciding whether to install it. It now reads as one printed sheet, not a stack of cards: one combination (No. 221 by default), one buff ground, and blocks that fill a shared frame.

### What's off

1. **Demo stages leave empty paper.** The FoldDrawer stage is about 380 px tall for a 60 px closed drawer, so most of the right block is empty space without a purpose. On the cover every block holds either colour or a word. (5. Proportion)
2. **The origami text strip lies flat and long at rest.** At progress 0 the playground shows a dashed bar across the block, which reads like a loading state until you drag it. This is the honest flat state of the engine, but it is the weakest frame on the page. (4. Communication)
3. **At 320 px the theme name truncates** ("No. 221 Carmine and bl..."). The swatch row still shows the combination, and the select keeps its full accessible name, so this is acceptable but not elegant. (14. Universal)
4. **Paper blocks are a lighter sheet, not the ground.** The cover has no white blocks: everything that isn't coloured is the ground. We use a lighter sheet (#f8f0df) for blocks that carry long text and code, because small text on the buff ground alone is low-contrast and the code needs a quiet surface. This is a deliberate departure, recorded in PRINCIPLES section 2. (3. Color)

### Questions to push it

1. Should each demo stage size to its demo (with the block shrinking), or should the stage take a colour block so the empty space reads as placed? (5. Proportion)
2. Should the origami text playground open with its word folded, the way the hero does, so the strip reads as paper before it reads as a bar? (4. Communication)

### Working well

- **One frame, one gutter.** Every block in the hero, the section heads, the demos, Synth, Install and the footer shares the same 6 px seam of the ground. Nothing floats, and corners are square. (2. Grids, 8. Order)
- **The lead colour rotates and the combination does not.** The hero leads with Black; Components with Carmine; Origami text with Black; SVG with Carmine; Synth with Neutral Gray; Install with Black. The switch changes all of them at once. (3. Color)
- **The display type follows the cover's rule.** The headline is set in the ground colour inside the black block, and the lead sentence and the combination name sit in different blocks. One display and text face (Bricolage Grotesque, optical sizing), with mono only for code. (1. Typography)
- **The origami faces come from the same combination.** FOLD folds Black over Carmine Red in No. 221, Dusky Green over Jasper Red in No. 219, and so on. (3. Color)

## Impeccable critique

| Heuristic | Score | Note |
| --- | --- | --- |
| Visibility of system status | 3 | The switch shows the combination as swatches and a number; the fold readouts are gone. |
| Match with the real world | 4 | Cut paper with square corners, one ground, folded corners on interactive paper only. |
| User control | 3 | Folds can be grabbed mid-flight; the theme persists and can be changed from every page width. |
| Consistency | 4 | One seam, one padding scale, one radius (0), the same block grammar in every section. |
| Aesthetic and minimal design | 3 | No gradients, glow or blur. The empty demo stages are the main loss. |
| Accessibility | 4 | Every combination passes AA on its grounds and blocks (table in PRINCIPLES section 8); reduced motion becomes a cross-fade. |

**AI slop test.** Passes. Nothing here looks like a SaaS template: there are no hero metrics, no identical card grids, no gradient text and no glass. The colour strategy is *committed* (one combination carries 30 to 50 percent of the surface), and it comes from a 1930s print source, not from the product category.

**Category reflex.** A developer UI kit would usually get a dark theme with a neon accent, or editorial monochrome. A buff ground with Carmine and Black is not the obvious answer to either.

**Priority fixes for the next pass:** size the demo stages to their content; open the origami text playground folded; then shorten the switch label below 360 px to the number alone.

---

# Landing critique (nudge, before the redesign)

Read at 1280 px (1x) and 375 px from `before-*.png` and full-page captures of head 2f68f04.

## Summary

The page has to sell a folding UI kit for React and shadcn/ui to someone deciding whether to install it. Today it reads like a sketchbook of demos. The origami text engine, which is the most distinctive thing the project has, does not appear at all.

## What's off

1. **The hero's job is unclear.** The loudest element is a solid vermilion box with a paper fan, a degree readout, "Fold shut", "Drag up to fold" and four theme tabs. The headline is the bare package name. The install box shows the placeholder "Install with shadcn" instead of a command, and a stray `<FoldDrawer open={open}> ↓` sits below it with no role. (6. Clarity)
2. **The accent means everything at once.** Vermilion fills the hero box and the footer, colors every eyebrow number, the "0% FOLDED" readout and the active-tab underline. Nothing tells you which red is clickable. (3. Color)
3. **There is too much monospace telemetry.** Uppercase mono labels like "01 / 03", "SCROLL TO FOLD", "3 SEQUENTIAL FLAPS · 240PX TOTAL RANGE", "35.6580° N", "Scroll to fold this header 0°" and "4× CHAINED FOLDDRAWER" give the page six or more type roles per section, and every label shouts at the same weight. (1. Typography, 12. Restraint)
4. **The demo copy talks about the code, not about what a buyer gets.** The archive cards ("Zero-Jitter Sticky Spacer", "Optical Grotesque Pairing … telemetry", "Single rAF Scroll Spine") are implementation notes dressed as content. The pocket map uses fake coordinates. The agent prompt is a wall of mono text. (4. Communication)
5. **The columns leave dead space and controls sit far from what they change.** In FoldDrawer and ViewportUnfold the side column has about 200 px of empty space between the description and its controls, which are pinned to the bottom, away from the demo they drive. (5. Proportion, 2. Grids)
6. **The footer is broken.** It is a ViewportUnfold at the very end of the page, so it can never finish opening. The final screen is a skewed, unreadable red band above about 300 px of blank paper. (16. Responsibility)
7. **The navigation lists demos, not products.** "Cascade" and "Agent Prompt" sit beside the three components, origami text is missing, and the four surface themes (Chalk, Matcha, Carbon, Cyanotype) restyle the whole site from inside the hero. (14. Universal, 12. Restraint)
8. **Small grey text is everywhere.** Muted 11 to 13 px mono labels and 14 px grey side-column body text probably fall near or under 4.5:1 (estimate). (15. Accessibility)

## Questions it raises

1. In the first five seconds, should a visitor copy the install command or play with something? Right now the page asks for both and gives neither priority. (6. Clarity)
2. Does the theme switcher sell the library, or the demo site? (12. Restraint)
3. Is the buyer hunting for one component, or exploring? If hunting, each component needs its own install line and real usage code next to its demo. (6. Clarity)

## Fix plan

- Make the hero one signature moment: the origami text engine folding "FOLD" on bare paper, with a headline that says what the library is, a real install command and one secondary link.
- Use one accent, reserved for interaction and for the back of the origami paper. Remove the four surface themes, the grid backgrounds, the dashed borders and the telemetry labels.
- Give each component the same treatment: what it does, the props that matter, a live demo with its controls beside it, real code, and a per-component install line.
- Add an origami text section with editable text and real engine code, and credit font-strip.
- Keep Fold Synth, framed plainly. Replace the agent prompt with a short install section and use a static footer.
- Cap each section at three type sizes. Use mono only for code.
