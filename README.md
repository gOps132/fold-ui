# fold-ui

Surface-agnostic 3D hinged folding primitives for React & [shadcn/ui](https://ui.shadcn.com).

## Components

- **`FoldDrawer`** — Toggleable 3D hinged accordion/drawer using `grid-template-rows: 0fr -> 1fr`, `rotateX`, and dynamic crease shading.
- **`ScrollFoldStack` & `ScrollFoldFlap`** — Scroll-linked sequential multi-flap 3D fold with `ResizeObserver` height measurement and optional spacer height reservation.
- **`ViewportUnfold`** — Unfolds smoothly in 3D as an element enters the viewport (ideal for footers and section reveals).

All components are zero-dependency (beyond `cn` from `@/lib/utils`), theme-neutral, and respect `prefers-reduced-motion`.

## Install via shadcn CLI

Once deployed (update the URL to your domain):

```bash
# Install all three primitives
npx shadcn@latest add https://your-domain.com/r/fold-ui.json

# Or install individually
npx shadcn@latest add https://your-domain.com/r/fold-drawer.json
npx shadcn@latest add https://your-domain.com/r/scroll-fold-stack.json
npx shadcn@latest add https://your-domain.com/r/viewport-unfold.json
```

## Development

```bash
pnpm install
pnpm registry:build   # Builds public/r/*.json from registry.json
pnpm dev              # Runs the interactive demo at http://localhost:3000
```
