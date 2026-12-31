<div align="center">

<img src="public/brand/banner.png" alt="A light blue pleated sheet of paper with the word fold folded across it in crimson and white strips" width="100%">

<h1>fold-ui</h1>

<p>
  fold-ui is a set of React components that behave like two-sided paper, and an engine that folds text and SVG from one uncut sheet. Surfaces unfold into view, turn over to show their other side, or pleat shut.
</p>

<p>
  <a href="https://github.com/gOps132/fold-ui/graphs/contributors"><img src="https://img.shields.io/github/contributors/gOps132/fold-ui?style=for-the-badge" alt="Contributors"></a>
  <a href="https://github.com/gOps132/fold-ui/network/members"><img src="https://img.shields.io/github/forks/gOps132/fold-ui?style=for-the-badge" alt="Forks"></a>
  <a href="https://github.com/gOps132/fold-ui/stargazers"><img src="https://img.shields.io/github/stars/gOps132/fold-ui?style=for-the-badge" alt="Stars"></a>
  <a href="https://github.com/gOps132/fold-ui/issues"><img src="https://img.shields.io/github/issues/gOps132/fold-ui?style=for-the-badge" alt="Open issues"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/gOps132/fold-ui?style=for-the-badge" alt="MIT license"></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/shadcn%2Fui-000000?style=for-the-badge&logo=shadcnui&logoColor=white" alt="shadcn/ui">
</p>

<p>
  <a href="https://fold-ui.cedrake.dev">Site</a> ·
  <a href="https://fold-ui.cedrake.dev/playground">Playground</a> ·
  <a href="docs/components.md">Docs</a>
</p>

</div>

## Install

In a React 19 and Tailwind project set up with [shadcn/ui](https://ui.shadcn.com), add the whole library:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json
```

Or add one component at a time:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
```

The shadcn CLI copies the source into your project, so it is yours to read and edit. Each item installs only the styles and packages it needs.

## Use

A button that opens a folding drawer:

```tsx
"use client";

import { useState } from "react";
import { FoldButton } from "@/components/ui/fold-button";
import { FoldDrawer } from "@/components/ui/fold-drawer";

export function SampleNotice() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <FoldButton aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Hide details" : "Show details"}
      </FoldButton>
      <FoldDrawer open={open} flapClassName="bg-[var(--fold-surface)] p-4">
        <p>The flap turns about its crease and the page makes room for it.</p>
      </FoldDrawer>
    </div>
  );
}
```

![A drawer half open, its paper still pleated](docs/assets/component-fold.jpg)

## What is in it

- **[Components](docs/components.md)**: buttons, forms, overlays, navigation, chat and scroll folds as real HTML that stays selectable and keyboard friendly. They follow your shadcn theme, light and dark, and cross-fade instead of folding when reduced motion is on.
- **[Origami](docs/origami-svg.md)**: text, emoji and SVG folded on a canvas from one sheet of paper, as a single shape or a sequence that changes as you scroll or drag.
- **[Origami SDK](docs/origami-sdk.md)**: the same engine as a function or a `<fold-origami>` element, without React.
- **[Saved folds](docs/origami-sdk.md#saved-folds)**: work out the fold of a fixed drawing or word at build time, then play it without the solver.
- **[Playground](docs/components.md#playground)**: arrange and tune folded pieces on one canvas, then copy the React code or JSON, or save a picture or video.

![The playground canvas with a folded word, a star and a letter](docs/assets/playground-canvas.jpg)

## Develop

```bash
pnpm install
pnpm dev             # http://localhost:3000
pnpm test
pnpm registry:build  # after changing registry/ or registry.json
pnpm e2e             # browser checks against a server on port 3100
```

Coding agents can start from [llms.txt](https://fold-ui.cedrake.dev/llms.txt). [Issues](https://github.com/gOps132/fold-ui/issues) and pull requests are welcome. Before opening one, run the tests and check visual changes against the [design principles](docs/design/PRINCIPLES.md).

## Credits and license

Strip-folded letters are ported from Erik Demaine's [font-strip](https://github.com/edemaine/font-strip) (MIT). All other sources are listed in [credits](docs/credits.md) and [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

[MIT license](LICENSE).
