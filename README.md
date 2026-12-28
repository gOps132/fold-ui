<a id="readme-top"></a>

<div align="center">
  <img src="public/brand/logo.svg" alt="fold-ui" width="56" height="56">
  <br>
  <br>
  <a href="https://fold-ui.cedrake.dev">
    <img src="public/brand/banner.png" alt="Components for React and shadcn/ui that FOLD, the last word folded from a single strip of paper" width="100%">
  </a>
  <p>
    Folding interface components for React and shadcn/ui, plus a paper-folding origami engine for text, SVGs, and emoji.
  </p>
  <p>
    <a href="https://fold-ui.cedrake.dev">Live site</a>
    &middot;
    <a href="https://fold-ui.cedrake.dev/playground">Playground</a>
    &middot;
    <a href="docs/fold-foundation.md#each-component">Component docs</a>
    &middot;
    <a href="docs/origami-sdk.md">SDK docs</a>
    &middot;
    <a href="https://github.com/gOps132/fold-ui/issues">Issues</a>
  </p>
</div>

<details>
  <summary>Table of Contents</summary>
  <ol>
    <li><a href="#installation">Installation</a></li>
    <li><a href="#components">Components</a></li>
    <li><a href="#origami">Origami</a></li>
    <li><a href="#playground">Playground</a></li>
    <li><a href="#theming-reduced-motion-and-accessibility">Theming, reduced motion and accessibility</a></li>
    <li><a href="#for-agents">For agents</a></li>
    <li><a href="#develop">Develop</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#sources-and-credits">Sources and credits</a></li>
    <li><a href="#license">License</a></li>
  </ol>
</details>

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="https://fold-ui.cedrake.dev/#components">
        <img src="docs/assets/home-components.jpg" alt="fold-ui component showcase showing the grouped component list, a FoldButton peeling back its corner on paper, and its shadcn install command" width="100%">
      </a>
      <br>
      <sub>Component showcase on <a href="https://fold-ui.cedrake.dev/#components">fold-ui.cedrake.dev</a></sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="https://fold-ui.cedrake.dev/playground">
        <img src="docs/assets/playground-canvas.jpg" alt="fold-ui Canvas playground showing folded paper pieces on a zoomable sheet and the settings panel" width="100%">
      </a>
      <br>
      <sub>Canvas in the <a href="https://fold-ui.cedrake.dev/playground">Playground</a></sub>
    </td>
  </tr>
</table>

## Installation

### Requirements

- A React 19 and Tailwind CSS project initialized with [shadcn/ui](https://ui.shadcn.com) (`components.json`).
- The registry installs runtime packages where an item needs them: `react-dom` and `lucide-react` for some Foundation components, `clipper2-ts` and `earcut` for origami items.
- Automated browser tests run against Chromium (Playwright) using standard CSS 3D transforms and Canvas 2D.

### Install everything

Installs all 70 Fold components, the drawer, both scroll folds, the origami engine, and the SDK:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json
```

### Install one component

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
```

### Use the `@fold-ui` namespace

Add the registry to `components.json`:

```json
{
  "registries": {
    "@fold-ui": "https://fold-ui.cedrake.dev/r/{name}.json"
  }
}
```

Then install items by name:

```bash
npx shadcn@latest add @fold-ui/fold-button
```

### Use the Origami SDK without React

Install the standalone canvas engine and `<fold-origami>` custom element:

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-sdk.json
```

See [docs/origami-sdk.md](docs/origami-sdk.md) for `createOrigami`, `<fold-origami>`, scroll binding, and CSS custom properties.

### First usage

```tsx
"use client";

import { useState } from "react";
import { FoldButton } from "@/components/ui/fold-button";
import { FoldDrawer } from "@/components/ui/fold-drawer";

export function SampleNotice() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <FoldButton
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Hide details" : "Show details"}
      </FoldButton>
      <FoldDrawer open={open} flapClassName="bg-[var(--fold-surface)] p-4">
        <p>The flap turns in 3D about its crease while layout height tracks the edge.</p>
      </FoldDrawer>
    </div>
  );
}
```

## Components

Every item in [`registry.json`](registry.json) is copied directly into your project by the shadcn CLI. Plain components use pure CSS 3D transforms and never pull in the origami canvas solver.

### Bundles and primitives

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-ui` | Full bundle: every UI component, scroll fold, origami component, and the SDK. | [Docs](docs/fold-foundation.md#1-architecture-and-source-layout) |
| `fold-foundation` | Plain CSS 3D bundle: primitives plus all 70 plain components, zero origami solver files. | [Docs](docs/fold-foundation.md#1-architecture-and-source-layout) |
| `fold-primitives` | Core building blocks (`Sheet`, `Crease`, `Face`, `useFoldMotion`) and portable CSS tokens. | [Docs](docs/fold-foundation.md#2-the-primitives) |
| `origami-sdk` | Framework-free `createOrigami` API and `<fold-origami>` custom element. | [Docs](docs/origami-sdk.md) |
| `wada-palettes` | Optional Sanzo Wada colour palettes: typed data, attribution, and opt-in light and dark `--fold-*` CSS variables. | [Docs](docs/wada-palettes.md) |

### Actions

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-button` | Cut-paper button whose corner peels back on hover and focus to show the reverse face. | [Docs](docs/fold-foundation.md#button-fold-button) |
| `fold-menu` | Hinged paper action menu with keyboard navigation, outside-click dismissal, and overlay stacking. | [Docs](docs/fold-foundation.md#menu-fold-menu) |
| `fold-tooltip` | Short label that unfolds above or below its control on hover and focus. | [Docs](docs/fold-foundation.md#tooltip-fold-tooltip) |
| `fold-button-group` | A static paper container that joins related buttons, labels, and inputs along shared 1 px crease seams. | [Docs](docs/fold-foundation.md#button-group-fold-button-group) |
| `fold-toggle` | A two-state paper toggle button that flips its two-sided sheet on an interruptible spring. | [Docs](docs/fold-foundation.md#toggle-fold-toggle) |
| `fold-toggle-group` | A ruled strip of two-state paper tiles that turn over onto their ink face when pressed. | [Docs](docs/fold-foundation.md#toggle-group-fold-toggle-group) |
| `fold-context-menu` | A right-click and Shift+F10 context menu that unfolds as cascading paper leaves, with checkboxes, radio groups, and submenus. | [Docs](docs/fold-foundation.md#context-menu-fold-context-menu) |
| `fold-menubar` | Horizontal application menubar whose menus unfold beneath each trigger as cascading paper leaves. | [Docs](docs/fold-foundation.md#menubar-fold-menubar) |
| `fold-navigation-menu` | Horizontal site navigation bar whose content panels unfold as a two-sided hinged paper sheet. | [Docs](docs/fold-foundation.md#navigation-menu-fold-navigation-menu) |
| `fold-command` | Searchable command menu with a two-leaf unfolding modal palette. | [Docs](docs/fold-foundation.md#command-fold-command) |
| `fold-breadcrumb` | Paper trail showing the current path, with an optional ellipsis button that unfolds collapsed ancestors as cascading paper leaves. | [Docs](docs/fold-foundation.md#breadcrumb-fold-breadcrumb) |
| `fold-pagination` | Ruled page navigation tiles whose active page turns onto its ink face. | [Docs](docs/fold-foundation.md#pagination-fold-pagination) |

### Forms

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-field` | Form field wrapper whose validation error unfolds as a slip beneath the input seam. | [Docs](docs/fold-foundation.md#field-fold-field) |
| `fold-select` | Listbox whose chosen row stays on the button while the remaining options hinge away. | [Docs](docs/fold-foundation.md#select-fold-select) |
| `fold-checkbox` | Native checkbox whose four paper corners fold inward to mark selection. | [Docs](docs/fold-foundation.md#checkbox-fold-checkbox) |
| `fold-switch` | Native switch rendered as a single two-sided paper flap that turns over. | [Docs](docs/fold-foundation.md#switch-fold-switch) |
| `fold-number` | Number input with step controls where the new value folds down over the old one. | [Docs](docs/fold-foundation.md#number-fold-number) |
| `fold-calendar` | Date grid where moving between months lifts and folds the page over. | [Docs](docs/fold-foundation.md#calendar-fold-calendar) |
| `fold-form` | A native form that composes FoldField, validates fields on submit, unfolds red paper error slips beneath invalid controls, and focuses the first invalid input. | [Docs](docs/fold-foundation.md#form-fold-form) |
| `fold-label` | A static paper label for form controls with square alignment and an optional required mark. | [Docs](docs/fold-foundation.md#label-fold-label) |
| `fold-input` | A plain paper text input without a label wrapper, with square corners and a 44 px minimum height. | [Docs](docs/fold-foundation.md#input-fold-input) |
| `fold-input-group` | A square paper strip joining an input or textarea with prefix, suffix, header, footer, or inline action addons. | [Docs](docs/fold-foundation.md#input-group-fold-input-group) |
| `fold-input-otp` | One-time code slots backed by one native input, where each digit folds its square paper tile over on an interruptible spring. | [Docs](docs/fold-foundation.md#input-otp-fold-input-otp) |
| `fold-textarea` | Multi-line text field with a turning focus corner tab and a hinged error slip. | [Docs](docs/fold-foundation.md#textarea-fold-textarea) |
| `fold-native-select` | A real HTML select element styled as a square paper strip with a creased chevron seam. | [Docs](docs/fold-foundation.md#native-select-fold-native-select) |
| `fold-combobox` | Searchable autocomplete combobox whose option list unfolds leaf by leaf. | [Docs](docs/fold-foundation.md#combobox-fold-combobox) |
| `fold-radio-group` | Native radio inputs whose square paper mark turns over along a crease when selected. | [Docs](docs/fold-foundation.md#radio-group-fold-radio-group) |
| `fold-slider` | Single or dual-thumb range control with a hinged paper value tab above each thumb. | [Docs](docs/fold-foundation.md#slider-fold-slider) |
| `fold-date-picker` | Date field that unfolds a calendar inside a hinged popover. | [Docs](docs/fold-foundation.md#date-picker-fold-date-picker) |

### Surfaces and layout

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-card` | Reversible two-sided card with 1:1 pointer drag, keyboard flip button, and `inert` handoff. | [Docs](docs/fold-foundation.md#card-fold-card) |
| `fold-dialog` | Portaled letter-folio modal dialog with scroll lock, LIFO Escape stacking, and focus trap. | [Docs](docs/fold-foundation.md#dialog-fold-dialog) |
| `fold-drawer` | Disclosure that hinges open from one edge while surrounding layout tracks the edge. | [Docs](docs/fold-foundation.md#drawer-fold-drawer) |
| `fold-toast` | Polite live-region slip that folds in with an undo flap and hover-pausing countdown. | [Docs](docs/fold-foundation.md#toast-fold-toast) |
| `fold-tabs` | Paper index tabs with roving keyboard navigation and optional turning panel leaf. | [Docs](docs/fold-foundation.md#tabs-fold-tabs) |
| `fold-accordion` | Pleated disclosure stack with `ResizeObserver` height tracking and controlled or uncontrolled state. | [Docs](docs/fold-foundation.md#accordion-fold-accordion) |
| `fold-progress` | Progress bar built from pleated segments that flatten as progress increases. | [Docs](docs/fold-foundation.md#progress-fold-progress) |
| `fold-nav` | Masthead navigation bar with a hinged desktop index drawer and mobile menu flap. | [Docs](docs/fold-foundation.md#nav-fold-nav) |
| `fold-section` | Scroll-driven section arrival that settles from an entry tilt to flat `0 deg`. | [Docs](docs/fold-foundation.md#section-fold-section) |
| `fold-alert-dialog` | Two-leaf confirmation dialog that unfolds from a folded notice. | [Docs](docs/fold-foundation.md#alert-dialog-fold-alert-dialog) |
| `fold-sheet` | Modal side panel hinged to any viewport edge as a two-sided paper leaf. | [Docs](docs/fold-foundation.md#sheet-fold-sheet) |
| `fold-sidebar` | Collapsible workspace rail that folds along a single vertical crease on desktop and opens as a hinged sheet on mobile. | [Docs](docs/fold-foundation.md#sidebar-fold-sidebar) |
| `fold-popover` | A floating paper sheet that hinges open from its trigger and clamps inside the viewport. | [Docs](docs/fold-foundation.md#popover-fold-popover) |
| `fold-hover-card` | A rich preview card that hinges open from its trigger edge on hover, focus, or tap. | [Docs](docs/fold-foundation.md#hover-card-fold-hover-card) |
| `fold-alert` | A flat paper notice with a thick left rule, title, description and optional action. | [Docs](docs/fold-foundation.md#alert-fold-alert) |
| `fold-sonner` | Stack of paper notification slips driven by an imperative toast() call, built on FoldToast with hinged action flaps and countdown ticks. | [Docs](docs/fold-foundation.md#sonner-fold-sonner) |

### Content

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-collapsible` | Expandable disclosure panel that hinges open along a single paper crease using layout-coupled 3D foreshortening. | [Docs](docs/fold-foundation.md#collapsible-fold-collapsible) |
| `fold-carousel` | Slide viewer whose pages fold over like a half-turned book leaf. | [Docs](docs/fold-foundation.md#carousel-fold-carousel) |
| `fold-table` | Ruled paper ledger table with semantic parts, RTL-safe alignment, and responsive horizontal scroll. | [Docs](docs/fold-foundation.md#table-fold-table) |
| `fold-data-table` | Paper ledger data table on TanStack Table with sorting, a text filter, row selection, column visibility and pagination. | [Docs](docs/fold-foundation.md#data-table-fold-data-table) |
| `fold-typography` | Static paper type: headings, paragraph, lead, large, small, muted, blockquote, list and inline code. | [Docs](docs/fold-foundation.md#typography-fold-typography) |
| `fold-chart` | Folded-paper bar and faceted SVG line chart with baseline hinge folding, keyboard navigation, and a real data table for screen readers. | [Docs](docs/fold-foundation.md#chart-fold-chart) |
| `fold-code-block` | Cut-paper code sheet with header, line numbers, diff lines, horizontal scrolling, and a two-sided turning copy slip. | [Docs](docs/fold-foundation.md#code-block-fold-code-block) |
| `fold-skeleton` | Still creased paper placeholder sheet that unfolds once into real content without looping. | [Docs](docs/fold-foundation.md#skeleton-fold-skeleton) |
| `fold-spinner` | Non-looping four-flap paper indicator that advances folds only on real progress or status changes. | [Docs](docs/fold-foundation.md#spinner-fold-spinner) |
| `fold-avatar` | Square cut-paper portrait with image loading state, turned-back fallback stock, corner badge, and overlapping group stack. | [Docs](docs/fold-foundation.md#avatar-fold-avatar) |
| `fold-badge` | Cut-paper status tag with six variants, asChild support, and a turning corner dog-ear on interactive badges. | [Docs](docs/fold-foundation.md#badge-fold-badge) |
| `fold-kbd` | Pressed cut-paper keyboard shortcut keycaps using semantic kbd elements and zero-blur base edges. | [Docs](docs/fold-foundation.md#kbd-fold-kbd) |
| `fold-item` | A static square paper list slip with media, content, title, description, actions, header, footer, and crease separator parts. | [Docs](docs/fold-foundation.md#item-fold-item) |
| `fold-empty` | Blank cut-paper empty state sheet with dashed crease border, static turned corner, media slot, header, and actions. | [Docs](docs/fold-foundation.md#empty-fold-empty) |
| `fold-marker` | Inline transcript marker, bordered status slip, or ruled paper separator with icon and content slots. | [Docs](docs/fold-foundation.md#marker-fold-marker) |
| `fold-separator` | Static paper crease line dividing content horizontally or vertically. | [Docs](docs/fold-foundation.md#separator-fold-separator) |
| `fold-aspect-ratio` | Cut-paper frame that holds media or artwork at a fixed width-to-height ratio. | [Docs](docs/fold-foundation.md#aspect-ratio-fold-aspect-ratio) |
| `fold-scroll-area` | Scrollable paper viewport with custom crease scrollbars and folded edge lips. | [Docs](docs/fold-foundation.md#scroll-area-fold-scroll-area) |
| `fold-resizable` | Split panels separated by a draggable paper crease with a folding seam tab. | [Docs](docs/fold-foundation.md#resizable-fold-resizable) |
| `fold-direction` | Sets left-to-right or right-to-left reading order for a subtree via HTML dir and React context. | [Docs](docs/fold-foundation.md#direction-fold-direction) |

### Chat

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-attachment` | File and image attachments on cut paper with a hinged error slip and folded upload progress. | [Docs](docs/fold-foundation.md#attachment-fold-attachment) |
| `fold-bubble` | Framed cut-paper conversational surface with variants, reactions, and grouped alignment. | [Docs](docs/fold-foundation.md#bubble-fold-bubble) |
| `fold-message` | Conversation turn row with square avatar stamp, header, content, footer, and action toolbar. | [Docs](docs/fold-foundation.md#message-fold-message) |
| `fold-message-scroller` | Chat scroll container that pins to streaming messages, pauses when scrolled up, and unfolds a jump-to-latest slip. | [Docs](docs/fold-foundation.md#message-scroller-fold-message-scroller) |
| `fold-questionnaire` | Multi-step paper questionnaire with half-page fold transitions, hinged error slips, keyboard shortcuts, and native form submission. | [Docs](docs/fold-foundation.md#questionnaire-fold-questionnaire) |
| `fold-trace` | Sequential execution log along a vertical paper crease with hinged collapsible steps. | [Docs](docs/fold-foundation.md#trace-fold-trace) |

### Scroll folds

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `scroll-fold-stack` | Sticky header flaps (`ScrollFoldStack`, `ScrollFoldFlap`) that fold flat 1:1 as the page scrolls. | [Docs](docs/fold-foundation.md#scroll-fold-stack-scroll-fold-stack) |
| `viewport-unfold` | Hinged sheet that unfolds flat as it scrolls into view and folds again as it leaves. | [Docs](docs/fold-foundation.md#viewport-unfold-viewport-unfold) |

### Origami

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `origami-text` | Canvas text folded from two-sided paper strips with drag, flick, and spring physics. | [Docs](docs/fold-foundation.md#text-origami-text) |
| `origami-figure` | Uncut-sheet canvas figure wired to `<Sheet>` colours, scroll progress, and SVG fallback. | [Docs](docs/fold-foundation.md#figure-origami-figure) |
| `origami-svg` | Folds any SVG out of a standard sheet (`square`, `strip`, or `diamond`) with `fold` and `cut` modes. | [Docs](docs/origami-svg.md) |
| `origami-chain` | Morphs one sheet through an ordered sequence of letters, SVGs, and standard shapes. | [Docs](docs/origami-svg.md#chains-a--b--c--d--e) |

## Origami

The origami engine folds two-sided paper on a 2D canvas using 3D crease rotations, angle shading, and spring physics.

- **Text**: Latin letters and digits fold from single paper strips, or in any font on the page. `<OrigamiText text="Hello" />`
- **SVG**: paths, basic shapes, transforms, `<use>`, `<style>` rules and strokes; unsupported features are listed in `report.warnings`. `<OrigamiSvg svg={markup} label="Folded mark" />`
- **Emoji**: an emoji folds from its outline and keeps its colours. `textTarget("🦊")`
- **Sequences**: one sheet steps through several targets over progress `0..n-1`. `<OrigamiChain targets={[textTarget("A"), textTarget("B")]} label="A to B" />`
- **Uncut or cut paper**: `"fold"` (default) keeps all of the sheet by tucking spare paper behind; `"cut"` may cut along edges. `<OrigamiSvg svg={markup} label="Folded mark" morphMode="cut" />`
- **Table surface**: the paper never passes through a flat table and casts a shadow on it. `<OrigamiSvg svg={markup} label="Folded mark" surface="table" />`

`textTarget` comes from `@/lib/fold-ui/origami/morph`.

Full options, camera orbiting (`view`, `orbit`), step styling, SVG limits, and `checkOrigami` diagnostics are documented in [docs/origami-svg.md](docs/origami-svg.md) and [docs/origami-sdk.md](docs/origami-sdk.md).

## Playground

The live [Playground](https://fold-ui.cedrake.dev/playground) is one pan-and-zoom paper canvas (`/playground`):

- Place text, SVG shapes, and sequences on the sheet, move or resize pieces directly, and scrub or play any piece.
- Tune any selected piece (presets, font family, uncut or cut paper, paper and light settings, camera angle and drag-to-orbit, styled steps, and how it starts: press, load, or scroll), switch colour palettes on the canvas settings panel, save a PNG or video, and export one piece or the whole scene with **Copy React** or **Copy JSON**.

## Theming, reduced motion and accessibility

- **Portable CSS tokens**: installing a Fold Foundation component writes `--fold-*` custom properties (`--fold-face`, `--fold-back`, `--fold-crease`, `--fold-surface`, `--fold-ink`, `--fold-accent`, `--fold-grain`, `--fold-speed`) that fall back to standard shadcn tokens and dark mode. See [Theming and Portable CSS Variables](docs/fold-foundation.md#4-theming-and-portable-css-variables).
- **Sanzo Wada palettes**: install the optional [`wada-palettes`](docs/wada-palettes.md) item to opt in to any of the seven Sanzo Wada palettes used on the site (light and dark). See [docs/wada-palettes.md](docs/wada-palettes.md).
- **Site palettes**: the front page uses cool washi, sumi ink, red, and pale blue; the playground switches between combinations from Sanzo Wada's *A Dictionary of Color Combinations*. See [docs/design/PRINCIPLES.md](docs/design/PRINCIPLES.md).
- **Reduced motion**: with `prefers-reduced-motion: reduce`, 3D folds turn into a 180 ms cross-fade with zero 3D rotation.
- **Accessibility**: closed hinges and turned-away faces set `inert` and `aria-hidden="true"`, overlays share a LIFO Escape stack and restore focus on close, and settled surfaces clear `transform` and `will-change` so text remains sharp and selectable. See [Real HTML, Accessibility, and Lifecycle Guarantees](docs/fold-foundation.md#5-real-html-accessibility-and-lifecycle-guarantees).

## For agents

- Agent guide for all components and the Origami SDK: [https://fold-ui.cedrake.dev/llms.txt](https://fold-ui.cedrake.dev/llms.txt)
- JSON Schema for validating origami option objects: [https://fold-ui.cedrake.dev/origami.schema.json](https://fold-ui.cedrake.dev/origami.schema.json)

## Develop

```bash
pnpm install
pnpm dev             # run the site at http://localhost:3000
pnpm test            # run unit tests
pnpm registry:build  # build public/r/*.json from registry.json
pnpm e2e             # run browser checks against BASE_URL (default http://localhost:3100)
```

## Contributing

Issues and pull requests are welcome at [github.com/gOps132/fold-ui](https://github.com/gOps132/fold-ui/issues). Before opening a PR, run `pnpm test`, run `pnpm registry:build` if you touched `registry/` or `registry.json`, and check your changes against [docs/design/PRINCIPLES.md](docs/design/PRINCIPLES.md).

## Sources and credits

- **Strip-folding letters**: Latin letter and digit encodings and strip-folding logic are ported from Erik Demaine's [`font-strip`](https://github.com/edemaine/font-strip) ([strip-folding font](https://erikdemaine.org/fonts/strip/), MIT). See [`THIRD_PARTY_NOTICES`](THIRD_PARTY_NOTICES).
- **Colour combinations**: site palettes are built from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (Seigensha), using Matt DesLauriers' [`dictionary-of-colour-combinations`](https://github.com/mattdesl/dictionary-of-colour-combinations) (MIT) and Dain M. Blodorn Kim's [`sanzo-wada`](https://github.com/dblodorn/sanzo-wada) transcription. See [`THIRD_PARTY_NOTICES`](THIRD_PARTY_NOTICES).
- **Polygon geometry**: [`clipper2-ts`](https://github.com/countertype/clipper2-ts) (BSL-1.0) for polygon clipping, boolean operations, and offsetting; [`earcut`](https://github.com/mapbox/earcut) (ISC) for polygon triangulation.
- **Registry and icons**: registry schema and CLI from [shadcn/ui](https://ui.shadcn.com); site and demo icons from [Lucide](https://lucide.dev) (`lucide-react`, ISC).
- **Typefaces**: [Shippori Mincho](https://fonts.google.com/specimen/Shippori+Mincho), [Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New), and [M PLUS 1 Code](https://fonts.google.com/specimen/M+PLUS+1+Code).
- **Folding and interaction references**: Erik D. Demaine and Joseph O'Rourke, [*Geometric Folding Algorithms*](https://gfalop.org/) (2007); Apple, [*Designing Fluid Interfaces*](https://developer.apple.com/videos/play/wwdc2018/803/) (WWDC 2018); and [Shift Nudge](https://shiftnudge.com).

## License

MIT.

<p align="right">(<a href="#readme-top">back to top</a>)</p>
