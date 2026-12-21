# Product

## Register

brand

## Users

React and shadcn/ui developers deciding whether to install a folding UI kit. They are at a desk in daylight with a few libraries open in tabs (Vaul, Sonner and the like). They read the code before they trust a demo, and they leave as soon as a page wastes their time.

## Product Purpose

fold-ui is a shadcn registry of folding components (FoldDrawer, ScrollFoldStack, ViewportUnfold) and an origami engine that folds any text or SVG from paper strips. The landing page has to show that the kit is paid-quality and get the visitor to copy the install command.

## Brand Personality

Precise, tactile, plain-spoken. It should feel like handling good paper: calm, exact, a little playful in the hand. The copy says what a thing does, then shows it.

## Anti-references

- Glassmorphism, backdrop blur, glow and gradients.
- SaaS hero-metric templates and identical icon-card grids.
- Monospace "telemetry" labels and uppercase eyebrow text used as decoration.
- Buzzword copy ("seamless", "powerful", "next-level").
- Theme switchers that restyle the layout. The switch only picks which Wada combination the blocks and folds are printed in; the ground, the layout and the type stay put.
- Rounded corners, soft drop shadows and decorative texture that moves.

## Design Principles

1. The demo is the pitch. Every component is shown working before it is described, and the site is built from them: the colour list and the menu are FoldDrawers, and each section lays itself down with ViewportUnfold.
2. Every claim comes with code you can run.
3. One signature moment: the hero fold. Everything else stays quiet so it can be heard.
4. Motion follows the hand. Drags track 1:1, springs start from the live value, and anything moving can be grabbed again.
5. Paper, not glass. Depth comes from layered sheets and crease shading on opaque, square-cut surfaces.

The full baseline (material, the partitioned-sheet composition from the cover of Wada's dictionary, ma, kanso, shibui, fukinsei, seijaku, the Wada combinations with their contrast checks, motion and review rules) is in [docs/design/PRINCIPLES.md](docs/design/PRINCIPLES.md).

## Accessibility & Inclusion

WCAG 2.2 AA, checked with axe. Every drag has a keyboard or button equivalent. With `prefers-reduced-motion`, motion becomes short cross-fades, read through one `useReducedMotion` hook. Every palette has a light and a dark ground (`color-scheme`, `prefers-color-scheme`), both held to AA. `prefers-contrast: more` gets darker text and firmer borders. Targets are at least 24 px, and 44 px on touch.
