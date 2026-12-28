# Fold Foundation: Installable Folding Primitives and Components

*Every component running on the [front page](https://fold-ui.cedrake.dev/) · Registry source in `registry/fold-ui/`*

Most web component libraries treat the interface as nested boxes that appear, slide, or fade. Fold Foundation starts from a different physical contract: **content lives on two-sided sheets of paper connected by creases**. Surfaces unfold into view, turn over to expose their reverse side, or pleat shut while conserving physical length.

Plain building blocks and all seventy-two components use pure CSS 3D transforms and **never import the origami solver or canvas engine**. Only `origami-figure` depends on `origami-sdk`.

---

## 1. Architecture and Source Layout

| Layer | Source path | Registry item | Depends on origami solver? |
| :--- | :--- | :--- | :--- |
| Shared spring, drag, scroll & scroll-lock driver | `registry/fold-ui/lib/fold-ui/fold-motion.ts` | `fold-primitives` | No (uses only self-contained `origami/scroll.ts`) |
| Portable paper tokens & `@layer components` CSS | `registry/fold-ui/lib/fold-ui/fold-foundation.css` | Single CSS source; `scripts/registry-css.mjs` writes only each item's used tokens, rules, media queries and keyframes into `registry.json` | No |
| Core building blocks (`Sheet`, `Crease`, `Face`) | `registry/fold-ui/lib/fold-ui/fold-primitives.tsx` | `fold-primitives` | No |
| Seventy-two plain components (one file per component) | `registry/fold-ui/fold-*/fold-*.tsx` | `fold-button`, `fold-nav`, `fold-card`, `fold-dialog`, `fold-accordion`, `fold-tabs`, `fold-menu`, `fold-field`, `fold-section` and the rest | No |
| Complete plain bundle (primitives + all 72 components) | All plain items above | `fold-foundation` | No |
| Uncut-sheet canvas figure | `registry/fold-ui/origami-figure/origami-figure.tsx` | `origami-figure` | Yes (`origami-sdk`) |

Install the full plain bundle or any individual item with the shadcn CLI:

```sh
# Everything, including the drawer, the scroll folds and the origami components
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json

# All plain building blocks and seventy-two components (zero origami solver files)
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-foundation.json

# Individual plain items
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-primitives.json
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-card.json

# Optional uncut-sheet canvas figure (installs origami-sdk)
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-figure.json
```

---

## 2. The Primitives

Everything in Fold Foundation composes from four plain building blocks (plus `OrigamiFigure` as an optional fifth):

1. **`<Sheet>`** (`fold-primitives.tsx`): Paper material context. Declares two-sided paper CSS custom properties (`back`, `light`, `grain`, `speed`, `perspective`, `creaseColor`) inherited by every fold beneath it, plus a `tone` (`surface | cream | stage | ink | indigo | accent | vermilion | cypress | celadon | ochre`) and `padded`. The front colour comes from the tone; there is no `face` prop. Everything defaults to the host site's light and dark theme.
2. **`<Crease mode="hinge" | "turn" | "corner">`** (`fold-primitives.tsx`): The geometric joint.
   - `mode="hinge"` folds a single panel along `top | bottom | left | right` using perspective foreshortening (`angleForLength` from `paper.ts`) so surrounding layout moves with the folded edge without 2D `scale()` distortion, and adds angle-driven crease shading (`shade`).
   - `mode="turn"` rotates a two-sided leaf from `0 deg` to `180 deg` around `x` or `y`, swapping active faces at `90 deg` with mid-turn shadow sheen.
   - `mode="corner"` turns one or more equal-leg right triangles 0 to 180 degrees about their 45 degree diagonals onto the sheet (`--fold-back` on the reverse), clipping the sheet corner while folded so the empty triangle shows what sits behind without duplicating `children`.
3. **`<Face side="front" | "back">`** (`fold-primitives.tsx`): One side of a turning `<Crease>`. Holds live interactive HTML and toggles `inert` and `aria-hidden` as it passes `90 deg`.
4. **`useFoldMotion`** (`fold-motion.ts`): One interruptible spring-and-gesture driver shared across every fold. Writes directly to DOM refs at 60 fps (zero React re-renders per frame) and accepts discrete targets (`to`), 1:1 pointer dragging with 6 px directional hysteresis and momentum projection (`bindDrag`), or scroll position (`bindScroll`). Also exports `useReducedMotion`, `useBodyScrollLock`, `useOverlayTop`, and `readCssSpeed`.
5. **`<OrigamiFigure>`** (`origami-figure/origami-figure.tsx`): Optional canvas bridge to `createOrigami`, inheriting `<Sheet>` colours, lighting, and grain, and rendering an inline SVG fallback until the background solver finishes.

---

## 3. The Plain Components

Each component maps an interface state to a physical paper state and lives in its own registry item under `registry/fold-ui/<slug>/<slug>.tsx`:

| Component | Registry slug | Built from | What the fold means | Controlled & uncontrolled |
| :--- | :--- | :--- | :--- | :--- |
| `FoldButton` | `fold-button` | Styled `Sheet` + peeled corner | The corner peels up toward the pointer and shows the reverse colour | `variant`, `size` (`lg` / `md` / `sm`; `sm` keeps a 44 px target), any native button attribute, `turned`, `turnedVariant` |
| `FoldNav` | `fold-nav` | `Sheet` + `Crease(hinge)` | Masthead crease; desktop sheet index and mobile drawer unfold below the bar | `drawerOpen`, `mobileOpen`, `defaultDrawerOpen`, `defaultMobileOpen`, `utility`, `action`, `sticky`, `brandHref`, `subtitle`, `drawerTone`, `mobileTone`, `speed`, `drawerClassName`, `containerClassName`, `className` |
| `FoldCard` | `fold-card` | `Crease(turn)` + 2 `Face`s + `Sheet` | Front = primary plan; back = secondary notes/specs on contrasting stock | `title` (required), `flipped`, `defaultFlipped`, `onFlippedChange`, `size` (`md` / `lg`), `axis`, `draggable`, `frontTone`, `backTone`, `frontActionLabel`, `backActionLabel`, `frontHint`, `backHint`, `grain`, `speed`, `className`. Focus inside the card follows the turn to the other face's button. Leans toward the mouse unless `tilt={false}`. |
| `FoldDialog` | `fold-dialog` | Three hinged panels | A letter that unfolds in three from its origin and folds back to it | `open`, `defaultOpen`, `onOpenChange`, `trigger`, `title`, `kicker`, `tone`, `grain`, `speed`, `closeLabel`, `footerHint`, `className`. Portaled to `document.body` after mount; tokens set on a non-root ancestor are not inherited. `origin`, `actions`. |
| `FoldAccordion` | `fold-accordion` | Ruled rows + pleated panels | Ruled rows that open like a folded letter, optionally in named panels | `openIds`, `defaultOpenId`, `defaultOpenIds`, `onOpenIdsChange`, `allowMultiple`, `variant` (`default` / `timetable`), `tone`, `grain`, `speed`, `className` |
| `FoldTabs` | `fold-tabs` | Folder tabs + turning leaf | Folder tabs; the page turns like a leaf in a book | `value`, `defaultValue` (alias `defaultTab`), `onValueChange`, `variant` (`default` / `leporello`), `tone`, `grain`, `speed`, `className`. A value matching no item falls back to the first item. |
| `FoldMenu` | `fold-menu` | Trigger + hinged panels | A folded sheet of rows that opens below its button | `open`, `defaultOpen`, `onOpenChange`, `align`, `variant`, `tone`, `grain`, `speed`, `panelClassName`, `className`. Joins the overlay stack, so Escape closes the top overlay only. |
| `FoldField` | `fold-field` | Native control + `Crease(hinge)` | Validation error unfolds as a contrasting slip beneath the baseline | Render prop receives `id`, `aria-invalid`, `aria-describedby`, `required`; plus `error`, `hint`, `required`, `speed`, `className`, `progress` |
| `FoldSection` | `fold-section` | `useFoldMotion(bindScroll)` | Folio settles from an entry tilt down to flat `0 deg` on scroll | `maxAngle` (8), `onAngleChange`, `speed`, `id`, `ariaLabelledBy`, `className` |
| `FoldTooltip` | `fold-tooltip` | Hinged tab | A short note folds up beside its word | `content`, `children` (one focusable element), `grain`, `speed`, `className`. Opens on hover and focus, Escape dismisses, linked by `aria-describedby`. `art` adds a second leaf. |
| `FoldSelect` | `fold-select` | Trigger + hinged panels | The list unfolds above and below the choice | `label`, `options`, `value`, `defaultValue`, `onValueChange`, `placeholder`, `name`, `disabled`. Arrows, Home, End, type-ahead, Enter, Escape. Options take `detail` and `art`; `hideLabel`. |
| `FoldCheckbox` | `fold-checkbox` | Native checkbox + two faces | The four corners fold in to the middle | `checked`, `defaultChecked`, `onCheckedChange`, `label`, any input attribute, `detail` |
| `FoldSwitch` | `fold-switch` | Native input with `role="switch"` + flap | One flap turns from the plain side to the coloured side | `checked`, `defaultChecked`, `onCheckedChange`, `label`, any input attribute, `detail` |
| `FoldNumber` | `fold-number` | Buttons + folding page | Half the page folds down to the next number | `label`, `value`, `defaultValue`, `onValueChange`, `min`, `max`, `step`, `name`, `disabled` |
| `FoldCalendar` | `fold-calendar` | Date grid + folding month | Months lift like pages on a wall calendar | `value`, `defaultValue`, `onValueChange`, `min`, `max`, `today`, `locale`, `weekStartsOn`. Arrows, Page Up/Down, Home, End. |
| `FoldToast` | `fold-toast` | Polite live region + slip | A slip folds up from the edge and offers undo | `open`, `defaultOpen`, `onOpenChange`, `onUndo`, `undoLabel`, `duration`. The timer pauses on hover and focus. |
| `FoldProgress` | `fold-progress` | `role="progressbar"` strip | A pleated strip draws flat as the value grows | `label`, `value`, `max`, `parts`, `showValue` |
| `FoldWrap` | `fold-wrap` | `Sheet` + 4 sequenced flaps | Four flaps turn in order from flat outside to closed over the base, with an optional centre seal | `open`, `defaultOpen`, `onOpenChange`, `trigger`, `order`, `reach`, `seal`, `tone`, `grain`, `speed`, `className` |
| `FoldBox` | `fold-box` | Shallow tray + two-sided lid | Lid hinges 180 deg open to show its inside, or lifts over the walls on `translateZ` and rests beside the box | `lidState`, `defaultLidState`, `onLidStateChange`, `lid`, `lidInside`, `hinge`, `depth`, `trigger`, `tone`, `grain`, `speed`, `className` |

---

## 4. Theming and Portable CSS Variables

Installing any plain item writes only the tokens, component rules, media queries and keyframes that item uses into your project's main stylesheet via `registry.json` (`cssVars` for hex paper colours and `css` for theme-aware tokens, `@layer components`, `@media` and `@keyframes`). All rules come from one source (`registry/fold-ui/lib/fold-ui/fold-foundation.css`), synced by `scripts/registry-css.mjs`. No manual stylesheet import is required in consumer apps.

### Why styles go into the main stylesheet

We tested shipping component CSS as a separate file and sharing common rules through `registryDependencies` (`shadcn@4.23.1`, `@shadcn/registry@0.2.2`, Next.js 16.5.0, Vite 6, Tailwind CSS 4.3.5 in the fresh test apps; this repo uses 4.3.3). Keeping pruned per-item CSS in the app's main stylesheet is the simplest option that works everywhere:

- **Separate `.css` file imported by the component (`import "./fold-sheet.css"`)**:
  - **Next.js Pages Router (Turbopack and webpack)**: build fails with `Global CSS cannot be imported from files other than your Custom <App>`.
  - **Next.js App Router (Turbopack) and Vite + Tailwind 4 (`@tailwindcss/vite`)**: builds pass, but when the component CSS loads before `globals.css` or `index.css`, both bundlers emit `@layer components` before `@layer theme` and `@layer base`. That changes the CSS cascade-layer order so Tailwind Preflight (`@layer base`) overrides `@layer components`.
  - **CSS Modules (`*.module.css`)**: avoids the Pages Router error, but hashes `.fold-*` class names and breaks existing app overrides.
  - **Separate `.css` file added via `@import` in `globals.css`**: `@shadcn/registry` copies `@import` paths verbatim without rewriting aliases or computing relative paths from `resolvedPaths.tailwindCss`, so one path cannot work across `app/globals.css`, `src/app/globals.css`, `styles/globals.css` and `src/index.css`.
- **Shared rules through `registryDependencies` on `fold-primitives`**:
  - Bare `"fold-primitives"` resolves against `ui.shadcn.com` (404).
  - Relative `"./fold-primitives.json"` reads from local disk (ENOENT).
  - Namespace `"@fold-ui/fold-primitives"` works only when `components.json` maps `@fold-ui`, and fails with `Unknown registry "@fold-ui"` on plain URL installs.
  - Absolute URL `"https://fold-ui.cedrake.dev/r/fold-primitives.json"` is skipped by `@shadcn/registry`'s namespace rewriter, so local-server installs bypass the local server and fetch production instead.
  - Depending on `fold-primitives` also installs every primitive rule (`.fold-sheet`, `.fold-turn-*`, `.fold-flap`, `.fold-leaf`, `.fold-pleats`) into small components like `fold-button` that use only one piece.

Writing each item's exact CSS into the main stylesheet via `css` and `cssVars` preserves Tailwind 4 layer order (after `@import "tailwindcss";`), keeps every selector and override unchanged, works across Next.js App Router, Next.js Pages Router and Vite, and works for plain URL, `@fold-ui` namespace and local-server installs. No current item declares `registryDependencies`, so shared rules are repeated in each item that uses them and merged by `shadcn add`; if an item does declare `registryDependencies`, `scripts/registry-css.mjs` strips any rule, keyframe or token the dependency already provides.

Override appearance globally, per section, or per `<Sheet>` using props or CSS custom properties:

| CSS variable | Default (light / dark) | Purpose |
| :--- | :--- | :--- |
| `--fold-face` | `#a62c37` / `#d85a47` | Paper front colour |
| `--fold-back` | `#a5c8d1` / `#86aba2` | Reverse face and turned corner colour |
| `--fold-on-back` | `#111314` / `#111618` | Ink colour on reverse faces |
| `--fold-surface` | `var(--sheet, var(--card, #f8f0df))` / `#1b2026` | Primary paper surface |
| `--fold-stage` | `var(--stage, var(--muted, #f2e3c5))` / `#242b33` | Stage / alternate stock surface |
| `--fold-nav` | `var(--nav, var(--fold-surface))` / `#171c22` | Masthead surface |
| `--fold-ink` / `--fold-ink-muted` | `var(--ink, var(--foreground))` / `var(--ink-2, var(--muted-foreground))` | Primary and secondary ink |
| `--fold-rule` / `--fold-rule-strong` | `var(--rule, var(--border))` / `var(--rule-strong, var(--ink))` | Hairline crease rules |
| `--fold-accent` / `--fold-accent-ink` | `var(--primary, #a62c37)` / `var(--primary-foreground, #f8f0df)`; dark fallbacks `#e8735f` / `#14171a` | Primary button, accent tone and accent text. Derived from shadcn `--primary`, so contrast follows your theme (4.5:1 checked on stock light and dark). |
| `--fold-block-ink` / `--fold-on-ink` | `var(--block-1, #16202a)` / `var(--on-block-1, #f8f3e6)` | Ink block and its text |
| `--fold-grain` | `1` (`0` to `1`) | SVG paper fibre texture opacity |
| `--fold-speed` | `1` (`0.25` to `4`) | Motion speed multiplier for springs and transitions |

To use colours from Sanzo Wada's combinations, read them from the `dictionary-of-colour-combinations` package and set the four paper variables. `--fold-crease` takes an `R G B` triplet so creases can vary alpha.

```ts
import colours from "dictionary-of-colour-combinations/colors.json" with { type: "json" };

const colour = (name: string) => colours.find((entry) => entry.name === name)!;
const root = document.documentElement.style;
root.setProperty("--fold-face", colour("Carmine Red").hex);
root.setProperty("--fold-back", colour("Light Glaucous Blue").hex);
root.setProperty("--fold-on-back", colour("Black").hex);
root.setProperty("--fold-crease", colour("Black").rgb.join(" "));
```

---

## 5. Real HTML, Accessibility, and Lifecycle Guarantees

- **Zero static blur and native text selection**: Once a `Crease` or `FoldSection` settles flat (`progress >= 0.9999`), it strips `transform` and `will-change`. Static reading surfaces never stay promoted on GPU layers.
- **Hidden-content isolation**: Closed hinges and turned-away `<Face>` panels receive `inert` and `aria-hidden="true"` (swapping cleanly at `90 deg` on turning leaves) so hidden controls never trap Tab focus or leak into the accessibility tree.
- **Overlay stack**: `FoldDialog`, `FoldMenu` and the `FoldNav` drawers register with `useOverlayTop`; Escape closes only the top one. `FoldDialog` is portaled to `document.body` after mount so a transformed or perspective ancestor (for example an accordion pleat) cannot shrink its fixed overlay.
- **Focus return**: Closing `FoldDialog`, `FoldMenu`, or `FoldNav` returns focus to the triggering element unless focus has already moved to another interactive control (such as clicking a second menu on the same page).
- **Ref-counted scroll lock and LIFO stacking**: `useBodyScrollLock` counts active overlays and restores `document.body.style.overflow` and `paddingRight` only when the last overlay closes. `useOverlayTop` maintains an explicit stack so pressing `Escape` dismisses only the topmost open dialog when two dialogs are stacked.
- **Unique IDs for repeated or nested instances**: Every component derives panel, heading, description, trigger, and tab IDs from React `useId()` (with an optional caller `id` override).
- **Dynamic height while open**: `HingeCrease` observes its inner content with `ResizeObserver` and updates `fullSize` cleanly without snapping or restarting an in-flight spring.
- **Unmount safety**: Unmounting mid-fold cancels active `requestAnimationFrame` loops, disconnects observers, removes global pointer/keyboard listeners, and releases scroll locks and overlay stack entries.
- **SSR without hydration warnings**: `useReducedMotion` uses `useSyncExternalStore` with a `false` server snapshot, and layout measurement stays inside effects so server and initial client markup match.
- **Reduced motion**: Under `prefers-reduced-motion: reduce`, hinges skip 3D rotation (`data-fold-angle="0"`) and fade over `180 ms`; turning leaves drop `rotateX/Y` and cross-fade their two faces.

---

## 6. Origami Engine vs. Plain CSS 3D Folds (Measured)

Measured headless on a draft page that has since been removed (Chromium 1440x900, Next.js production build, Apple Silicon):

| Mechanism | Example | Compile / Setup | Facets | Frame Time (Mean / P95 / Max) | Frames > 20 ms |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **CSS 3D `Crease(hinge)`** | `FoldAccordion` pleat (33 frames) | `0 ms` | 1 DOM plane | `15.89 / 16.80 / 16.80 ms` | `0` |
| **CSS 3D `Crease(turn)`** | `FoldCard` 1:1 drag flip (62 frames) | `0 ms` | 2 DOM faces | `16.21 / 16.70 / 16.80 ms` | `0` |
| **Origami Engine (1 target)** | Hero `Compass Rose` fold (59 frames) | `299 ms` | `459` | `16.40 / 16.80 / 16.80 ms` | `0` |
| **Origami Engine (4-stage chain)** | Scroll track `square->ridge->pavilion->compass` (325 frames) | `796 ms` | `2,209` | `16.59 / 16.80 / 16.80 ms` | `0` |
| **Origami Engine (complex SVGs)** | `tests/origami-table.test.mjs` (`letter-a` / `meta` / `apple`) | `1,231-5,494 ms` | `1,000+` | *(solver-bound startup)* | - |

Use **CSS 3D `<Crease>`** for everyday UI with live text, inputs, links, and responsive layout (`0 ms` setup, selectable DOM, effortless 60 fps). Use **`<OrigamiFigure>`** sparingly for focal visual emblems where uncut-sheet topology matters, keeping SVG targets to simple single-contour silhouettes (5-12 vertices).

---

## 7. Developer API

```tsx
import { Sheet, Crease, Face } from "@/lib/fold-ui/fold-primitives";
import { FoldCard } from "@/components/ui/fold-card";
import { FoldDialog } from "@/components/ui/fold-dialog";
import { OrigamiFigure } from "@/components/ui/origami-figure";

export function SpecimenBlock({ flipped, onFlip, compassSvg }: Props) {
  return (
    <Sheet back="#a8c2b9" grain={0.5} speed={1}>
      {/* Optional uncut-sheet canvas figure (separate origami-figure item) */}
      <OrigamiFigure targets={compassSvg} surface="table" autoplay label="Compass rose" />

      {/* Two-sided interactive DOM card with 1:1 pointer drag and inert handoff */}
      <FoldCard
        title="Kyoto Canal & Shirakawa"
        frontTone="cream"
        backTone="celadon"
        flipped={flipped}
        onFlippedChange={onFlip}
        front={<PlanSummary />}
        back={<FieldNotesTable />}
      />

      {/* Custom reversible slip built directly on the primitives */}
      <Crease mode="turn" axis="y" flipped={submitted}>
        <Face side="front"><PressProofForm /></Face>
        <Face side="back"><StampedReceipt /></Face>
      </Crease>
    </Sheet>
  );
}
```

---

## 8. Where Folding Does Not Work

- **Live HTML cannot fold across arbitrary origami creases.** `createOrigami` renders 3D polygons on a 2D `<canvas>`; it cannot host clickable buttons, selectable paragraphs, or form inputs on its facets.
- **High-frequency utility UI suffers from 3D motion.** Dense data grids, financial ledgers, IDE sidebars, command palettes, rich text editors, and rapid filter toolbars become tiring when every state change swings through 3D space.
- **CSS `preserve-3d` conflicts with clipping and opacity.** Any `overflow: hidden`, `overflow: auto`, `clip-path`, `opacity < 1`, or `filter` on an intermediate ancestor flattens `transform-style: preserve-3d`. Avoid deeply nested 3D folds inside scrolling sticky containers.
- **Engine constraints when pairing `<OrigamiFigure>`**: `solver.ts` queues worker jobs sequentially, so mounting multiple `<OrigamiFigure>` instances on one page serializes compilation; keep complex curved SVGs out of critical fold paths.

Folding works best as a disciplined layout and disclosure grammar: CSS 3D single hinges and two-sided turns for everyday UI, paired sparingly with the uncut-sheet canvas engine for signature moments.

---

## Each component

Install one, import it from your own `components/ui`, and pass the props below.

### Button (`fold-button`)

The corner lifts when you reach for it. Do not use it to move to another page. Use a link.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json
```

```tsx
"use client";

import { FoldButton } from "@/components/ui/fold-button";

export default function Demo() {
  return (
    <div className="flex flex-wrap justify-center gap-4">
      <FoldButton size="lg">Order samples</FoldButton>
      <FoldButton size="lg" variant="secondary">
        See papers
      </FoldButton>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` | `"primary" \| "ink" \| "indigo" \| "secondary" \| "ghost"` | Colour and weight. |
| `size` | `"lg" \| "md" \| "sm"` | Height and padding. |
| `type` | `string` | Defaults to "button". |
| `…props` | `button attributes` | Passed to the native button. |
| `turned` | `ReactNode` | What is on the other side. A press turns the sheet over before onClick runs. |
| `turnedVariant` | `same as variant` | Colour of the other side. |

### Menu (`fold-menu`)

A folded sheet of rows that opens below its button. Do not use it to pick a value in a form. Use Select.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-menu.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldMenu } from "@/components/ui/fold-menu";

export default function Demo() {
  const [done, setDone] = useState("");
  return (
    <div className="mb-40 grid justify-items-center gap-3">
      <FoldMenu
        label="Sheet options"
        items={[
          { id: "duplicate", label: "Duplicate", detail: "Cut a second sheet", onSelect: () => setDone("Duplicated.") },
          { id: "move", label: "Move", detail: "Put it in another stack", onSelect: () => setDone("Moved.") },
          { id: "archive", label: "Archive", detail: "Fold it away", onSelect: () => setDone("Archived.") },
        ]}
      />
      <p role="status" className="min-h-5 text-sm">
        {done}
      </p>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Text on the trigger. |
| `items` | `{ id, label, detail?, icon?, disabled?, onSelect }[]` | The actions. |
| `align` | `"left" \| "right"` | Edge the panel lines up with. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or not. |
| `variant, tone` | `string` | Trigger and panel colour. |
| `panelClassName` | `string` | Classes on the panel. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Tooltip (`fold-tooltip`)

A tab folds up beside the word it explains. Do not hide anything the reader needs. Touch users may never open it.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-tooltip.json
```

```tsx
"use client";

import { FoldTooltip } from "@/components/ui/fold-tooltip";

export default function Demo() {
  const word = "underline decoration-dotted underline-offset-4";
  return (
    <p className="max-w-[30ch] text-center text-lg leading-loose">
      A{" "}
      <FoldTooltip content="Grams per square metre">
        <button type="button" className={word}>
          30 gsm
        </button>
      </FoldTooltip>{" "}
      sheet with a{" "}
      <FoldTooltip content="The uneven edge left by the mould">
        <button type="button" className={word}>
          deckle
        </button>
      </FoldTooltip>{" "}
      on all four sides.
    </p>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `content` | `ReactNode` | A short description. |
| `children` | `ReactElement` | One focusable element that forwards its props. |
| `art` | `ReactNode` | A small picture on a second leaf. Decoration only. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Field (`fold-field`)

A mistake folds down a slip that says how to fix it. Do not use it around a checkbox or switch. They carry their own label.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-field.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldField } from "@/components/ui/fold-field";

export default function Demo() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<"error" | "ok" | null>(null);
  return (
    <form
      noValidate
      className="grid w-full max-w-xs gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setResult(/^\S+@\S+\.\S+$/.test(email) ? "ok" : "error");
      }}
    >
      <FoldField
        label="Email"
        hint={result === "ok" ? "Looks right." : "We write once, when it ships."}
        error={result === "error" ? "Enter an email like name@example.com." : undefined}
      >
        {(props) => (
          <input
            {...props}
            type="email"
            autoComplete="email"
            className="min-h-11 w-full border border-current bg-transparent px-3.5"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setResult(null);
            }}
          />
        )}
      </FoldField>
      <FoldButton type="submit" variant="ink">
        Check
      </FoldButton>
    </form>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Visible label. |
| `hint` | `string` | Help shown beside the label. |
| `error` | `string` | Shown on a folded slip. Marks the control invalid. |
| `required` | `boolean` | Passed to the control. |
| `children` | `(props) => ReactNode` | Spread the props on your input. |
| `progress` | `number` | How complete the answer is, 0 to 1. The end of the strip folds over as it rises. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Select (`fold-select`)

The list opens above and below what you already chose. Not for two or three choices, or long lists that need search.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-select.json
```

```tsx
"use client";

import { FoldSelect } from "@/components/ui/fold-select";

export default function Demo() {
  return (
    <div className="my-28 w-full max-w-xs">
      <FoldSelect
        label="Sheet size"
        name="size"
        defaultValue="half"
        options={[
          { value: "postcard", label: "Postcard" },
          { value: "letter", label: "Letter" },
          { value: "half", label: "Half sheet" },
          { value: "full", label: "Full sheet" },
          { value: "roll", label: "Roll" },
        ]}
      />
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Visible label. |
| `options` | `{ value, label, detail?, art? }[]` | The choices. |
| `value, defaultValue, onValueChange` | `string, string, function` | Controlled or not. |
| `placeholder` | `string` | Shown when nothing is chosen. "Choose" by default. |
| `name, disabled` | `string, boolean` | Form behaviour. |
| `hideLabel` | `boolean` | Keep the label for screen readers only. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Checkbox (`fold-checkbox`)

The four corners fold in to the middle. For a setting that applies at once, use Switch.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-checkbox.json
```

```tsx
"use client";

import { FoldCheckbox } from "@/components/ui/fold-checkbox";

export default function Demo() {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-2 font-medium">Papers in the sample pack</legend>
      <FoldCheckbox name="paper" value="kozo" label="Kozo" defaultChecked />
      <FoldCheckbox name="paper" value="gampi" label="Gampi" />
      <FoldCheckbox name="paper" value="mitsumata" label="Mitsumata" />
    </fieldset>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `ReactNode` | Text beside the box. Without it, set aria-label. |
| `checked, defaultChecked, onCheckedChange` | `boolean, boolean, function` | Controlled or not. |
| `…props` | `input attributes` | name, value, disabled and the rest. |
| `detail` | `ReactNode` | A second line under the label. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Switch (`fold-switch`)

One flap, two sides. Off is plain, on is coloured. Not for choices that wait for a submit button. Use Checkbox.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-switch.json
```

```tsx
"use client";

import { FoldSwitch } from "@/components/ui/fold-switch";

export default function Demo() {
  return (
    <div className="grid w-full max-w-xs gap-3">
      <FoldSwitch label="Email me when it ships" defaultChecked />
      <FoldSwitch label="Save my paper choices" />
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `ReactNode` | Text beside the switch. Without it, set aria-label. |
| `checked, defaultChecked, onCheckedChange` | `boolean, boolean, function` | Controlled or not. |
| `…props` | `input attributes` | name, disabled and the rest. |
| `detail` | `ReactNode` | A second line under the label. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Number (`fold-number`)

Half the page folds down to the next number. Not for large or exact amounts people would type, such as prices.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-number.json
```

```tsx
"use client";

import { FoldNumber } from "@/components/ui/fold-number";

export default function Demo() {
  return <FoldNumber label="Sheets" name="sheets" defaultValue={12} min={1} max={99} />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Visible label. |
| `value, defaultValue, onValueChange` | `number, number, function` | Controlled or not. |
| `min, max, step` | `number` | Limits and increment. |
| `name, disabled` | `string, boolean` | Form behaviour. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Calendar (`fold-calendar`)

Months lift like pages on a wall calendar. Not for dates people know by heart, such as a birthday. Use a text field.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-calendar.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldCalendar } from "@/components/ui/fold-calendar";

export default function Demo() {
  const [day, setDay] = useState<Date | null>(null);
  return <FoldCalendar value={day} onValueChange={setDay} />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `value, defaultValue, onValueChange` | `Date, Date, function` | Controlled or not. |
| `min, max` | `Date` | First and last day that can be picked. |
| `today` | `Date` | The day marked as today. |
| `locale, weekStartsOn` | `string, number` | "en" and 0 (Sunday) by default. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Card (`fold-card`)

Two sides of one sheet. Turn it, or drag it over. Do not hide required information on the back.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-card.json
```

```tsx
"use client";

import { FoldCard } from "@/components/ui/fold-card";

export default function Demo() {
  return (
    <FoldCard
      className="w-full max-w-xs"
      title="Kozo paper"
      frontTone="surface"
      backTone="ink"
      frontActionLabel="Turn over"
      backActionLabel="Turn back"
      frontHint=""
      backHint=""
      front={
        <>
          <h3 className="text-2xl">Kozo</h3>
          <p>Mulberry fibre. Long, strong and slow to tear.</p>
        </>
      }
      back={
        <>
          <h3 className="text-2xl">Details</h3>
          <p>30 gsm, 50 by 70 cm, undyed, sold in tens.</p>
        </>
      }
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `front, back` | `ReactNode` | The two faces. |
| `title` | `string` | Names the card. |
| `frontTone, backTone` | `SheetTone` | Paper colour of each face. |
| `frontActionLabel, backActionLabel` | `string` | Button text. |
| `frontHint, backHint` | `string` | Small print beside the button. |
| `flipped, defaultFlipped, onFlippedChange` | `boolean, boolean, function` | Controlled or not. |
| `axis, size, draggable` | `"x" \| "y", "md" \| "lg", boolean` | How it turns. |
| `tilt` | `boolean` | Lean toward the mouse. On by default. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Dialog (`fold-dialog`)

A letter that unfolds in three and folds back to where it came from. Not for messages that need no answer. Use Toast.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-dialog.json
```

```tsx
"use client";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldDialog } from "@/components/ui/fold-dialog";

export default function Demo() {
  return (
    <FoldDialog
      title="Order samples"
      origin="trigger"
      footerHint=""
      trigger={<FoldButton size="lg">Order samples</FoldButton>}
    >
      <p>Three small sheets, one of each fibre: kozo, gampi and mitsumata.</p>
    </FoldDialog>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `title` | `string` | Heading and accessible name. |
| `trigger` | `ReactElement` | The button that opens it. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or not. |
| `origin` | `"center" \| "trigger"` | Where it unfolds from. |
| `footerHint, closeLabel, kicker` | `string` | Small text. |
| `tone` | `SheetTone` | Paper colour. |
| `actions` | `(close) => ReactNode` | Buttons at the foot of the letter. close folds it shut. |
| `children` | `ReactNode` | The letter. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Drawer (`fold-drawer`)

Hangs from one crease and moves the page as it opens. Not for something that must cover the page. Use Dialog.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-drawer.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldDrawer } from "@/components/ui/fold-drawer";

export default function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid w-full max-w-xs justify-items-center">
      <FoldButton variant="ink" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Fold away" : "Show delivery"}
      </FoldButton>
      <FoldDrawer open={open} className="mt-3 w-full" contentClassName="border border-current p-4">
        <h3 className="font-medium">Flat post, three days</h3>
        <p className="text-sm">Sheets travel between two boards, so nothing arrives creased.</p>
      </FoldDrawer>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or not. |
| `orientation` | `"vertical" \| "horizontal"` | Which way it hangs. |
| `angle, perspective, spring` | `number, number, object` | The fold itself. |
| `flapClassName, contentClassName` | `string` | Classes on the panel. |
| `pleats` | `boolean` | Fold the panel as a concertina. |
| `pull` | `boolean` | Show a grip that the pointer can pull. |
| `className` | `string` | Classes on the outer element. |

### Toast (`fold-toast`)

A slip folds up from the edge, with time to undo. Not for errors that need fixing. It leaves on its own.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-toast.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldToast } from "@/components/ui/fold-toast";

export default function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FoldButton variant="secondary" onClick={() => setOpen(true)}>
        Archive sheet
      </FoldButton>
      <FoldToast open={open} onOpenChange={setOpen} onUndo={() => setOpen(false)}>
        Sheet archived.
      </FoldToast>
    </>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `children` | `ReactNode` | The message. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Keep it mounted and set open. |
| `onUndo, undoLabel` | `function, string` | Adds the undo button. |
| `duration` | `number` | Milliseconds on screen. 5000 by default. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Tabs (`fold-tabs`)

Folder tabs. The page turns like a leaf in a book. Do not use it for steps that must happen in order.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-tabs.json
```

```tsx
"use client";

import { FoldTabs } from "@/components/ui/fold-tabs";

export default function Demo() {
  return (
    <FoldTabs
      className="w-full max-w-md"
      label="Folds"
      items={[
        { id: "valley", label: "Valley", panel: <p>The paper folds toward you and hides its face.</p> },
        { id: "mountain", label: "Mountain", panel: <p>The paper folds away and keeps its face out.</p> },
        { id: "reverse", label: "Reverse", panel: <p>A folded corner is pushed back between the layers.</p> },
      ]}
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `id` | `string` | Base ID for deterministic tab and panel ARIA IDs when panels are rendered outside `FoldTabs`. |
| `label` | `string` | Names the tab list. |
| `items` | `{ id, code?, label, panel?, panelId? }[]` | One tab each. Omit `panel` on every item to render only the tab list. |
| `value, defaultValue, onValueChange` | `string, string, function` | Controlled or not. |
| `variant` | `"default" \| "leporello"` | Layout. |
| `size` | `"default" \| "compact"` | `"compact"` uses intrinsic-width 44px folder tabs for toolbars and workspace bars. |
| `tone` | `SheetTone` | Paper colour. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Accordion (`fold-accordion`)

Rows that open like a folded letter. Do not fold away text that most readers need.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-accordion.json
```

```tsx
"use client";

import { FoldAccordion } from "@/components/ui/fold-accordion";

export default function Demo() {
  return (
    <FoldAccordion
      className="w-full max-w-md"
      defaultOpenId="grain"
      items={[
        { id: "grain", title: "Does grain matter?", content: <p>Yes. Paper folds cleanly along the grain.</p> },
        { id: "weight", title: "Which weight folds best?", content: <p>Thin and long fibred, about 30 gsm.</p> },
        { id: "storage", title: "How should I store it?", content: <p>Flat, dry and out of the sun.</p> },
      ]}
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `items` | `{ id, code?, title, summary?, content?, pleats? }[]` | One row each. pleats is a list of panels, used instead of content. |
| `openIds, defaultOpenId, defaultOpenIds, onOpenIdsChange` | `string[], string, string[], function` | Controlled or not. |
| `allowMultiple` | `boolean` | Let several rows stay open. |
| `variant` | `"default" \| "timetable"` | Layout. |
| `tone` | `SheetTone` | Paper colour. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Progress (`fold-progress`)

A pleated strip that draws flat as the value grows. Not for work with no known length.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-progress.json
```

```tsx
"use client";

import { useState } from "react";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldProgress } from "@/components/ui/fold-progress";

export default function Demo() {
  const [value, setValue] = useState(35);
  return (
    <div className="grid w-full max-w-sm justify-items-center gap-5">
      <FoldProgress className="w-full" label="Folding the order" value={value} showValue />
      <FoldButton variant="secondary" onClick={() => setValue(value >= 100 ? 0 : Math.min(100, value + 20))}>
        {value >= 100 ? "Start again" : "Continue"}
      </FoldButton>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Names the bar. |
| `value, max` | `number` | max is 100 by default. |
| `parts` | `number` | Segments in the strip. 16 by default. |
| `showValue` | `boolean` | Print the percentage. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Text (`origami-text`)

Any word, each letter folded from one strip of paper. Not for body text or anything read at a glance.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-text.json
```

```tsx
"use client";

import { OrigamiText } from "@/components/ui/origami-text";

export default function Demo() {
  return (
    <OrigamiText
      text="unfold"
      caption={null}
      label="unfold, folded from paper. Press to unfold or fold."
      className="w-full"
      canvasClassName="block h-64 w-full cursor-grab touch-pan-y select-none"
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `text` | `string` | The word. |
| `label` | `string` | What a screen reader hears. |
| `preset, scene` | `string, object` | How the paper moves and looks. |
| `caption` | `ReactNode` | null removes the caption row. |
| `themed` | `boolean` | Take --fold-face and --fold-back. On by default. |
| `canvasClassName` | `string` | Size of the drawing. |

### Figure (`origami-figure`)

Any drawing, folded from one uncut sheet. Not for icons or small sizes. The folds need room.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-figure.json
```

```tsx
"use client";

import { OrigamiFigure } from "@/components/ui/origami-figure";

const STAR = '<svg viewBox="0 0 240 240"><polygon points="120,16 149,88 224,94 166,142 184,218 120,178 56,218 74,142 16,94 91,88" fill="#a62c37"/></svg>';
const VIEW = { tilt: 18, turn: 0 };

export default function Demo() {
  return (
    <div className="h-80 w-full">
      <OrigamiFigure
        targets={STAR}
        label="One uncut square of paper folding into a star"
        face="#a62c37"
        grain={0.14}
        view={VIEW}
        autoplay
        orbit
      />
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `targets` | `string \| string[]` | SVG markup to fold into. |
| `label` | `string` | What a screen reader hears. |
| `face, back, grain` | `string, string, number` | The paper. |
| `view, orbit` | `{ tilt, turn }, boolean` | Camera, and dragging it. |
| `autoplay, scroll, progress` | `boolean, boolean, number` | What drives the fold. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |

### Nav (`fold-nav`)

A masthead whose index drawer and mobile menu fold down from under the bar. Do not use it for a few links that always fit. Use plain links.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-nav.json
```

```tsx
"use client";

import { FoldNav } from "@/components/ui/fold-nav";

export default function Demo() {
  return (
    <FoldNav
      brand="Paper Co."
      sticky={false}
      items={[
        { href: "#papers", label: "Papers" },
        { href: "#samples", label: "Samples" },
      ]}
      drawerContent={<p className="p-6">Everything else lives under the bar.</p>}
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `brand` | `ReactNode` | Required. The name at the left of the bar. |
| `items` | `{ href, label, code? }[]` | Required. The links. |
| `brandHref, subtitle` | `string, string` | Where the brand goes (default "#top") and a line beside it. |
| `action, utility` | `ReactNode, ReactNode` | A main action, and a control that stays visible beside the menu button. |
| `drawerContent, drawerLabel` | `ReactNode, string` | The desktop drawer and its button label. |
| `drawerOpen, defaultDrawerOpen, onDrawerOpenChange` | `boolean, boolean, (open) => void` | Controlled or uncontrolled desktop drawer. |
| `mobileOpen, defaultMobileOpen, onMobileOpenChange` | `boolean, boolean, (open) => void` | Controlled or uncontrolled mobile menu. |
| `sticky, speed` | `boolean, number` | Stick to the top (default true) and spring speed. |
| `drawerTone, mobileTone` | `SheetTone, SheetTone` | Paper stock of each flap. |
| `containerClassName, drawerClassName, className` | `string` | Classes on the inner wrapper, the drawer and the bar. |

### Section (`fold-section`)

A page section that settles from a slight tilt to flat as it scrolls into view. Do not use it on a form or a long table. Leave those flat.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-section.json
```

```tsx
"use client";

import { FoldSection } from "@/components/ui/fold-section";

export default function Demo() {
  return (
    <FoldSection ariaLabelledBy="papers" className="mt-[100vh]">
      <h2 id="papers">Papers</h2>
      <p>This part arrives tilted and lies flat as you read.</p>
    </FoldSection>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `children` | `ReactNode` | Required. The section's content. |
| `maxAngle` | `number` | Tilt on arrival in degrees (default 8). |
| `onAngleChange` | `(angle: number) => void` | Fires with the angle, from `maxAngle` down to 0. |
| `speed` | `number` | Spring speed. |
| `id, ariaLabelledBy, className` | `string` | Passed to the `section`. |

### Scroll Fold Stack (`scroll-fold-stack`)

Sticky flaps (`ScrollFoldStack` and `ScrollFoldFlap`) that fold flat one after another as the page or a scroll container scrolls, 1:1 with the scroll distance.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/scroll-fold-stack.json
```

```tsx
"use client";

import { ScrollFoldStack, ScrollFoldFlap } from "@/components/ui/scroll-fold-stack";

export default function Demo() {
  return (
    <ScrollFoldStack reserveHeight className="top-0">
      <ScrollFoldFlap flapClassName="bg-[var(--fold-surface)] border-b border-[var(--fold-rule)] p-4">
        Header band
      </ScrollFoldFlap>
      <ScrollFoldFlap flapClassName="bg-[var(--fold-stage)] border-b border-[var(--fold-rule)] p-4">
        Sub-bar that folds away first
      </ScrollFoldFlap>
    </ScrollFoldStack>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `order` | `"bottom-up" \| "top-down"` | Which flap folds first as you scroll down. |
| `reserveHeight` | `boolean` | Makes the stack sticky and keeps its unfolded height reserved below it. |
| `perspective, angle` | `number, number` | Perspective distance and maximum fold angle in degrees. |
| `creaseOpacity, creaseColor` | `number, string` | Crease shading darkness and `"r g b"` colour triplet. |
| `scrollContainerRef` | `RefObject<HTMLElement \| null>` | Scroll container; defaults to `window`. |
| `onProgressChange` | `(progress: number) => void` | Fires with overall scroll progress from 0 (open) to 1 (folded). |

### Viewport Unfold (`viewport-unfold`)

A sheet hinged at one edge that unfolds flat in 3D as it scrolls into view, and folds again as it leaves.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/viewport-unfold.json
```

```tsx
"use client";

import { ViewportUnfold } from "@/components/ui/viewport-unfold";

export default function Demo() {
  return (
    <ViewportUnfold sheetClassName="bg-[var(--fold-surface)] border border-[var(--fold-rule)] p-6">
      Content that opens out flat as it enters the viewport.
    </ViewportUnfold>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `origin` | `"top" \| "bottom"` | Hinge edge around which the panel unfolds. |
| `angle, perspective` | `number, number` | Resting tilt angle in degrees (default 76) and perspective distance. |
| `spanRatio` | `number` | Fraction of the element height over which the unfold completes. |
| `creaseOpacity, creaseColor` | `number, string` | Crease shading darkness and `"r g b"` colour triplet. |
| `scrollContainerRef` | `RefObject<HTMLElement \| null>` | Scroll container; defaults to `window`. |
| `sheetClassName` | `string` | Classes on the 3D hinged sheet. |
| `onFoldChange` | `(fold: number) => void` | Fires with fold progress from 1 (folded) to 0 (flat). |

### Alert (`fold-alert`)

A flat paper notice with a thick left rule. No motion.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-alert.json
```

```tsx
import {
  FoldAlert,
  FoldAlertTitle,
  FoldAlertDescription,
} from "@/components/ui/fold-alert";

export default function Demo() {
  return (
    <FoldAlert>
      <FoldAlertTitle>Flat packing</FoldAlertTitle>
      <FoldAlertDescription>
        Orders over ten sheets ship between boards.
      </FoldAlertDescription>
    </FoldAlert>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` | `"default" \| "destructive"` | Marks the left edge in ink or accent. |
| `role` | `AriaRole` | Defaults to `"alert"`. |
| `grain` | `number` | Paper grain strength. |
| `className` | `string` | Classes on the sheet. |

### Textarea (`fold-textarea`)

Multi-line text field with a turning corner tab on focus and a hinged error slip.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-textarea.json
```

```tsx
import { FoldTextarea } from "@/components/ui/fold-textarea";

export default function Demo() {
  return (
    <FoldTextarea
      label="Dispatch note"
      name="dispatchNote"
      placeholder="Leave at the front desk, keep flat."
      rows={4}
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label, hideLabel` | `string, boolean` | Accessible label for the textarea. |
| `hint, error` | `string` | Hint text and a hinged error slip below. |
| `grain, speed` | `number` | Paper grain and fold speed. |
| `className` | `string` | Classes on the `<textarea>` element. |

### Radio Group (`fold-radio-group`)

Native radio inputs whose square paper mark turns over when selected.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-radio-group.json
```

```tsx
import {
  FoldRadioGroup,
  FoldRadioGroupItem,
} from "@/components/ui/fold-radio-group";

export default function Demo() {
  return (
    <FoldRadioGroup name="fibre" defaultValue="kozo" aria-label="Paper fibre">
      <FoldRadioGroupItem value="kozo" label="Kozo" />
      <FoldRadioGroupItem value="gampi" label="Gampi" />
    </FoldRadioGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `value, defaultValue` | `string` | Controlled or initial value. |
| `onValueChange` | `(value: string) => void` | Called when the selection changes. |
| `name, disabled, required` | `string, boolean, boolean` | Native form submission and state. |
| `orientation` | `"vertical" \| "horizontal"` | Layout axis and `aria-orientation`. |
| `label, detail` | `ReactNode` | Text and optional subline on `FoldRadioGroupItem`. |

### Toggle Group (`fold-toggle-group`)

A ruled strip of toggle tiles that flip over onto their ink face when pressed.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-toggle-group.json
```

```tsx
import {
  FoldToggleGroup,
  FoldToggleGroupItem,
} from "@/components/ui/fold-toggle-group";

export default function Demo() {
  return (
    <FoldToggleGroup type="multiple" defaultValue={["deckle"]} aria-label="Finish">
      <FoldToggleGroupItem value="deckle">Deckle</FoldToggleGroupItem>
      <FoldToggleGroupItem value="sized">Sized</FoldToggleGroupItem>
    </FoldToggleGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `type` | `"single" \| "multiple"` | Allows one or several pressed items. |
| `value, defaultValue` | `string \| string[]` | Controlled or initial active value(s). |
| `onValueChange` | `(value) => void` | Called when pressed state changes. |
| `orientation, loop` | `"horizontal" \| "vertical", boolean` | Axis and arrow-key wrapping. |
| `name, disabled` | `string, boolean` | Hidden form input submission and disabled state. |

### Slider (`fold-slider`)

Single or dual-thumb range control with a hinged paper readout tab above each thumb.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-slider.json
```

```tsx
import { FoldSlider } from "@/components/ui/fold-slider";

export default function Demo() {
  return <FoldSlider label="Paper weight" defaultValue={[65]} min={20} max={160} step={5} />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `value, defaultValue` | `number[]` | Controlled or initial thumb values. |
| `onValueChange, onValueCommit` | `(value: number[]) => void` | Fires while dragging and on commit. |
| `min, max, step` | `number` | Bounds and step increment. |
| `orientation` | `"horizontal" \| "vertical"` | Slider axis. |
| `name, disabled` | `string, boolean` | Form submission values and disabled state. |
| `formatValue` | `(value: number) => string` | Formats the readout tab and `aria-valuetext`. |

### Pagination (`fold-pagination`)

Ruled page navigation tiles that turn onto their ink face when active.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-pagination.json
```

```tsx
import {
  FoldPagination,
  FoldPaginationContent,
  FoldPaginationItem,
  FoldPaginationLink,
  FoldPaginationNext,
  FoldPaginationPrevious,
} from "@/components/ui/fold-pagination";

export default function Demo() {
  return (
    <FoldPagination>
      <FoldPaginationContent>
        <FoldPaginationItem><FoldPaginationPrevious href="#1" /></FoldPaginationItem>
        <FoldPaginationItem><FoldPaginationLink href="#1" isActive>1</FoldPaginationLink></FoldPaginationItem>
        <FoldPaginationItem><FoldPaginationNext href="#2" /></FoldPaginationItem>
      </FoldPaginationContent>
    </FoldPagination>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `isActive` | `boolean` | Marks `aria-current="page"` and turns the tile. |
| `href` | `string` | Renders an anchor when set, or a button when omitted. |
| `disabled` | `boolean` | Disables the button or blocks anchor activation. |
| `grain, speed` | `number` | Paper grain and turn speed on `FoldPagination`. |

### Popover (`fold-popover`)

A floating paper sheet that hinges open from its trigger and clamps inside the viewport.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-popover.json
```

```tsx
import {
  FoldPopover,
  FoldPopoverContent,
  FoldPopoverTrigger,
} from "@/components/ui/fold-popover";

export default function Demo() {
  return (
    <FoldPopover>
      <FoldPopoverTrigger>Dimensions</FoldPopoverTrigger>
      <FoldPopoverContent aria-label="Sheet dimensions">
        35 × 50 cm
      </FoldPopoverContent>
    </FoldPopover>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen` | `boolean` | Controlled or initial open state. |
| `onOpenChange` | `(open: boolean) => void` | Called when the popover opens or closes. |
| `side, align, sideOffset` | `"top" \| "right" \| "bottom" \| "left", "start" \| "center" \| "end", number` | Placement on `FoldPopoverContent`. |
| `asChild` | `boolean` | Merges trigger or close props onto a single child element. |

### Alert Dialog (`fold-alert-dialog`)

A two-leaf confirmation notice that unfolds without allowing outside dismissal.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-alert-dialog.json
```

```tsx
import {
  FoldAlertDialog,
  FoldAlertDialogAction,
  FoldAlertDialogCancel,
  FoldAlertDialogContent,
  FoldAlertDialogDescription,
  FoldAlertDialogFooter,
  FoldAlertDialogHeader,
  FoldAlertDialogTitle,
  FoldAlertDialogTrigger,
} from "@/components/ui/fold-alert-dialog";

export default function Demo() {
  return (
    <FoldAlertDialog>
      <FoldAlertDialogTrigger>Discard batch</FoldAlertDialogTrigger>
      <FoldAlertDialogContent>
        <FoldAlertDialogHeader>
          <FoldAlertDialogTitle>Discard batch?</FoldAlertDialogTitle>
          <FoldAlertDialogDescription>This cannot be undone.</FoldAlertDialogDescription>
        </FoldAlertDialogHeader>
        <FoldAlertDialogFooter>
          <FoldAlertDialogCancel>Cancel</FoldAlertDialogCancel>
          <FoldAlertDialogAction variant="destructive">Discard</FoldAlertDialogAction>
        </FoldAlertDialogFooter>
      </FoldAlertDialogContent>
    </FoldAlertDialog>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen` | `boolean` | Controlled or initial open state. |
| `onOpenChange` | `(open: boolean) => void` | Called when opened or closed. |
| `variant` | `"default" \| "destructive"` | Styles `FoldAlertDialogAction` in ink or accent. |
| `asChild` | `boolean` | Merges trigger, action, or cancel props onto a child element. |
| `grain, speed` | `number` | Paper grain and fold speed. |

### Combobox (`fold-combobox`)

An autocomplete text input whose filtered option list unfolds leaf by leaf from the field.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-combobox.json
```

```tsx
import { FoldCombobox } from "@/components/ui/fold-combobox";

const stocks = [
  { value: "kozo", label: "Kozo Natural", detail: "35 gsm" },
  { value: "gampi", label: "Gampi Torinoko", detail: "42 gsm" },
];

export default function Demo() {
  return <FoldCombobox label="Paper stock" options={stocks} clearable />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label, hideLabel` | `string, boolean` | Accessible label for the combobox input. |
| `options` | `FoldComboboxOption[]` | Items with `value`, `label`, optional `detail` and `disabled`. |
| `value, defaultValue` | `string` | Controlled or initial selected value. |
| `onValueChange` | `(value: string) => void` | Called when an option is chosen or cleared. |
| `placeholder, emptyText` | `string` | Input placeholder and empty-filter text. |
| `name, disabled, clearable` | `string, boolean, boolean` | Hidden form input, disabled state, and clear button. |
| `grain, speed` | `number` | Paper grain and fold speed. |

### Command (`fold-command`)

Searchable command menu with keyboard navigation and an unfolding two-leaf modal palette.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-command.json
```

```tsx
import {
  FoldCommand,
  FoldCommandEmpty,
  FoldCommandGroup,
  FoldCommandInput,
  FoldCommandItem,
  FoldCommandList,
  FoldCommandShortcut,
} from "@/components/ui/fold-command";

export default function Demo() {
  return (
    <FoldCommand>
      <FoldCommandInput placeholder="Search commands..." />
      <FoldCommandList>
        <FoldCommandEmpty>No matches.</FoldCommandEmpty>
        <FoldCommandGroup heading="Sheets">
          <FoldCommandItem value="new" onSelect={() => {}}>
            <span>New folio</span>
            <FoldCommandShortcut>N</FoldCommandShortcut>
          </FoldCommandItem>
        </FoldCommandGroup>
      </FoldCommandList>
    </FoldCommand>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `search, defaultSearch, onSearchChange` | `string, string, (s: string) => void` | Controlled or uncontrolled search query. |
| `filter` | `(value, search, keywords?) => boolean` | Custom item filter function. |
| `onSelect, keywords, disabled` | `(value: string) => void, string[], boolean` | Props on `FoldCommandItem`. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, (open: boolean) => void` | Modal state on `FoldCommandDialog`. |
| `grain, speed` | `number` | Paper grain and fold speed. |

### Carousel (`fold-carousel`)

Slide viewer that turns each page over like a half-folded book leaf, with swipe and keyboard controls.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-carousel.json
```

```tsx
import {
  FoldCarousel,
  FoldCarouselContent,
  FoldCarouselItem,
  FoldCarouselNext,
  FoldCarouselPrevious,
} from "@/components/ui/fold-carousel";

export default function Demo() {
  return (
    <FoldCarousel aria-label="Paper specimens">
      <FoldCarouselContent>
        <FoldCarouselItem>Kozo Natural</FoldCarouselItem>
        <FoldCarouselItem>Gampi Torinoko</FoldCarouselItem>
      </FoldCarouselContent>
      <FoldCarouselPrevious />
      <FoldCarouselNext />
    </FoldCarousel>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `index, defaultIndex, onIndexChange` | `number, number, (i: number) => void` | Controlled or initial slide index. |
| `orientation` | `"horizontal" \| "vertical"` | Page-turn axis and arrow keys. |
| `loop, disabled` | `boolean` | Wrap around ends or disable navigation. |
| `grain, speed` | `number` | Paper grain and turn speed. |

### Date Picker (`fold-date-picker`)

Combines a labelled date field with `FoldPopover` and `FoldCalendar` for picking a date and submitting ISO `YYYY-MM-DD`.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-date-picker.json
```

```tsx
import { FoldDatePicker } from "@/components/ui/fold-date-picker";

export default function Demo() {
  return <FoldDatePicker label="Dispatch date" name="dispatchDate" clearable />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label, hideLabel` | `string, boolean` | Accessible label for the trigger field. |
| `value, defaultValue` | `Date \| null` | Controlled or initial selected date. |
| `onValueChange` | `(date: Date \| null) => void` | Called when a day is chosen or cleared. |
| `min, max, today, locale, weekStartsOn` | `Date, Date, Date, string, 0..6` | Passed through to `FoldCalendar`. |
| `placeholder, formatDate` | `string, (date: Date) => string` | Empty placeholder and display formatter. |
| `name, hint, error, disabled, clearable` | `string, string, string, boolean, boolean` | Hidden ISO form field, helper text, and states. |
| `grain, speed` | `number` | Paper grain and fold speed. |

### Context Menu (`fold-context-menu`)

Cascading paper leaves that unfold from a right click, long press, or Shift+F10. Supports checkboxes, radio groups, and submenus.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-context-menu.json
```

```tsx
"use client";

import {
  FoldContextMenu,
  FoldContextMenuContent,
  FoldContextMenuItem,
  FoldContextMenuTrigger,
} from "@/components/ui/fold-context-menu";

export default function Demo() {
  return (
    <FoldContextMenu>
      <FoldContextMenuTrigger className="px-6 py-8">
        Right click sheet
      </FoldContextMenuTrigger>
      <FoldContextMenuContent>
        <FoldContextMenuItem onSelect={() => {}}>Duplicate</FoldContextMenuItem>
        <FoldContextMenuItem onSelect={() => {}}>Archive</FoldContextMenuItem>
      </FoldContextMenuContent>
    </FoldContextMenu>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or uncontrolled state. |
| `disabled` | `boolean` | Stops the menu from opening. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `className` | `string` | Classes on the outer element. |


### Hover Card (`fold-hover-card`)

A two-sided paper card that hinges open from its trigger edge on hover, focus, or tap.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-hover-card.json
```

```tsx
"use client";

import {
  FoldHoverCard,
  FoldHoverCardContent,
  FoldHoverCardTrigger,
} from "@/components/ui/fold-hover-card";

export default function Demo() {
  return (
    <FoldHoverCard>
      <FoldHoverCardTrigger href="#kozo">Kozo 30 gsm</FoldHoverCardTrigger>
      <FoldHoverCardContent>
        <p>Long mulberry fibre, 50 x 70 cm, pack of 10.</p>
      </FoldHoverCardContent>
    </FoldHoverCard>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or uncontrolled state. |
| `openDelay, closeDelay` | `number, number` | Hover delays in milliseconds. |
| `side, align, sideOffset` | `string, string, number` | Placement props on FoldHoverCardContent. |
| `disabled` | `boolean` | Stops the card from opening. |
| `grain, speed` | `number, number` | Paper fibre and fold speed. |
| `className` | `string` | Classes on the outer element. |

### Menubar (`fold-menubar`)

Horizontal application menubar whose menus unfold beneath each trigger as cascading paper leaves.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-menubar.json
```

```tsx
import {
  FoldMenubar,
  FoldMenubarMenu,
  FoldMenubarTrigger,
  FoldMenubarContent,
  FoldMenubarItem,
  FoldMenubarSeparator,
  FoldMenubarShortcut,
} from "@/components/ui/fold-menubar";

<FoldMenubar>
  <FoldMenubarMenu value="file">
    <FoldMenubarTrigger>File</FoldMenubarTrigger>
    <FoldMenubarContent>
      <FoldMenubarItem onSelect={() => {}}>
        <span>New sheet</span>
        <FoldMenubarShortcut>⌘N</FoldMenubarShortcut>
      </FoldMenubarItem>
      <FoldMenubarSeparator />
      <FoldMenubarItem onSelect={() => {}}>Print</FoldMenubarItem>
    </FoldMenubarContent>
  </FoldMenubarMenu>
</FoldMenubar>
```

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| value | `string` | - | Controlled active menu value |
| defaultValue | `string` | `""` | Initial active menu value |
| onValueChange | `(value: string) => void` | - | Called when the active menu changes |
| loop | `boolean` | `true` | Wrap keyboard focus across bar triggers |
| disabled | `boolean` | `false` | Disable all triggers in the bar |
| grain | `number` | - | Paper fibre grain opacity (0 to 1) |
| speed | `number` | - | Spring speed multiplier (0.25 to 4) |
| className | `string` | - | Added to the menubar element |

### Navigation Menu (`fold-navigation-menu`)

Horizontal navigation bar whose panels swing down as a two-sided hinged paper sheet beneath the bar crease.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-navigation-menu.json
```

```tsx
import {
  FoldNavigationMenu,
  FoldNavigationMenuList,
  FoldNavigationMenuItem,
  FoldNavigationMenuTrigger,
  FoldNavigationMenuContent,
  FoldNavigationMenuLink,
  foldNavigationMenuTriggerStyle,
} from "@/components/ui/fold-navigation-menu";

<FoldNavigationMenu>
  <FoldNavigationMenuList>
    <FoldNavigationMenuItem value="guides">
      <FoldNavigationMenuTrigger>Guides</FoldNavigationMenuTrigger>
      <FoldNavigationMenuContent>
        <FoldNavigationMenuLink href="#paper">Paper weights</FoldNavigationMenuLink>
      </FoldNavigationMenuContent>
    </FoldNavigationMenuItem>
    <FoldNavigationMenuItem value="docs">
      <FoldNavigationMenuLink href="#docs" className={foldNavigationMenuTriggerStyle()}>
        Docs
      </FoldNavigationMenuLink>
    </FoldNavigationMenuItem>
  </FoldNavigationMenuList>
</FoldNavigationMenu>
```

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| value | `string` | - | Controlled active item value |
| defaultValue | `string` | `""` | Initial active item value |
| onValueChange | `(value: string) => void` | - | Called when the active panel changes |
| delayDuration | `number` | `140` | Hover open delay in milliseconds |
| disabled | `boolean` | `false` | Disable all triggers |
| grain | `number` | - | Paper fibre grain opacity (0 to 1) |
| speed | `number` | - | Spring speed multiplier (0.25 to 4) |
| className | `string` | - | Added to the `<nav>` element |

### Sheet (`fold-sheet`)

Modal side panel hinged to any viewport edge as a two-sided paper leaf.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-sheet.json
```

```tsx
import {
  FoldSheet,
  FoldSheetTrigger,
  FoldSheetContent,
  FoldSheetHeader,
  FoldSheetTitle,
  FoldSheetDescription,
  FoldSheetFooter,
  FoldSheetClose,
} from "@/components/ui/fold-sheet";

<FoldSheet>
  <FoldSheetTrigger>Open sheet</FoldSheetTrigger>
  <FoldSheetContent side="right">
    <FoldSheetHeader>
      <FoldSheetTitle>Sheet settings</FoldSheetTitle>
      <FoldSheetDescription>Choose paper stock for this batch.</FoldSheetDescription>
    </FoldSheetHeader>
    <FoldSheetFooter>
      <FoldSheetClose>Save</FoldSheetClose>
    </FoldSheetFooter>
  </FoldSheetContent>
</FoldSheet>
```

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| open | `boolean` | - | Controlled open state |
| defaultOpen | `boolean` | `false` | Initial open state |
| onOpenChange | `(open: boolean) => void` | - | Called when open state changes |
| side | `"top" \| "right" \| "bottom" \| "left"` | `"right"` | Viewport edge the leaf hinges from (`FoldSheetContent`) |
| showCloseButton | `boolean` | `true` | Render the corner close button (`FoldSheetContent`) |
| disabled | `boolean` | `false` | Disable opening the sheet |
| grain | `number` | - | Paper fibre grain opacity (0 to 1) |
| speed | `number` | - | Spring speed multiplier (0.25 to 4) |
| className | `string` | - | Added to the dialog container (`FoldSheetContent`) |

### Sidebar (`fold-sidebar`)

Collapsible workspace rail that folds along a single vertical crease on desktop and opens as a hinged modal sheet on mobile.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-sidebar.json
```

```tsx
import {
  FoldSidebarProvider,
  FoldSidebar,
  FoldSidebarHeader,
  FoldSidebarContent,
  FoldSidebarGroup,
  FoldSidebarGroupLabel,
  FoldSidebarMenu,
  FoldSidebarMenuItem,
  FoldSidebarMenuButton,
  FoldSidebarInset,
  FoldSidebarTrigger,
  FoldSidebarRail,
} from "@/components/ui/fold-sidebar";

<FoldSidebarProvider>
  <FoldSidebar>
    <FoldSidebarHeader>Binder</FoldSidebarHeader>
    <FoldSidebarContent>
      <FoldSidebarGroup>
        <FoldSidebarGroupLabel>Index</FoldSidebarGroupLabel>
        <FoldSidebarMenu>
          <FoldSidebarMenuItem>
            <FoldSidebarMenuButton isActive>Sheets</FoldSidebarMenuButton>
          </FoldSidebarMenuItem>
        </FoldSidebarMenu>
      </FoldSidebarGroup>
    </FoldSidebarContent>
    <FoldSidebarRail />
  </FoldSidebar>
  <FoldSidebarInset>
    <FoldSidebarTrigger />
  </FoldSidebarInset>
</FoldSidebarProvider>
```

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| open | `boolean` | - | Controlled desktop open state (`FoldSidebarProvider`) |
| defaultOpen | `boolean` | `true` | Initial desktop open state (`FoldSidebarProvider`) |
| onOpenChange | `(open: boolean) => void` | - | Called when open state changes |
| side | `"left" \| "right"` | `"left"` | Which edge the sidebar sits on (`FoldSidebar`) |
| variant | `"sidebar" \| "floating" \| "inset"` | `"sidebar"` | Visual framing (`FoldSidebar`) |
| collapsible | `"offcanvas" \| "icon" \| "none"` | `"offcanvas"` | Collapse behavior (`FoldSidebar`) |
| disabled | `boolean` | `false` | Disable toggling and shortcut |
| grain | `number` | - | Paper fibre grain opacity (0 to 1) |
| speed | `number` | - | Spring speed multiplier (0.25 to 4) |
| className | `string` | - | Added to the provider or sidebar element |


### Breadcrumb (`fold-breadcrumb`)

A paper trail showing the current page path. Passing `items` to `FoldBreadcrumbEllipsis` unfolds collapsed ancestors as cascading paper leaves; omitting `items` keeps the trail static.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-breadcrumb.json
```

```tsx
"use client";

import {
  FoldBreadcrumb,
  FoldBreadcrumbEllipsis,
  FoldBreadcrumbItem,
  FoldBreadcrumbLink,
  FoldBreadcrumbList,
  FoldBreadcrumbPage,
  FoldBreadcrumbSeparator,
} from "@/components/ui/fold-breadcrumb";

export default function Demo() {
  return (
    <FoldBreadcrumb>
      <FoldBreadcrumbList>
        <FoldBreadcrumbItem>
          <FoldBreadcrumbLink href="#home">Home</FoldBreadcrumbLink>
        </FoldBreadcrumbItem>
        <FoldBreadcrumbSeparator />
        <FoldBreadcrumbItem>
          <FoldBreadcrumbEllipsis
            items={[
              { label: "Documentation", href: "#docs" },
              { label: "Components", href: "#components" },
            ]}
          />
        </FoldBreadcrumbItem>
        <FoldBreadcrumbSeparator />
        <FoldBreadcrumbItem>
          <FoldBreadcrumbPage>Breadcrumb</FoldBreadcrumbPage>
        </FoldBreadcrumbItem>
      </FoldBreadcrumbList>
    </FoldBreadcrumb>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `items` | `{ label, href?, disabled?, onSelect? }[]` | Collapsed ancestor links on `FoldBreadcrumbEllipsis`. Omit for a static marker. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or uncontrolled ellipsis menu state. |
| `disabled` | `boolean` | Disables `FoldBreadcrumbLink` or `FoldBreadcrumbEllipsis`. |
| `label` | `string` | Accessible name for the interactive ellipsis button. |
| `grain, speed` | `number, number` | Paper fibre and fold speed for the ellipsis menu. |
| `className` | `string` | Classes passed through to each part. |


### Sonner (`fold-sonner`)

A stack of paper notification slips driven by an imperative `toast()` call, built on FoldToast's dark slip, countdown squares, and hinged action flap with no external toast dependency.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-sonner.json
```

```tsx
"use client";

import { FoldSonner, toast } from "@/components/ui/fold-sonner";

export default function Demo() {
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          toast("Sheet saved", {
            description: "Kozo 30 gsm added to binder.",
            action: { label: "Undo", onClick: () => {} },
          })
        }
      >
        Show toast
      </button>
      <FoldSonner closeButton position="bottom-right" />
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `position` | `"top-left" \| "top-center" \| "top-right" \| "bottom-left" \| "bottom-center" \| "bottom-right"` | Corner or edge where the stack anchors. Default `"bottom-right"`. |
| `visibleToasts` | `number` | Maximum slips shown at once. Default `3`. |
| `duration` | `number` | Default milliseconds before auto-dismiss. Default `5000`. |
| `closeButton` | `boolean` | Show a close button on each dismissible slip. |
| `expand` | `boolean` | Keep the stack expanded instead of stepped. |
| `disabled` | `boolean` | Suppresses rendering toasts in this region. |
| `grain, speed` | `number, number` | Paper fibre and fold speed. |
| `className` | `string` | Classes on the `<section>` container. |


### Label (`fold-label`)

A plain paper label bound to its control by `htmlFor`. Static, with no motion.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-label.json
```

```tsx
"use client";

import { FoldLabel } from "@/components/ui/fold-label";

export default function Demo() {
  return (
    <div className="grid w-full max-w-xs gap-2">
      <FoldLabel htmlFor="batch" required>
        Mill batch number
      </FoldLabel>
      <input id="batch" type="text" placeholder="KZ-041" />
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `htmlFor` | `string` | Associates the label with its control id. |
| `required` | `boolean` | Shows a visual asterisk beside the text. |
| `disabled` | `boolean` | Dims the label to match a disabled control. |
| `…props` | `label attributes` | Standard HTML label props, `className` and `ref`. |


### Input (`fold-input`)

A plain paper text input without a label wrapper. Static, with square edges and a 44 px minimum height. Use Field when you want a label, hint and folding error slip.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-input.json
```

```tsx
"use client";

import { FoldInput } from "@/components/ui/fold-input";

export default function Demo() {
  return <FoldInput type="email" aria-label="Email" placeholder="name@example.com" />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `type` | `string` | Input type. `"text"` by default. |
| `value, defaultValue, onChange` | `string, string, function` | Controlled or uncontrolled value. |
| `disabled, readOnly, required` | `boolean` | Native control states. |
| `…props` | `input attributes` | Standard HTML input props, `name`, `aria-invalid`, `className` and `ref`. |


### Native Select (`fold-native-select`)

A real HTML `<select>` with the square paper look and a creased chevron edge. Static, keeping native OS picking on phones and keyboards.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-native-select.json
```

```tsx
"use client";

import {
  FoldNativeSelect,
  FoldNativeSelectOptGroup,
  FoldNativeSelectOption,
} from "@/components/ui/fold-native-select";

export default function Demo() {
  return (
    <FoldNativeSelect name="fibre" defaultValue="kozo" aria-label="Paper fibre">
      <FoldNativeSelectOptGroup label="Bast fibres">
        <FoldNativeSelectOption value="kozo">Kozo</FoldNativeSelectOption>
        <FoldNativeSelectOption value="gampi">Gampi</FoldNativeSelectOption>
      </FoldNativeSelectOptGroup>
    </FoldNativeSelect>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `size` | `"default" \| "sm"` | Control padding density while keeping a 44 px minimum height. |
| `value, defaultValue, onChange` | `string, string, function` | Controlled or uncontrolled selection. |
| `wrapperClassName` | `string` | Classes on the outer wrapper. |
| `…props` | `select attributes` | Standard HTML select props, `name`, `disabled`, `aria-invalid`, `className` and `ref`. |


### Toggle (`fold-toggle`)

A two-state paper button that turns over around its horizontal midline on an interruptible spring. Reduced motion cross-fades between faces over 180 ms.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-toggle.json
```

```tsx
"use client";

import { FoldToggle } from "@/components/ui/fold-toggle";

export default function Demo() {
  return (
    <FoldToggle variant="outline" defaultPressed>
      Deckle edge
    </FoldToggle>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `pressed, defaultPressed, onPressedChange` | `boolean, boolean, function` | Controlled or uncontrolled pressed state. |
| `variant` | `"default" \| "outline"` | Quiet or bordered paper face. |
| `size` | `"default" \| "sm" \| "lg"` | Size density, always at least 44 px tall. |
| `grain` | `number` | Paper fibre opacity, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `…props` | `button attributes` | Standard HTML button props, `disabled`, `className` and `ref`. |


### Button Group (`fold-button-group`)

Joins related buttons, labels and inputs along shared 1 px crease seams. Static layout container with horizontal or vertical orientation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-button-group.json
```

```tsx
"use client";

import { FoldButton } from "@/components/ui/fold-button";
import {
  FoldButtonGroup,
  FoldButtonGroupSeparator,
  FoldButtonGroupText,
} from "@/components/ui/fold-button-group";

export default function Demo() {
  return (
    <FoldButtonGroup aria-label="Sheet actions">
      <FoldButtonGroupText>Size</FoldButtonGroupText>
      <FoldButton size="sm" variant="secondary">A5</FoldButton>
      <FoldButtonGroupSeparator />
      <FoldButton size="sm" variant="ink">A4</FoldButton>
    </FoldButtonGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `orientation` | `"horizontal" \| "vertical"` | Direction along which children are joined. |
| `asChild` (`FoldButtonGroupText`) | `boolean` | Merges group text styling onto its single child element. |
| `orientation` (`FoldButtonGroupSeparator`) | `"horizontal" \| "vertical"` | Crease line orientation. Defaults to `"vertical"`. |
| `…props` | `div attributes` | `aria-label`, `className` and `ref`. |


### Input Group (`fold-input-group`)

A single square paper strip joining an input or textarea with prefix, suffix, header, footer or button addons along thin 1 px creases. Clicking an addon focuses its control.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-input-group.json
```

```tsx
"use client";

import {
  FoldInputGroup,
  FoldInputGroupAddon,
  FoldInputGroupButton,
  FoldInputGroupInput,
  FoldInputGroupText,
} from "@/components/ui/fold-input-group";

export default function Demo() {
  return (
    <FoldInputGroup className="max-w-sm">
      <FoldInputGroupAddon align="inline-start">
        <FoldInputGroupText>gsm</FoldInputGroupText>
      </FoldInputGroupAddon>
      <FoldInputGroupInput aria-label="Paper weight" placeholder="30" />
      <FoldInputGroupAddon align="inline-end">
        <FoldInputGroupButton variant="ink">Apply</FoldInputGroupButton>
      </FoldInputGroupAddon>
    </FoldInputGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `disabled` (`FoldInputGroup`) | `boolean` | Visually marks the group disabled. |
| `align` (`FoldInputGroupAddon`) | `"inline-start" \| "inline-end" \| "block-start" \| "block-end"` | Places the addon beside or above/below the control. |
| `variant` (`FoldInputGroupButton`) | `"ghost" \| "secondary" \| "ink" \| "primary"` | Action button colour inside the strip. |
| `size` (`FoldInputGroupButton`) | `"xs" \| "sm" \| "icon-xs" \| "icon-sm"` | Compact sizing while keeping a 44 px minimum hit area. |
| `…props` | `HTML attributes` | Native props, `className` and `ref` on every part. |


### Input OTP (`fold-input-otp`)

One-time code slots backed by a single real `<input>` for paste, autofill and keyboard editing. Each slot turns over to its reverse paper face as a digit lands, and folds back on delete. Reduced motion cross-fades over 180 ms.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-input-otp.json
```

```tsx
"use client";

import {
  FoldInputOTP,
  FoldInputOTPGroup,
  FoldInputOTPSeparator,
  FoldInputOTPSlot,
  REGEXP_ONLY_DIGITS,
} from "@/components/ui/fold-input-otp";

export default function Demo() {
  return (
    <FoldInputOTP maxLength={6} pattern={REGEXP_ONLY_DIGITS} aria-label="Dispatch code">
      <FoldInputOTPGroup>
        <FoldInputOTPSlot index={0} />
        <FoldInputOTPSlot index={1} />
        <FoldInputOTPSlot index={2} />
      </FoldInputOTPGroup>
      <FoldInputOTPSeparator />
      <FoldInputOTPGroup>
        <FoldInputOTPSlot index={3} />
        <FoldInputOTPSlot index={4} />
        <FoldInputOTPSlot index={5} />
      </FoldInputOTPGroup>
    </FoldInputOTP>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `maxLength` | `number` | Number of characters in the code. |
| `value, defaultValue, onChange` | `string, string, function` | Controlled or uncontrolled code string. |
| `onComplete` | `(value: string) => void` | Fires when the code reaches `maxLength`, and again when a full code changes to a different one. |
| `pattern` | `string \| RegExp` | Allowed character pattern (`REGEXP_ONLY_DIGITS`, `REGEXP_ONLY_CHARS`, `REGEXP_ONLY_DIGITS_AND_CHARS`). |
| `index` (`FoldInputOTPSlot`) | `number` | Zero-based slot position. |
| `grain, speed` | `number, number` | Paper fibre (0 to 1) and fold speed (0.25 to 4). |
| `…props` | `input attributes` | `name`, `disabled`, `autoComplete`, `aria-label`, `className` and `ref`. |


### Item (`fold-item`)

A static square paper slip for structured list rows, settings, or linked entries, with media, title, description, actions, header and footer slots.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-item.json
```

```tsx
"use client";

import {
  FoldItem,
  FoldItemActions,
  FoldItemContent,
  FoldItemDescription,
  FoldItemGroup,
  FoldItemTitle,
} from "@/components/ui/fold-item";

export default function Demo() {
  return (
    <FoldItemGroup>
      <FoldItem variant="outline">
        <FoldItemContent>
          <FoldItemTitle>Kozo 30 gsm</FoldItemTitle>
          <FoldItemDescription>Undyed mulberry, 50 by 70 cm.</FoldItemDescription>
        </FoldItemContent>
        <FoldItemActions>
          <span>In stock</span>
        </FoldItemActions>
      </FoldItem>
    </FoldItemGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` (`FoldItem`) | `"default" \| "outline" \| "muted"` | Paper backing and border style. |
| `size` (`FoldItem`) | `"default" \| "sm" \| "xs"` | Row padding density. |
| `asChild` (`FoldItem`) | `boolean` | Merges item props onto a single child such as `<a>` or `<button>`. |
| `variant` (`FoldItemMedia`) | `"default" \| "icon" \| "image"` | Square framing for icons or images. |
| `…props` | `HTML attributes` | Native props, `className` and `ref` on every part. |


### Form (`fold-form`)

A native `<form>` that composes Field, runs field and form validation on submit, unfolds red paper error slips beneath invalid controls and moves focus to the first invalid input.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json https://fold-ui.cedrake.dev/r/fold-form.json
```

```tsx
"use client";

import { FoldButton } from "@/components/ui/fold-button";
import { FoldForm, FoldFormField } from "@/components/ui/fold-form";

export default function Demo() {
  return (
    <FoldForm
      defaultValues={{ email: "" }}
      onValidSubmit={(values) => console.log(values)}
    >
      <FoldFormField
        name="email"
        label="Email"
        required="Enter an email."
        validate={(v) => (/^\S+@\S+\.\S+$/.test(v) ? undefined : "Enter a valid email.")}
      >
        {(field) => <input {...field} type="email" placeholder="name@example.com" />}
      </FoldFormField>
      <FoldButton type="submit" variant="ink">Send</FoldButton>
    </FoldForm>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `values, defaultValues, onValuesChange` | `Record<string, string>, Record<string, string>, function` | Controlled or uncontrolled form values. |
| `errors` | `Record<string, string \| undefined>` | Optional externally controlled error map. |
| `validate` | `(values) => errors` | Form-level validator run on submit. |
| `onValidSubmit, onInvalidSubmit` | `function` | Submit callbacks for valid and invalid submissions. |
| `name, label, required, validate, progress` (`FoldFormField`) | `string, ReactNode, boolean \| string, function, number \| function` | Field registration and FoldField composition. |
| `disabled, speed` | `boolean, number` | Disables all fields and sets slip fold speed. |
| `…props` | `form attributes` | Standard HTML form props, `className` and `ref`. |

### Avatar (`fold-avatar`)

A square cut-paper portrait with turned-back stock for initials, a corner status seal, and an overlapping group stack. Static paper with no animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-avatar.json
```

```tsx
"use client";

import {
  FoldAvatar,
  FoldAvatarBadge,
  FoldAvatarFallback,
  FoldAvatarGroup,
  FoldAvatarGroupCount,
  FoldAvatarImage,
} from "@/components/ui/fold-avatar";

export default function Demo() {
  return (
    <FoldAvatarGroup aria-label="Editors">
      <FoldAvatar>
        <FoldAvatarImage src="/portraits/kana.jpg" alt="Kana Mori" />
        <FoldAvatarFallback>KM</FoldAvatarFallback>
        <FoldAvatarBadge aria-label="Online" />
      </FoldAvatar>
      <FoldAvatar>
        <FoldAvatarFallback>RT</FoldAvatarFallback>
      </FoldAvatar>
      <FoldAvatarGroupCount>+4</FoldAvatarGroupCount>
    </FoldAvatarGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `size` | `"sm" \| "default" \| "lg"` | Size on `FoldAvatar`. |
| `grain` | `number` | Paper fibre on the fallback stock, 0 to 1. |
| `src, alt` | `string` | Image source and alt text on `FoldAvatarImage`. |
| `onLoadingStatusChange` | `(status) => void` | Fires as the image moves through loading, loaded, or error. |
| `delayMs` | `number` | Delay before showing `FoldAvatarFallback`. |
| `className` | `string` | Classes on any part. |

### Badge (`fold-badge`)

A cut-paper status or category slip. Static when used as text; when rendered as a link or button with `asChild`, a small corner dog-ear turns on hover or focus.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-badge.json
```

```tsx
"use client";

import { FoldBadge } from "@/components/ui/fold-badge";

export default function Demo() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FoldBadge>First run</FoldBadge>
      <FoldBadge variant="secondary">120 gsm</FoldBadge>
      <FoldBadge variant="outline">Deckle edge</FoldBadge>
      <FoldBadge variant="destructive">Out of stock</FoldBadge>
      <FoldBadge variant="outline" asChild>
        <a href="/specs">Spec sheet</a>
      </FoldBadge>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` | `"default" \| "secondary" \| "destructive" \| "outline" \| "ghost" \| "link"` | Paper stock and border style. |
| `asChild` | `boolean` | Merges props, class, and ref onto the child element. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `className` | `string` | Classes on the badge element. |

### Kbd (`fold-kbd`)

A cut-paper keycap rendered with semantic `<kbd>` and a crisp offset base edge. Static paper with no animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-kbd.json
```

```tsx
"use client";

import { FoldKbd, FoldKbdGroup } from "@/components/ui/fold-kbd";

export default function Demo() {
  return (
    <FoldKbdGroup>
      <FoldKbd>⌘</FoldKbd>
      <span aria-hidden="true">+</span>
      <FoldKbd>K</FoldKbd>
    </FoldKbdGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `grain` | `number` | Paper fibre on `FoldKbd`, 0 to 1. |
| `className` | `string` | Classes on `FoldKbd` or `FoldKbdGroup`. |

### Empty (`fold-empty`)

A blank cut-paper sheet for empty states, framed by a dashed crease border and a static turned corner. Static paper with no animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-empty.json
```

```tsx
"use client";

import {
  FoldEmpty,
  FoldEmptyContent,
  FoldEmptyDescription,
  FoldEmptyHeader,
  FoldEmptyMedia,
  FoldEmptyTitle,
} from "@/components/ui/fold-empty";

export default function Demo() {
  return (
    <FoldEmpty className="max-w-md">
      <FoldEmptyHeader>
        <FoldEmptyMedia variant="icon">[]</FoldEmptyMedia>
        <FoldEmptyTitle>No press proofs yet</FoldEmptyTitle>
        <FoldEmptyDescription>
          Start from a blank layout to compare stock weights.
        </FoldEmptyDescription>
      </FoldEmptyHeader>
      <FoldEmptyContent>
        <button type="button">New sheet</button>
      </FoldEmptyContent>
    </FoldEmpty>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `grain` | `number` | Paper fibre on `FoldEmpty`, 0 to 1. |
| `variant` | `"default" \| "icon"` | Frame style on `FoldEmptyMedia`. |
| `className` | `string` | Classes on any part. |

### Marker (`fold-marker`)

An inline log note, bordered status slip, or ruled separator line for transcripts and activity streams. Static paper with no looping animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-marker.json
```

```tsx
"use client";

import {
  FoldMarker,
  FoldMarkerContent,
  FoldMarkerIcon,
} from "@/components/ui/fold-marker";

export default function Demo() {
  return (
    <div className="grid gap-3">
      <FoldMarker>
        <FoldMarkerIcon>*</FoldMarkerIcon>
        <FoldMarkerContent>Switched branch</FoldMarkerContent>
      </FoldMarker>
      <FoldMarker variant="border">
        <FoldMarkerContent>Ink density checked</FoldMarkerContent>
      </FoldMarker>
      <FoldMarker variant="separator">
        <FoldMarkerContent>Second press run</FoldMarkerContent>
      </FoldMarker>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` | `"default" \| "border" \| "separator"` | Inline note, bordered paper slip, or centered ruled line. |
| `asChild` | `boolean` | Merges props, class, and ref onto the child element. |
| `grain` | `number` | Paper fibre on `variant="border"`, 0 to 1. |
| `className` | `string` | Classes on any part. |

### Collapsible (`fold-collapsible`)

A single expandable panel that hinges open along one paper crease. Neighbouring layout tracks the folding edge without scaling.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-collapsible.json
```

```tsx
"use client";

import {
  FoldCollapsible,
  FoldCollapsibleContent,
  FoldCollapsibleTrigger,
} from "@/components/ui/fold-collapsible";

export default function Demo() {
  return (
    <FoldCollapsible className="w-full max-w-sm border border-[var(--fold-rule-strong)]">
      <div className="flex items-center justify-between px-4 py-2">
        <span>Paper notes</span>
        <FoldCollapsibleTrigger className="px-3 py-1.5">Toggle</FoldCollapsibleTrigger>
      </div>
      <FoldCollapsibleContent className="border-t border-[var(--fold-rule)] bg-[var(--fold-back)] p-4">
        Store flat in a dark cabinet.
      </FoldCollapsibleContent>
    </FoldCollapsible>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, function` | Controlled or uncontrolled open state on `FoldCollapsible`. |
| `disabled` | `boolean` | Locks the trigger and prevents toggling. |
| `edge` | `"top" \| "bottom"` | Hinge crease edge. |
| `asChild` | `boolean` | Merges trigger props onto its child element. |
| `grain, speed` | `number, number` | Paper fibre (0 to 1) and fold speed (0.25 to 4). |
| `className` | `string` | Classes on any part. |

### Code Block (`fold-code-block`)

A cut-paper code sheet with header, non-selectable line numbers, diff lines, and a two-sided copy slip that turns over to confirm the copy.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-code-block.json
```

```tsx
"use client";

import {
  FoldCodeBlock,
  FoldCodeBlockActions,
  FoldCodeBlockContent,
  FoldCodeBlockCopyButton,
  FoldCodeBlockHeader,
  FoldCodeBlockTitle,
} from "@/components/ui/fold-code-block";

const CMD = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-button.json";

export default function Demo() {
  return (
    <FoldCodeBlock className="max-w-lg">
      <FoldCodeBlockHeader>
        <FoldCodeBlockTitle>Terminal</FoldCodeBlockTitle>
        <FoldCodeBlockActions>
          <FoldCodeBlockCopyButton value={CMD} />
        </FoldCodeBlockActions>
      </FoldCodeBlockHeader>
      <FoldCodeBlockContent>{CMD}</FoldCodeBlockContent>
    </FoldCodeBlock>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `value` | `string` | Text copied by `FoldCodeBlockCopyButton`. Defaults to content text. |
| `copied, defaultCopied, onCopiedChange` | `boolean, boolean, function` | Controlled or uncontrolled copied state. |
| `timeout, disabled, onCopy` | `number, boolean, function` | Reset delay (ms), lock state, and copy callback. |
| `showLineNumbers, wrap` | `boolean, boolean` | Show gutter numbers or wrap long lines on `FoldCodeBlockContent`. |
| `lineNumber, variant` | `number, "default" \| "added" \| "removed" \| "highlight"` | Line number and diff highlight on `FoldCodeBlockLine`. |
| `grain, speed` | `number, number` | Paper fibre (0 to 1) and fold speed (0.25 to 4). |
| `className` | `string` | Classes on any part. |

### Chart (`fold-chart`)

Folded-paper bars and a faceted SVG line ribbon drawn with no chart library. Series toggles fold bars and lines down to the baseline crease, arrow keys move across columns, and a real semantic data table stays available for screen readers.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-chart.json
```

```tsx
"use client";

import { FoldChart } from "@/components/ui/fold-chart";

const DATA = [
  { month: "Jan", sheets: 140, proofs: 92, target: 115 },
  { month: "Feb", sheets: 185, proofs: 124, target: 145 },
  { month: "Mar", sheets: 160, proofs: 138, target: 155 },
];

export default function Demo() {
  return (
    <FoldChart
      title="Monthly press runs"
      categoryKey="month"
      data={DATA}
      series={[
        { key: "sheets", label: "Sheets", type: "bar" },
        { key: "proofs", label: "Proofs", type: "bar" },
        { key: "target", label: "Target", type: "line" },
      ]}
    />
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `title, description` | `string, string` | Chart title (also table caption) and optional subtitle. |
| `data` | `Record<string, string \| number>[]` | Rows of chart values. |
| `series, config` | `FoldChartSeries[], FoldChartConfig` | Series keys, labels, `"bar" \| "line"` type, and optional colours. |
| `categoryKey, categoryLabel` | `string, string` | Datum key for x-axis labels and header for the screen-reader table. |
| `activeIndex, defaultActiveIndex, onActiveIndexChange` | `number, number, function` | Controlled or uncontrolled active column. |
| `hiddenSeries, defaultHiddenSeries, onHiddenSeriesChange` | `string[], string[], function` | Controlled or uncontrolled folded-down series keys. |
| `showLegend, formatValue, disabled` | `boolean, function, boolean` | Legend toggle bar, value formatter, and disabled state. |
| `grain, speed` | `number, number` | Paper fibre (0 to 1) and fold speed (0.25 to 4). |
| `className` | `string` | Classes on the `<figure>` root. |

### Direction (`fold-direction`)

Sets left-to-right or right-to-left reading order for a subtree via HTML `dir` and React context.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-direction.json
```

```tsx
"use client";

import { FoldDirection, useDirection } from "@/components/ui/fold-direction";

function Readout() {
  const dir = useDirection();
  return <p>Active direction: {dir}</p>;
}

export default function Demo() {
  return (
    <FoldDirection dir="rtl">
      <Readout />
    </FoldDirection>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `dir, direction` | `"ltr" \| "rtl"` | Controlled reading direction. |
| `defaultDir` | `"ltr" \| "rtl"` | Initial direction when uncontrolled. `"ltr"` by default. |
| `onDirChange` | `(dir: "ltr" \| "rtl") => void` | Called when the direction changes. |
| `disabled` | `boolean` | Blocks direction updates via context controls. |
| `className` | `string` | Classes on the outer element. |

### Separator (`fold-separator`)

A still paper crease line dividing content horizontally or vertically.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-separator.json
```

```tsx
"use client";

import { FoldSeparator } from "@/components/ui/fold-separator";

export default function Demo() {
  return (
    <div className="grid gap-3">
      <p>Kozo 30 gsm</p>
      <FoldSeparator decorative={false} label="Details" />
      <p>Long-fibred mulberry sheet.</p>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `orientation` | `"horizontal" \| "vertical"` | Axis of the crease. `"horizontal"` by default. |
| `decorative` | `boolean` | Uses `role="none"` when true, `role="separator"` when false. True by default. |
| `variant` | `"crease" \| "valley" \| "mountain"` | Crease ridge treatment. |
| `label` | `ReactNode` | Optional centred label resting on the crease. |
| `disabled` | `boolean` | Mutes the crease visually. |
| `className` | `string` | Classes on the outer element. |

### Aspect Ratio (`fold-aspect-ratio`)

A cut-paper frame that holds media or artwork at a fixed width-to-height ratio.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-aspect-ratio.json
```

```tsx
"use client";

import { FoldAspectRatio } from "@/components/ui/fold-aspect-ratio";

export default function Demo() {
  return (
    <FoldAspectRatio ratio={16 / 9} className="w-full max-w-md">
      <img src="/sheet.jpg" alt="Folded kozo sheet" />
    </FoldAspectRatio>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `ratio` | `number` | Width divided by height. `16 / 9` by default. |
| `framed` | `boolean` | Draws the paper frame border and surface. True by default. |
| `disabled` | `boolean` | Mutes the frame visually. |
| `className` | `string` | Classes on the outer element. |

### Skeleton (`fold-skeleton`)

A still creased placeholder sheet with no looping motion. When wrapping content, it unfolds once along its top crease when loading finishes.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-skeleton.json
```

```tsx
"use client";

import { FoldSkeleton } from "@/components/ui/fold-skeleton";

export default function Demo({ loading }: { loading: boolean }) {
  return (
    <FoldSkeleton loading={loading} label="Loading specimen">
      <p>Unbleached Mitsumata, 35 gsm.</p>
    </FoldSkeleton>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `loading` | `boolean` | Controlled loading state. Unfolds when false. |
| `defaultLoading` | `boolean` | Initial loading state when uncontrolled. True by default. |
| `label` | `string` | Status text read while loading. |
| `lines` | `number` | Crease ribs shown on the folded sheet. |
| `grain` | `number` | Paper fibre, 0 to 1. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `disabled` | `boolean` | Mutes the placeholder visually. |
| `className` | `string` | Classes on the outer element. |

### Spinner (`fold-spinner`)

A four-flap paper indicator that never loops. Each flap folds only when real progress or a new status arrives, next to a polite text status.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-spinner.json
```

```tsx
"use client";

import { FoldSpinner } from "@/components/ui/fold-spinner";

export default function Demo() {
  return <FoldSpinner step={2} steps={4} status="Scoring valley creases" />;
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `status` | `string` | Status text shown and announced via `role="status"`. |
| `value, max` | `number, number` | Continuous progress from `0` to `max` (`100` by default). |
| `step, steps` | `number, number` | Discrete step progress (`steps` is `4` by default). |
| `hideLabel` | `boolean` | Visually hides `status` while keeping it for screen readers. |
| `size` | `"sm" \| "md" \| "lg"` | Glyph size. `"md"` by default. |
| `speed` | `number` | Fold speed, 0.25 to 4. |
| `disabled` | `boolean` | Mutes the indicator visually. |
| `className` | `string` | Classes on the outer element. |

### Table (`fold-table`)

A ruled paper ledger table wrapped in a keyboard-scrollable container so wide tables stay inside narrow viewports.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-table.json
```

```tsx
"use client";

import {
  FoldTable,
  FoldTableBody,
  FoldTableCaption,
  FoldTableCell,
  FoldTableHead,
  FoldTableHeader,
  FoldTableRow,
} from "@/components/ui/fold-table";

export default function Demo() {
  return (
    <FoldTable label="Paper stock">
      <FoldTableCaption>Studio paper stock.</FoldTableCaption>
      <FoldTableHeader>
        <FoldTableRow>
          <FoldTableHead>Sheet</FoldTableHead>
          <FoldTableHead align="end">Weight</FoldTableHead>
        </FoldTableRow>
      </FoldTableHeader>
      <FoldTableBody>
        <FoldTableRow>
          <FoldTableCell>Kozo</FoldTableCell>
          <FoldTableCell align="end">30 gsm</FoldTableCell>
        </FoldTableRow>
      </FoldTableBody>
    </FoldTable>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Names the scrollable table region and enables keyboard scrolling. |
| `disabled` | `boolean` | Mutes the table visually (`FoldTable`, `FoldTableRow`). |
| `selected` | `boolean` | Highlights a row (`FoldTableRow`). |
| `align` | `"start" \| "center" \| "end"` | Logical column alignment that respects RTL (`FoldTableHead`, `FoldTableCell`). |
| `containerClassName` | `string` | Classes on the scroll wrapper (`FoldTable`). |
| `className` | `string` | Classes on the underlying table element. |

### Data Table (`fold-data-table`)

A paper ledger on TanStack Table with a text filter, sortable headers, row selection, a Columns menu and pagination. Previous and Next are buttons, the page flap is its one fold, and a wide table scrolls inside its own frame.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-data-table.json
```

```tsx
"use client";

import { createFoldColumnHelper, FoldDataTable } from "@/components/ui/fold-data-table";

type Stock = { code: string; paper: string; sheets: number };

const column = createFoldColumnHelper<Stock>();
const columns = column.columns([
  column.accessor("paper", { header: "Paper" }),
  column.accessor("sheets", { header: "Sheets", meta: { align: "end" } }),
]);

export default function Demo({ stock }: { stock: Stock[] }) {
  return (
    <FoldDataTable
      label="Paper stock"
      columns={columns}
      data={stock}
      getRowId={(row) => row.code}
      rowLabel={(row) => row.paper}
      filterColumn="paper"
      filterLabel="Filter papers"
    />
  );
}
```

Keep `columns` and `data` stable between renders (define them outside the component or memoise them).

| Prop | Type | What it does |
| --- | --- | --- |
| `label` | `string` | Accessible name of the table. |
| `columns` | `FoldDataTableColumn<TData>[]` | TanStack column definitions. `meta.align` aligns a column, `meta.label` names it in the Columns menu, `enableSorting` and `enableHiding` opt out. |
| `data` | `TData[]` | The rows. |
| `getRowId` | `(row, index) => string` | Stable row id, so selection follows the row. |
| `rowLabel` | `(row) => string` | Names a row for its checkbox. |
| `filterColumn` | `string` | Column id the text filter searches. Without it there is no filter. |
| `filterLabel` | `string` | Name and placeholder of the filter. |
| `pageSize` | `number` | Rows per page. Default 5. |
| `selectable` | `boolean` | Checkbox column and selected count. Default true. |
| `onSelectionChange` | `(rows) => void` | Receives the selected rows, including ones a filter hides. |
| `columnsLabel` | `string` | Text of the column visibility menu. Default "Columns". |
| `emptyText` | `ReactNode` | Shown when no row matches. |

### Typography (`fold-typography`)

Static paper type on the site fonts: Shippori Mincho for headings, Zen Kaku Gothic New for running text and M PLUS 1 Code for code, with system fallbacks. No state and no motion.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-typography.json
```

```tsx
import {
  FoldBlockquote,
  FoldH1,
  FoldInlineCode,
  FoldLead,
  FoldList,
  FoldP,
} from "@/components/ui/fold-typography";

export default function Demo() {
  return (
    <article>
      <FoldH1>A sheet, folded</FoldH1>
      <FoldLead>Notes on paper and creases.</FoldLead>
      <FoldP>
        Test one crease with <FoldInlineCode>30 gsm</FoldInlineCode> first.
      </FoldP>
      <FoldBlockquote>Score first, then fold.</FoldBlockquote>
      <FoldList>
        <li>Bone folder</li>
        <li>Steel rule</li>
      </FoldList>
    </article>
  );
}
```

| Component | Element |
| --- | --- |
| `FoldH1`, `FoldH2`, `FoldH3`, `FoldH4` | `h1` to `h4` |
| `FoldP`, `FoldLead`, `FoldMuted` | `p` |
| `FoldLarge` | `div` |
| `FoldSmall` | `small` |
| `FoldBlockquote` | `blockquote` |
| `FoldList` | `ul` |
| `FoldInlineCode` | `code` |

Every component takes the native props and `ref` of its element.

### Scroll Area (`fold-scroll-area`)

A scrollable paper viewport with custom crease scrollbars and folded edge lips that flatten at the boundaries.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-scroll-area.json
```

```tsx
"use client";

import { FoldScrollArea, FoldScrollBar } from "@/components/ui/fold-scroll-area";

export default function Demo() {
  return (
    <FoldScrollArea label="Fold notes" className="h-56 w-full max-w-sm">
      <div className="p-4">Long list of crease notes...</div>
      <FoldScrollBar orientation="vertical" />
    </FoldScrollArea>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `label` | `string` | Names the scrollable region for assistive technology. |
| `orientation` | `"vertical" \| "horizontal" \| "both"` | Scroll axes enabled. `"vertical"` by default. |
| `speed` | `number` | Edge-lip fold speed, 0.25 to 4. |
| `disabled` | `boolean` | Locks scrolling and disables scrollbar interaction. |
| `viewportClassName` | `string` | Classes on the inner scrollable viewport. |
| `onScrollPositionChange` | `function` | Called with `{ top, left, progressY, progressX }` on scroll. |
| `className` | `string` | Classes on the outer container. |

### Resizable (`fold-resizable`)

Split panels joined by a creased paper handle with 1:1 pointer dragging, WAI-ARIA window splitter keyboard controls, and RTL support.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-resizable.json
```

```tsx
"use client";

import {
  FoldResizable,
  FoldResizableHandle,
  FoldResizablePanel,
} from "@/components/ui/fold-resizable";

export default function Demo() {
  return (
    <FoldResizable defaultLayout={[45, 55]} className="h-44 w-full max-w-lg">
      <FoldResizablePanel minSize={20} className="p-4">Front face</FoldResizablePanel>
      <FoldResizableHandle label="Resize panels" />
      <FoldResizablePanel minSize={20} className="p-4">Reverse face</FoldResizablePanel>
    </FoldResizable>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `orientation, direction` | `"horizontal" \| "vertical"` | Axis along which panels sit. `"horizontal"` by default. |
| `layout, defaultLayout, onLayoutChange` | `number[], number[], function` | Controlled or uncontrolled panel percentages. |
| `minSize, maxSize, defaultSize` | `number` | Size bounds on each `FoldResizablePanel`. |
| `collapsible, collapsedSize` | `boolean, number` | Lets a panel collapse when dragged or toggled with Enter. |
| `withHandle, label` | `boolean, string` | Hinged seam tab and accessible label on `FoldResizableHandle`. |
| `speed` | `number` | Seam fold speed, 0.25 to 4. |
| `disabled` | `boolean` | Locks resizing on the group or a single handle. |
| `className` | `string` | Classes on the outer element. |

### Attachment (`fold-attachment`)

File and image attachments on cut paper. Upload progress folds along the bottom crease and errors hinge down on a separate slip.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-attachment.json
```

```tsx
"use client";

import {
  FoldAttachment,
  FoldAttachmentAction,
  FoldAttachmentActions,
  FoldAttachmentContent,
  FoldAttachmentDescription,
  FoldAttachmentMedia,
  FoldAttachmentTitle,
  FoldAttachmentTrigger,
} from "@/components/ui/fold-attachment";

export default function Demo() {
  return (
    <FoldAttachment status="error" error="Upload dropped.">
      <FoldAttachmentTrigger aria-label="Open report.pdf" onClick={() => {}} />
      <FoldAttachmentMedia variant="file">PDF</FoldAttachmentMedia>
      <FoldAttachmentContent>
        <FoldAttachmentTitle>report.pdf</FoldAttachmentTitle>
        <FoldAttachmentDescription>420 KB</FoldAttachmentDescription>
      </FoldAttachmentContent>
      <FoldAttachmentActions>
        <FoldAttachmentAction aria-label="Retry">Retry</FoldAttachmentAction>
      </FoldAttachmentActions>
    </FoldAttachment>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `orientation` | `"horizontal" \| "vertical"` | Row or stacked card layout. |
| `size` | `"sm" \| "md" \| "lg"` | Card padding and media size. |
| `status` | `"idle" \| "uploading" \| "processing" \| "error" \| "done"` | Current file state. |
| `progress` | `number` | Upload percentage (0 to 100) while uploading. |
| `error` | `ReactNode` | Hinges an error slip open below the card. |
| `disabled` | `boolean` | Disables the trigger and inline actions. |
| `tone` | `"surface" \| "stage" \| "ink" \| "accent" \| "cypress" \| "celadon"` | Paper surface colour. |
| `className` | `string` | Classes on the root element. |

### Bubble (`fold-bubble`)

Framed conversational surface on square cut paper with a sender-oriented corner mark. Static look with no animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-bubble.json
```

```tsx
"use client";

import {
  FoldBubble,
  FoldBubbleContent,
  FoldBubbleGroup,
  FoldBubbleReactions,
} from "@/components/ui/fold-bubble";

export default function Demo() {
  return (
    <FoldBubbleGroup side="end">
      <FoldBubble variant="primary">
        <FoldBubbleContent>Lock the trim size and send to press.</FoldBubbleContent>
        <FoldBubbleReactions>
          <span>Approved · 1</span>
        </FoldBubbleReactions>
      </FoldBubble>
    </FoldBubbleGroup>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `variant` | `"default" \| "primary" \| "secondary" \| "muted" \| "outline" \| "destructive" \| "ghost"` | Paper surface role. |
| `side` | `"start" \| "end"` | Sender side and corner mark orientation. |
| `tone` | `"surface" \| "stage" \| "ink" \| "accent" \| "cypress" \| "celadon"` | Explicit paper tone override. |
| `disabled` | `boolean` | Mutes the bubble and sets `aria-disabled`. |
| `className` | `string` | Classes on the bubble element. |

### Message (`fold-message`)

Single turn row in a conversation with a square avatar stamp, header, body, footer, and action toolbar. Static paper layout with no animation.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-message.json
```

```tsx
"use client";

import {
  FoldMessage,
  FoldMessageAvatar,
  FoldMessageContent,
  FoldMessageFooter,
  FoldMessageHeader,
} from "@/components/ui/fold-message";

export default function Demo() {
  return (
    <FoldMessage align="start">
      <FoldMessageAvatar fallback="ED" alt="Editor" />
      <FoldMessageContent>
        <FoldMessageHeader>
          <span>Editor</span>
          <time>14:05</time>
        </FoldMessageHeader>
        <p>3 mm outer bleed is set.</p>
        <FoldMessageFooter>Read</FoldMessageFooter>
      </FoldMessageContent>
    </FoldMessage>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `align` | `"start" \| "end"` | Side of the conversation row. |
| `disabled` | `boolean` | Mutes the row and sets `aria-disabled`. |
| `className` | `string` | Classes on the root `<article>` element. |

### Message Scroller (`fold-message-scroller`)

Chat scroll container that stays at the newest message as messages arrive or grow while streaming, stops auto-scrolling the moment the reader scrolls up, and hinges a jump-to-latest slip upright from the bottom crease.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-message-scroller.json
```

```tsx
"use client";

import {
  FoldMessageScroller,
  FoldMessageScrollerButton,
  FoldMessageScrollerContent,
  FoldMessageScrollerItem,
  FoldMessageScrollerViewport,
} from "@/components/ui/fold-message-scroller";

export default function Demo() {
  return (
    <FoldMessageScroller className="h-72">
      <FoldMessageScrollerViewport aria-label="Conversation">
        <FoldMessageScrollerContent>
          <FoldMessageScrollerItem messageId="m1">First turn</FoldMessageScrollerItem>
          <FoldMessageScrollerItem messageId="m2">Streaming reply</FoldMessageScrollerItem>
        </FoldMessageScrollerContent>
      </FoldMessageScrollerViewport>
      <FoldMessageScrollerButton>Latest</FoldMessageScrollerButton>
    </FoldMessageScroller>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `pinned` | `boolean` | Controlled stick-to-bottom state. |
| `defaultPinned` | `boolean` | Initial stickiness when uncontrolled. Defaults to `true`. |
| `onPinnedChange` | `(pinned: boolean) => void` | Called when the reader unpins or returns to the bottom. |
| `threshold` | `number` | Distance in pixels from the bottom treated as pinned. Defaults to `32`. |
| `disabled` | `boolean` | Disables the jump button and keyboard focus on the viewport. |
| `speed` | `number` | Fold speed for the jump button, 0.25 to 4. |
| `className` | `string` | Classes on the scroller root. |

### Questionnaire (`fold-questionnaire`)

Multi-step form on cut paper presenting one question at a time. Advancing or going back folds the active page over, and required-field errors hinge down on a paper slip.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-questionnaire.json
```

```tsx
"use client";

import {
  FoldQuestionnaire,
  FoldQuestionnaireChoice,
  FoldQuestionnaireChoices,
  FoldQuestionnaireError,
  FoldQuestionnaireItem,
  FoldQuestionnaireNext,
  FoldQuestionnairePrevious,
  FoldQuestionnaireProgress,
  FoldQuestionnaireSubmit,
  FoldQuestionnaireTitle,
} from "@/components/ui/fold-questionnaire";

export default function Demo() {
  return (
    <FoldQuestionnaire onComplete={(values) => console.log(values)}>
      <FoldQuestionnaireProgress />
      <FoldQuestionnaireItem name="stock" type="single" required>
        <FoldQuestionnaireTitle>Paper stock</FoldQuestionnaireTitle>
        <FoldQuestionnaireChoices>
          <FoldQuestionnaireChoice value="laid" shortcut="A">Cream laid</FoldQuestionnaireChoice>
          <FoldQuestionnaireChoice value="cotton" shortcut="B">Cotton wove</FoldQuestionnaireChoice>
        </FoldQuestionnaireChoices>
      </FoldQuestionnaireItem>
      <FoldQuestionnaireError />
      <div className="flex justify-between gap-2">
        <FoldQuestionnairePrevious />
        <FoldQuestionnaireNext />
        <FoldQuestionnaireSubmit />
      </div>
    </FoldQuestionnaire>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `step, defaultStep, onStepChange` | `number, number, (step: number) => void` | Controlled or uncontrolled zero-based step index. |
| `values, defaultValues, onValuesChange` | `Record<string, string \| string[]>` | Controlled or uncontrolled answers keyed by item `name`. |
| `onComplete` | `(values) => void` | Called with all answers when the last valid step is submitted. |
| `disabled` | `boolean` | Disables all choices, inputs, and navigation buttons. |
| `tone` | `"surface" \| "stage" \| "ink" \| "accent" \| "cypress" \| "celadon"` | Paper surface colour. |
| `speed` | `number` | Fold speed multiplier, 0.25 to 4. |
| `className` | `string` | Classes on the `<form>` element. |

### Trace (`fold-trace`)

Sequential record of steps, tool calls, and reasoning along a vertical crease rail. Collapsible entries hinge open on cut paper.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-trace.json
```

```tsx
"use client";

import {
  FoldTrace,
  FoldTraceCollapsible,
  FoldTraceCollapsibleContent,
  FoldTraceCollapsibleTrigger,
  FoldTraceIcon,
  FoldTraceLine,
  FoldTraceTitle,
} from "@/components/ui/fold-trace";

export default function Demo() {
  return (
    <FoldTrace aria-label="Run trace">
      <FoldTraceLine status="done">
        <FoldTraceIcon />
        <FoldTraceTitle>Read manifest</FoldTraceTitle>
      </FoldTraceLine>
      <FoldTraceCollapsible defaultOpen status="running">
        <FoldTraceCollapsibleTrigger>
          <FoldTraceIcon />
          <FoldTraceTitle>Inspect tool output</FoldTraceTitle>
        </FoldTraceCollapsibleTrigger>
        <FoldTraceCollapsibleContent>
          <p>Checked 32 pages with 3 mm outer bleed.</p>
        </FoldTraceCollapsibleContent>
      </FoldTraceCollapsible>
    </FoldTrace>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `status` | `"default" \| "running" \| "done" \| "error"` | Static paper node mark on a line or collapsible. |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, (open: boolean) => void` | Controlled or uncontrolled collapsible state. |
| `disabled` | `boolean` | Disables collapsible triggers inside the trace or entry. |
| `speed` | `number` | Hinge fold speed multiplier, 0.25 to 4. |
| `className` | `string` | Classes on the element. |

### Corner crease (`Crease mode="corner"`)

Turns one or more equal-leg right triangles 0 to 180 degrees about their 45 degree diagonal onto the sheet, tip pointing inward. The vacated corner shows whatever sits behind the sheet, while `children` remain live HTML on the body and are never duplicated into the turning corner. When four 50% corners lie flat over a square sheet, the fully covered body is hidden and marked `inert` and `aria-hidden` until the first frame of opening; a partly covered body stays reachable. Included in `fold-primitives`.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-primitives.json
```

```tsx
"use client";

import * as React from "react";
import { Crease, Sheet } from "@/lib/fold-ui/fold-primitives";

export default function Demo() {
  const [open, setOpen] = React.useState(true);
  return (
    <div className="grid justify-items-center gap-3">
      <button type="button" onClick={() => setOpen((v) => !v)}>
        {open ? "Fold corners" : "Open cloth"}
      </button>
      <Crease
        mode="corner"
        corner={["top-left", "top-right", "bottom-left", "bottom-right"]}
        size="50%"
        open={open}
        className="h-40 w-40"
      >
        <Sheet tone="surface" className="grid h-full w-full place-items-center border border-[var(--fold-rule-strong)] text-sm">
          Cloth square
        </Sheet>
      </Crease>
    </div>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `mode` | `"corner"` | Selects corner crease geometry on `<Crease>`. |
| `corner` | `"top-left" \| "top-right" \| "bottom-left" \| "bottom-right"` or array | Which corners fold inward. |
| `size` | `string \| number` | Equal leg length (CSS length or percentage of the shorter side, default `"25%"`, clamped to half the shorter side). |
| `open` | `boolean` | `true` lies flat, `false` folds the corners over. |
| `progress` | `number` | Optional direct progress override (`0` folded, `1` flat open). |
| `spring` | `Partial<SpringConfig>` | Optional spring override. |
| `speed` | `number` | Fold speed multiplier, 0.25 to 4. |
| `creaseOpacity` | `number` | Peak crease shade opacity during the turn. |
| `onSettle` | `(progress: number) => void` | Called when the spring settles at rest. |
| `className` | `string` | Classes on the corner crease container. |

### Wrap (`fold-wrap`)

A base with four two-sided flaps that turn in order from flat outside (`--fold-back`) to closed over the base, driven by one continuous progress so flaps never cross. An optional seal settles at the centre after the last flap closes and leaves before the first lifts.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-wrap.json
```

```tsx
"use client";

import * as React from "react";
import { FoldWrap } from "@/components/ui/fold-wrap";

export default function Demo() {
  const [open, setOpen] = React.useState(false);
  return (
    <FoldWrap
      open={open}
      onOpenChange={setOpen}
      trigger={<button type="button">{open ? "Wrap up" : "Unwrap"}</button>}
      seal={<span>Seal</span>}
    >
      <div className="p-4">
        <p>Kozo sheet, 30 gsm.</p>
      </div>
    </FoldWrap>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `open, defaultOpen, onOpenChange` | `boolean, boolean, (open: boolean) => void` | Controlled or uncontrolled unwrapped state. |
| `trigger` | `ReactNode` | Keyboard control receiving `aria-expanded`, `aria-controls`, and focus on close. |
| `order` | `readonly ("left" \| "right" \| "bottom" \| "top")[]` | Closing sequence; opening reverses it. Defaults to `["left", "right", "bottom", "top"]`. |
| `reach` | `number` | Fraction of the base each flap covers, 0.25 to 1. Defaults to `0.6`. |
| `seal` | `ReactNode` | Optional centre mark shown only while all four flaps lie closed. |
| `tone` | `SheetTone` | Paper colour tone for the base and outer flap faces. |
| `grain` | `number` | Paper fibre grain opacity, 0 to 1. |
| `speed` | `number` | Fold speed multiplier, 0.25 to 4. |
| `className` | `string` | Classes on the root wrapper. |

### Box (`fold-box`)

A shallow paper box with a two-sided lid (`lid` outside, `lidInside` inside) driven by one continuous progress from `"open"` (`-1`) through `"closed"` (`0`) to `"off"` (`1`). Opening turns the lid 180 degrees on its hinge; taking it off lifts it above the box walls with `translateZ`, moves it aside, and sets it down separated by a gap with its outside still facing up.

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-box.json
```

```tsx
"use client";

import * as React from "react";
import { FoldBox, type FoldBoxLidState } from "@/components/ui/fold-box";

export default function Demo() {
  const [lidState, setLidState] = React.useState<FoldBoxLidState>("closed");
  return (
    <FoldBox
      lidState={lidState}
      onLidStateChange={setLidState}
      hinge="top"
      depth={24}
      trigger={
        <button type="button">
          {lidState === "closed" ? "Open lid" : "Close lid"}
        </button>
      }
      lid={<div className="p-4">Sample box</div>}
      lidInside={<div className="p-4">Keep flat and dry</div>}
    >
      <div className="p-4">Kozo, gampi and mitsumata sheets.</div>
    </FoldBox>
  );
}
```

| Prop | Type | What it does |
| :--- | :--- | :--- |
| `lidState, defaultLidState, onLidStateChange` | `"closed" \| "open" \| "off"` | Controlled or uncontrolled lid resting state. |
| `lid` | `ReactNode` | Outside face of the lid. |
| `lidInside` | `ReactNode` | Inside face of the lid, shown when `lidState="open"`. |
| `hinge` | `"top" \| "bottom" \| "left" \| "right"` | Hinge edge and resting side for the lid. Defaults to `"top"`. |
| `depth` | `number` | Wall depth in pixels cleared before sideways lift-off travel. Defaults to `24`. |
| `trigger` | `ReactNode` | Keyboard control receiving `aria-expanded`, `aria-controls`, and focus on close. |
| `tone` | `SheetTone` | Paper colour tone for the box floor and lid outside. |
| `grain` | `number` | Paper fibre grain opacity, 0 to 1. |
| `speed` | `number` | Fold speed multiplier, 0.25 to 4. |
| `className` | `string` | Classes on the root wrapper. |
