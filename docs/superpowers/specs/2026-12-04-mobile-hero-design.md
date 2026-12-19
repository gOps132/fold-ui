# Mobile hero typography

## Design

On phones, make “Fold the surface.” read like a poster: keep the deliberate `Fold the` / `surface.` break and scale the type with the available width so the wider line nearly fills the existing gutters. Tighten the vertical gaps below the headline and between the intro and install block to make room for the larger type. Prioritize the headline over guaranteeing that the blue demo is visible before the first scroll.

Keep the copy, black type, install command, navigation links, and fold interactions unchanged. Leave the existing tablet and desktop typography and spacing in place. Change only the responsive sizing and spacing of the hero intro in `components/demo-playground.tsx`.

## Verification

Check the settled hero at 320, 375, 390, and 430 CSS pixels. Both headline lines must fit without wrapping, clipped glyphs, or horizontal scrolling. Verify the desktop layout still matches its current appearance, and check that the letter reveal and reduced-motion rendering still work.
