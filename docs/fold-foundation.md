# Fold Foundation: Installable Folding Primitives and Components

*Live documentation at `/sdk` · Full example page at `/concept` · Registry source in `registry/fold-ui/`*

Most web component libraries treat the interface as nested boxes that appear, slide, or fade. Fold Foundation starts from a different physical contract: **content lives on two-sided sheets of paper connected by creases**. Surfaces unfold into view, turn over to expose their reverse side, or pleat shut while conserving physical length.

Plain building blocks and all seventeen components use pure CSS 3D transforms and **never import the origami solver or canvas engine**. Only `origami-figure` depends on `origami-sdk`.

---

## 1. Architecture and Source Layout

| Layer | Source path | Registry item | Depends on origami solver? |
| :--- | :--- | :--- | :--- |
| Shared spring, drag, scroll & scroll-lock driver | `registry/fold-ui/lib/fold-ui/fold-motion.ts` | `fold-primitives` | No (uses only self-contained `origami/scroll.ts`) |
| Portable paper tokens & `@layer components` CSS | `registry/fold-ui/lib/fold-ui/fold-foundation.css` | `fold-primitives` (inlined via `registry.json` `cssVars` & `css`) | No |
| Core building blocks (`Sheet`, `Crease`, `Face`) | `registry/fold-ui/lib/fold-ui/fold-primitives.tsx` | `fold-primitives` | No |
| Seventeen plain components (one file per component) | `registry/fold-ui/fold-*/fold-*.tsx` | `fold-button`, `fold-nav`, `fold-card`, `fold-dialog`, `fold-accordion`, `fold-tabs`, `fold-menu`, `fold-field`, `fold-section` | No |
| Complete plain bundle (primitives + all 17 components) | All plain items above | `fold-foundation` | No |
| Uncut-sheet canvas figure | `registry/fold-ui/origami-figure/origami-figure.tsx` | `origami-figure` | Yes (`origami-sdk`) |

Install the full plain bundle or any individual item with the shadcn CLI:

```sh
# All plain building blocks and seventeen components (zero origami solver files)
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
2. **`<Crease mode="hinge" | "turn">`** (`fold-primitives.tsx`): The geometric joint.
   - `mode="hinge"` folds a single panel along `top | bottom | left | right` using perspective foreshortening (`angleForLength` from `paper.ts`) so surrounding layout moves with the folded edge without 2D `scale()` distortion, and adds angle-driven crease shading (`shade`).
   - `mode="turn"` rotates a two-sided leaf from `0 deg` to `180 deg` around `x` or `y`, swapping active faces at `90 deg` with mid-turn shadow sheen.
3. **`<Face side="front" | "back">`** (`fold-primitives.tsx`): One side of a turning `<Crease>`. Holds live interactive HTML and toggles `inert` and `aria-hidden` as it passes `90 deg`.
4. **`useFoldMotion`** (`fold-motion.ts`): One interruptible spring-and-gesture driver shared across every fold. Writes directly to DOM refs at 60 fps (zero React re-renders per frame) and accepts discrete targets (`to`), 1:1 pointer dragging with 6 px directional hysteresis and momentum projection (`bindDrag`), or scroll position (`bindScroll`). Also exports `useReducedMotion`, `useBodyScrollLock`, `useOverlayTop`, and `readCssSpeed`.
5. **`<OrigamiFigure>`** (`origami-figure/origami-figure.tsx`): Optional canvas bridge to `createOrigami`, inheriting `<Sheet>` colours, lighting, and grain, and rendering an inline SVG fallback until the background solver finishes.

---

## 3. The Plain Components

Each component maps an interface state to a physical paper state and lives in its own registry item under `registry/fold-ui/<slug>/<slug>.tsx`:

| Component | Registry slug | Built from | What the fold means | Controlled & uncontrolled |
| :--- | :--- | :--- | :--- | :--- |
| `FoldButton` | `fold-button` | Styled `Sheet` corner | Hover/focus turns a small dog-ear revealing the paper's reverse colour | `variant`, `size` (`lg` / `md` / `sm`; `sm` keeps a 44 px target), any native button attribute |
| `FoldNav` | `fold-nav` | `Sheet` + `Crease(hinge)` | Masthead crease; desktop sheet index and mobile drawer unfold below the bar | `drawerOpen`, `mobileOpen`, `defaultDrawerOpen`, `defaultMobileOpen`, `utility`, `action`, `sticky`, `brandHref`, `subtitle`, `drawerTone`, `mobileTone`, `speed`, `drawerClassName`, `containerClassName`, `className` |
| `FoldCard` | `fold-card` | `Crease(turn)` + 2 `Face`s + `Sheet` | Front = primary plan; back = secondary notes/specs on contrasting stock | `title` (required), `flipped`, `defaultFlipped`, `onFlippedChange`, `size` (`md` / `lg`), `axis`, `draggable`, `frontTone`, `backTone`, `frontActionLabel`, `backActionLabel`, `frontHint`, `backHint`, `grain`, `speed`, `className`. Focus inside the card follows the turn to the other face's button. |
| `FoldDialog` | `fold-dialog` | `Crease(hinge)` + `Sheet` | A folded folio opening over a dimmed surface; drag up to dismiss | `open`, `defaultOpen`, `onOpenChange`, `trigger`, `title`, `kicker`, `tone`, `grain`, `speed`, `closeLabel`, `footerHint`, `className`. Portaled to `document.body` after mount; tokens set on a non-root ancestor are not inherited. |
| `FoldAccordion` | `fold-accordion` | `Sheet` + N `Crease(hinge)` | Concertina pleats expanding and collapsing sequentially along one sheet | `openIds`, `defaultOpenId`, `defaultOpenIds`, `onOpenIdsChange`, `allowMultiple`, `variant` (`default` / `timetable`), `tone`, `grain`, `speed`, `className` |
| `FoldTabs` | `fold-tabs` | Index strip + `Crease(hinge)` | Selecting an index tab unfolds its corresponding leaf | `value`, `defaultValue` (alias `defaultTab`), `onValueChange`, `variant` (`default` / `leporello`), `tone`, `grain`, `speed`, `className`. A value matching no item falls back to the first item. |
| `FoldMenu` | `fold-menu` | Trigger + `Crease(hinge)` + `Sheet` | Short action slip hinged immediately beneath its trigger | `open`, `defaultOpen`, `onOpenChange`, `align`, `variant`, `tone`, `grain`, `speed`, `panelClassName`, `className`. Joins the overlay stack, so Escape closes the top overlay only. |
| `FoldField` | `fold-field` | Native control + `Crease(hinge)` | Validation error unfolds as a contrasting slip beneath the baseline | Render prop receives `id`, `aria-invalid`, `aria-describedby`, `required`; plus `error`, `hint`, `required`, `speed`, `className` |
| `FoldSection` | `fold-section` | `useFoldMotion(bindScroll)` | Folio settles from an entry tilt down to flat `0 deg` on scroll | `maxAngle` (8), `onAngleChange`, `speed`, `id`, `ariaLabelledBy`, `className` |
| `FoldTooltip` | `fold-tooltip` | Hinged tab | A short note folds up beside its word | `content`, `children` (one focusable element), `grain`, `speed`, `className`. Opens on hover and focus, Escape dismisses, linked by `aria-describedby`. |
| `FoldSelect` | `fold-select` | Trigger + hinged panels | The list unfolds above and below the choice | `label`, `options`, `value`, `defaultValue`, `onValueChange`, `placeholder`, `name`, `disabled`. Arrows, Home, End, type-ahead, Enter, Escape. |
| `FoldCheckbox` | `fold-checkbox` | Native checkbox + two faces | The square turns over corner to corner | `checked`, `defaultChecked`, `onCheckedChange`, `label`, any input attribute |
| `FoldSwitch` | `fold-switch` | Native input with `role="switch"` + flap | One flap turns from the plain side to the coloured side | `checked`, `defaultChecked`, `onCheckedChange`, `label`, any input attribute |
| `FoldNumber` | `fold-number` | Buttons + folding page | Half the page folds down to the next number | `label`, `value`, `defaultValue`, `onValueChange`, `min`, `max`, `step`, `name`, `disabled` |
| `FoldCalendar` | `fold-calendar` | Date grid + folding month | Months lift like pages on a wall calendar | `value`, `defaultValue`, `onValueChange`, `min`, `max`, `today`, `locale`, `weekStartsOn`. Arrows, Page Up/Down, Home, End. |
| `FoldToast` | `fold-toast` | Polite live region + slip | A slip folds up from the edge and offers undo | `open`, `defaultOpen`, `onOpenChange`, `onUndo`, `undoLabel`, `duration`. The timer pauses on hover and focus. |
| `FoldProgress` | `fold-progress` | `role="progressbar"` strip | Parts turn over one at a time | `label`, `value`, `max`, `parts`, `showValue` |

---

## 4. Theming and Portable CSS Variables

Installing any plain item adds the required tokens and component rules to the project's stylesheet via `registry.json` (`cssVars` for hex colours and `css` for theme-aware fallbacks and `@layer components`). No manual stylesheet import is required in consumer apps.

Override appearance globally, per section, or per `<Sheet>` using props or CSS custom properties:

| CSS variable | Default (light / dark) | Purpose |
| :--- | :--- | :--- |
| `--fold-face` | `#a62c37` / `#d85a47` | Paper front colour |
| `--fold-back` | `#a5c8d1` / `#86aba2` | Reverse face and turned dog-ear colour |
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

Measured headless on `/concept` (Chromium 1440x900, Next.js production build, Apple Silicon):

| Mechanism | Example on `/concept` | Compile / Setup | Facets | Frame Time (Mean / P95 / Max) | Frames > 20 ms |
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
import { Sheet, Crease, Face } from "@/components/fold-ui/lib/fold-ui/fold-primitives";
import { FoldCard } from "@/components/fold-ui/fold-card/fold-card";
import { FoldDialog } from "@/components/fold-ui/fold-dialog/fold-dialog";
import { OrigamiFigure } from "@/components/fold-ui/origami-figure/origami-figure";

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
