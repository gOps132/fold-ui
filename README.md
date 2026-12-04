<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
<div align="center">

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]

</div>

<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="https://github.com/gOps132/fold-ui">
    <img src="public/brand/logo.svg" alt="fold-ui logo" width="84" height="84">
  </a>

  <h1 align="center">fold-ui</h1>

  <p align="center">
    <strong>Physical 3D hinged folding primitives for React &amp; shadcn/ui.</strong>
    <br />
    Surface-agnostic, zero-dependency components with real perspective projection, dynamic crease lighting, and full <code>prefers-reduced-motion</code> parity.
    <br />
    <br />
    <a href="#getting-started"><strong>Install via shadcn CLI »</strong></a>
    <br />
    <br />
    <a href="https://fold-ui.cedrake.dev">View Live Showcase</a>
    &middot;
    <a href="https://github.com/gOps132/fold-ui/issues/new?labels=bug">Report Bug</a>
    &middot;
    <a href="https://github.com/gOps132/fold-ui/issues/new?labels=enhancement">Request Feature</a>
  </p>
</div>

<!-- HERO BANNER -->
<p align="center">
  <a href="https://fold-ui.cedrake.dev">
    <img src="public/brand/banner.svg" alt="fold-ui 3D folding primitives banner" width="100%">
  </a>
</p>

<!-- TABLE OF CONTENTS (UNFOLDABLE!) -->
<details open>
  <summary><strong>Table of Contents</strong> <em>(click to fold)</em></summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#the-three-primitives">The Three Primitives</a></li>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation-via-shadcn-cli">Installation via shadcn CLI</a></li>
        <li><a href="#local-development">Local Development</a></li>
      </ul>
    </li>
    <li>
      <a href="#usage">Usage</a>
      <ul>
        <li><a href="#folddrawer">FoldDrawer (Vertical &amp; Horizontal)</a></li>
        <li><a href="#scrollfoldstack">ScrollFoldStack</a></li>
        <li><a href="#viewportunfold">ViewportUnfold</a></li>
      </ul>
    </li>
    <li><a href="#interactive-showcase">Interactive Showcase</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

---

<!-- ABOUT THE PROJECT -->
## About The Project

Most collapse and reveal animations on the web fade opacity or slide elements flatly along 2D axes. **fold-ui** brings physical 3D hinged sheet mechanics directly into your shadcn/ui codebase:

- **Own the source:** Distributed as a static **shadcn registry** (`public/r/*.json`) so components copy straight into `components/ui/` with zero runtime dependencies.
- **Exact 3D geometry:** Uses rigid hinged flaps inside `grid-template-rows` / `grid-template-columns` and perspective-projected heights (`H · cos(θ) · P / (P + H · sin(θ))`) so edges never clip or squish mid-fold.
- **Surface-agnostic:** Styled purely through standard Tailwind/shadcn tokens plus configurable `creaseColor` and `creaseOpacity` — adapts effortlessly across Chalk, Matcha, Carbon, Cyanotype, or your own theme.
- **Accessible by default:** Automatically honors `prefers-reduced-motion` across all three primitives with zero layout jitter.

### The Three Primitives

| Primitive | Motion Axis | What It Does | Registry Endpoint |
| :--- | :--- | :--- | :--- |
| **`FoldDrawer`** | `vertical` (`rotateX`) or `horizontal` (`rotateY`) | Toggleable 3D hinged drawer, nested panel, or accordion bellows pleat with auto-size collapse and dynamic crease shading. | `/r/fold-drawer.json` |
| **`ScrollFoldStack`** | Scroll-linked sequential `rotateX` | Coordinates multiple `<ScrollFoldFlap>` layers (`bottom-up` or `top-down`) with `ResizeObserver` height measurement and zero-jitter sticky spacer sync. | `/r/scroll-fold-stack.json` |
| **`ViewportUnfold`** | Viewport-entry `rotateX(76° → 0°)` | Starts hinged away below the viewport and flattens smoothly as it enters view — ideal for footers, pull-quotes, and editorial reveals. | `/r/viewport-unfold.json` |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Built With

<div align="center">

[![Next.js][Next.js]][Next-url]
[![React][React.js]][React-url]
[![TypeScript][TypeScript]][TypeScript-url]
[![Tailwind CSS][TailwindCSS]][TailwindCSS-url]
[![shadcn/ui][Shadcn]][Shadcn-url]

</div>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- GETTING STARTED -->
## Getting Started

### Prerequisites

Your target project should have [shadcn/ui](https://ui.shadcn.com) initialized (`components.json` and `@/lib/utils` with `cn`).

### Installation via shadcn CLI

Install all three primitives at once, or pick only the ones you need:

```bash
# Install the full fold-ui bundle (FoldDrawer, ScrollFoldStack, ViewportUnfold)
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json

# Or install individual primitives
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/scroll-fold-stack.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/viewport-unfold.json
```

<details>
  <summary><strong>Or install via raw GitHub URL / namespaced registry</strong></summary>

```bash
# Direct from GitHub main
npx shadcn@latest add https://raw.githubusercontent.com/gOps132/fold-ui/main/public/r/fold-ui.json
```

Or add `@fold-ui` to your `components.json`:

```json
{
  "registries": {
    "@fold-ui": "https://fold-ui.cedrake.dev/r/{name}.json"
  }
}
```

Then run:

```bash
npx shadcn@latest add @fold-ui/fold-drawer
```

</details>

### Local Development

```bash
git clone https://github.com/gOps132/fold-ui.git
cd fold-ui
pnpm install
pnpm registry:build   # Compiles registry.json into public/r/*.json
pnpm dev              # Starts the interactive showcase at http://localhost:3000
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- USAGE -->
## Usage

### `FoldDrawer`

Supports both **vertical** (`top` / `bottom` hinge) and **horizontal** (`left` / `right` vertical-crease hinge) folding, and nests cleanly inside itself.

```tsx
import { useState } from "react"
import { FoldDrawer } from "@/components/ui/fold-drawer"

export function TicketPass() {
  const [open, setOpen] = useState(true)

  return (
    <div className="w-full max-w-md">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between border bg-card px-4 py-3 text-sm font-medium"
      >
        <span>PASS #048: Spatial Print Biennale</span>
        <span>{open ? "Fold" : "Unfold"}</span>
      </button>

      <FoldDrawer
        open={open}
        orientation="vertical" // or "horizontal" for vertical-crease pleats
        angle={-86}
        duration={340}
        perspective={1200}
        creaseOpacity={0.28}
        flapClassName="overflow-hidden border-x border-b bg-card"
      >
        <div className="p-4 text-sm">Hinged panel content</div>
      </FoldDrawer>
    </div>
  )
}
```

<details>
  <summary><strong>FoldDrawer Props Reference</strong></summary>

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `open` | `boolean` | — | Controlled open state |
| `defaultOpen` | `boolean` | `false` | Initial state when uncontrolled |
| `orientation` | `"vertical" \| "horizontal"` | `"vertical"` | Collapse axis (`rotateX` vs `rotateY`) |
| `origin` | `"top" \| "bottom" \| "left" \| "right"` | `"top"` / `"left"` | Hinge edge |
| `angle` | `number` | `-86` / `86` | Fold angle in degrees when closed |
| `perspective` | `number` | `1200` | CSS perspective depth in px |
| `duration` | `number` | `340` | Transition duration in ms |
| `creaseOpacity` | `number` | `0.28` | Peak crease shadow opacity (`0`–`1`) |
| `creaseColor` | `string` | `"0 0 0"` | RGB triplet for crease shadow gradient |
| `flapClassName` | `string` | — | Class applied to the rotating 3D flap |

</details>

### `ScrollFoldStack`

Coordinates stacked `<ScrollFoldFlap>` layers to fold sequentially on `window` scroll or inside a custom `scrollContainerRef`.

```tsx
import { ScrollFoldStack, ScrollFoldFlap } from "@/components/ui/scroll-fold-stack"

export function Masthead() {
  return (
    <ScrollFoldStack order="bottom-up" reserveHeight>
      <div className="border-b bg-card px-5 py-3 font-semibold">Pinned Top Bar</div>

      <ScrollFoldFlap scrollRange={90} flapClassName="border-b bg-card">
        <div className="px-5 py-2.5 text-sm">Category Filter Strip (folds second)</div>
      </ScrollFoldFlap>

      <ScrollFoldFlap scrollRange={90} flapClassName="border-b bg-card">
        <div className="px-5 py-3.5 text-sm">Editorial Ribbon (folds first)</div>
      </ScrollFoldFlap>
    </ScrollFoldStack>
  )
}
```

### `ViewportUnfold`

Hinges flat from `76° → 0°` as an element enters the viewport.

```tsx
import { ViewportUnfold } from "@/components/ui/viewport-unfold"

export function ColophonFooter() {
  return (
    <ViewportUnfold angle={76} perspective={1400} creaseOpacity={0.32} sheetClassName="border-t bg-card p-12">
      <footer>Unfolds cleanly like a turned page.</footer>
    </ViewportUnfold>
  )
}
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- INTERACTIVE SHOWCASE -->
## Interactive Showcase

The demo app doubles as a live physical folding specimen:

- **Living `ScrollFoldStack` Masthead:** Scroll the page itself to watch the header hinge away in 3D.
- **Draggable 3D Hero Sheet:** Grab and drag upward (or flick) with pointer capture, boundary damping, and a live side-elevation hinge schematic across 4 material worlds (**Chalk**, **Matcha**, **Carbon**, **Cyanotype**).
- **Spatial Print Biennale Pass (`FoldDrawer`):** Nested barcode drawer + collapsible live Physics Lab (`Angle`, `Duration`, `Depth`, `Crease`, `Top / Bottom` hinge).
- **Cascading Pocket Map:** 4 chained `FoldDrawer` panels with configurable stagger timing (`70ms` / `115ms` / `180ms`).
- **Playable MIDI Accordion Instrument:** 25-key chromatic keyboard (`C4`–`C6`), 24-button Stradella bass matrix, and **10 horizontal `FoldDrawer` bellows pleats** with Web Audio reed synthesis, 5 built-in songs (including *Vivaldi: Concerto for 4 Violins RV 580* transposed to Am, *Korobeiniki*, *Tarantella Napoletana*, *Bella Ciao*, and *Valse de Montmartre*), `.mid` file upload parser, and Web MIDI hardware input.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- ROADMAP -->
## Roadmap

- [x] `FoldDrawer` with vertical & horizontal (`rotateX` / `rotateY`) folding and nested support
- [x] `ScrollFoldStack` & `ScrollFoldFlap` with `ResizeObserver` and zero-jitter `reserveHeight`
- [x] `ViewportUnfold` for window and nested scroll containers
- [x] Static shadcn registry build pipeline (`public/r/*.json`)
- [x] Full interactive showcase with MIDI Accordion & Cascading Map
- [ ] Submit `@fold-ui` to the official shadcn Registry Directory
- [ ] Add `FoldCard` (book-cover / gatefold card primitive)
- [x] Publish live demo with custom domain (`fold-ui.cedrake.dev`)

See the [open issues](https://github.com/gOps132/fold-ui/issues) for a full list of proposed features and known issues.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- CONTRIBUTING -->
## Contributing

Contributions are what make the open source community an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFold`)
3. Run `pnpm registry:build && pnpm build` to verify registry JSON & TypeScript
4. Commit your Changes (`git commit -m 'feat: add AmazingFold'`)
5. Push to the Branch (`git push origin feature/AmazingFold`)
6. Open a Pull Request

### Top Contributors

<a href="https://github.com/gOps132/fold-ui/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=gOps132/fold-ui" alt="fold-ui contributors" />
</a>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- LICENSE -->
## License

Distributed under the MIT License. See `LICENSE` for more information.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- CONTACT -->
## Contact

Project Link: [https://github.com/gOps132/fold-ui](https://github.com/gOps132/fold-ui)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- ACKNOWLEDGMENTS -->
## Acknowledgments

- [shadcn/ui](https://ui.shadcn.com) — Registry architecture and CLI
- [Best-README-Template](https://github.com/gOps132/ReadMeTemplate) — README structure
- [Img Shields](https://shields.io) — Project badges
- [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) & [Azeret Mono](https://fonts.google.com/specimen/Azeret+Mono) — Showcase typography

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[contributors-shield]: https://img.shields.io/github/contributors/gOps132/fold-ui.svg?style=for-the-badge&color=1D4ED8
[contributors-url]: https://github.com/gOps132/fold-ui/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/gOps132/fold-ui.svg?style=for-the-badge&color=1D4ED8
[forks-url]: https://github.com/gOps132/fold-ui/network/members
[stars-shield]: https://img.shields.io/github/stars/gOps132/fold-ui.svg?style=for-the-badge&color=1D4ED8
[stars-url]: https://github.com/gOps132/fold-ui/stargazers
[issues-shield]: https://img.shields.io/github/issues/gOps132/fold-ui.svg?style=for-the-badge&color=1D4ED8
[issues-url]: https://github.com/gOps132/fold-ui/issues
[license-shield]: https://img.shields.io/github/license/gOps132/fold-ui.svg?style=for-the-badge&color=0F172A
[license-url]: https://github.com/gOps132/fold-ui/blob/main/LICENSE
[Next.js]: https://img.shields.io/badge/Next.js_16-0F172A?style=for-the-badge&logo=nextdotjs&logoColor=white
[Next-url]: https://nextjs.org/
[React.js]: https://img.shields.io/badge/React_19-0F172A?style=for-the-badge&logo=react&logoColor=61DAFB
[React-url]: https://react.dev/
[TypeScript]: https://img.shields.io/badge/TypeScript-1D4ED8?style=for-the-badge&logo=typescript&logoColor=white
[TypeScript-url]: https://www.typescriptlang.org/
[TailwindCSS]: https://img.shields.io/badge/Tailwind_CSS_v4-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8
[TailwindCSS-url]: https://tailwindcss.com/
[Shadcn]: https://img.shields.io/badge/shadcn%2Fui-0F172A?style=for-the-badge&logo=shadcnui&logoColor=white
[Shadcn-url]: https://ui.shadcn.com/
