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
