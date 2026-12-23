# Folding as a Foundation for Web Components

*Draft architecture note · Proof of concept at `/concept` (`app/concept/fold/`)*

Most web component libraries treat the interface as nested boxes that appear, slide, or fade. A folding library starts from a different physical contract: **content lives on two-sided sheets of paper connected by creases**. Nothing teleports in from nowhere—surfaces unfold into view, turn over to expose their reverse side, or pleat shut while conserving physical length.

---

## 1. The Five Primitives

Everything in `app/concept/fold/` composes from five primitives:

1. **`<Sheet>`** — Paper material context. Declares the two-sided surface tokens (`face`, `back`, `grain`, `light`, `perspective`, and Wada-inspired surface tones) inherited by both DOM folds and canvas origami figures beneath it.
2. **`<Crease mode="hinge" | "turn">`** — The geometric joint.
   - `mode="hinge"` folds a single panel along `top | bottom | left | right` using exact perspective foreshortening (`angleForLength` from `paper.ts`) so surrounding layout moves cleanly with the folded edge—zero gaps, zero 2D `scale()` distortion, and angle-driven crease shading (`shade`).
   - `mode="turn"` rotates a two-sided leaf `0° → 180°` around `x` or `y`, swapping active faces at `90°` with mid-turn shadow sheen.
3. **`<Face side="front" | "back">`** — One side of a turning `<Crease>`. Holds live interactive HTML and automatically toggles `inert` and `aria-hidden` as it passes `90°`.
4. **`useFoldMotion` (FoldDriver)** — One interruptible spring-and-gesture driver (`motion.ts`) shared across every fold. Writes directly to DOM refs at 60 fps (zero React re-renders per frame) and accepts three inputs: discrete state (`to`), 1:1 pointer dragging with 6 px directional lock, velocity sampling, and Apple momentum projection (`bindDrag`), or scroll position (`bindScroll`).
5. **`<OrigamiFigure>`** — The escape hatch to `createOrigami`, projecting one uncut multi-facet sheet on `<canvas>` while inheriting `<Sheet>` colours, lighting, and grain, and rendering an inline SVG fallback until the background solver finishes.

---

## 2. How Ordinary Components Follow

A fold must carry semantic meaning—not decoration. Every component in `app/concept/fold/components.tsx` maps an interface state to a physical paper state:

| Component | Built from | What the fold means | Input modes |
| :--- | :--- | :--- | :--- |
| `FoldNav` | `Sheet` + `Crease(hinge)` | Masthead crease; desktop Sheet Index & mobile menu unfold below the bar | Click, drag shut, `Escape` |
| `FoldButton` | Styled `Sheet` corner | Hover/focus turns a small dog-ear revealing the paper's reverse colour | Pointer, keyboard |
| `FoldCard` | `Crease(turn)` + 2 `Face`s + `Sheet` | Front = primary plan; back = secondary notes/metadata on contrasting stock | 1:1 horizontal drag, click, keyboard |
| `FoldDialog` | `Crease(hinge)` + `Sheet` | A folded folio/letter opening over a dimmed table | Click, drag upward to shut, `Tab` trap, `Escape` |
| `FoldAccordion` | `Sheet` + N `Crease(hinge)` | Concertina pleats expanding/collapsing sequentially along one sheet | Click, `ArrowUp/Down`, `Home/End` |
| `FoldTabs` | Index strip + `Crease(hinge)` | Selecting an index tab calmly unfolds its corresponding leaf | Click, `ArrowLeft/Right`, `Home/End` |
| `FoldMenu` | Trigger + `Crease(hinge)` + `Sheet` | Short action slip hinged immediately beneath its trigger | Click, `ArrowDown/Up`, `Enter`, `Escape` |
| `FoldField` | Native control + `Crease(hinge)` | Validation error unfolds as a vermilion slip beneath the input baseline | Blur/submit, `aria-describedby` + `aria-live` |
| `FoldSection` | `useFoldMotion(bindScroll)` | Folio settles from a slight `8°` entry tilt down to flat `0°` on scroll | Scroll |

---

## 3. Real HTML on Folding Paper

A folding primitive only works as a web foundation if ordinary browser ergonomics remain intact:

- **Text selection & crisp rendering**: The instant a `Crease` or `FoldSection` settles flat (`progress >= 0.9999`), it strips `transform` and `will-change` completely. Static reading surfaces have zero GPU layer blur and native text selection.
- **Focus & screen readers**: Closed hinges and turned-away `<Face>` panels receive both `inert` and `aria-hidden="true"` (swapping cleanly at `90°` on turning cards), preventing hidden links from trapping Tab focus. When a hinge opens, `visibility` clears synchronously in `useLayoutEffect` so keyboard focus can immediately move inside menus and dialogs.
- **Interruptibility & pointer gestures**: Because `useFoldMotion` runs on a continuous spring (`createSpring`), clicking or grabbing mid-animation cancels the current flight and inherits position/velocity with zero jump. Dragging ignores interactive child elements (`a, button, input, select, textarea`) and uses 6 px axis hysteresis so vertical page scrolling never fights horizontal card flips.
- **Reduced motion**: Under `prefers-reduced-motion: reduce`, hinges skip 3D rotation (`data-fold-angle="0"`) and fade cleanly over `180 ms`; turning leaves drop `rotateY/X` and cross-fade their two `<Face>` layers.
- **Resizing**: `HingeCrease` observes its inner content via `ResizeObserver`, updating `fullSize` without restarting or snapping the active spring.
- **Without JavaScript**: Every component renders semantic HTML (`<header>`, `<nav>`, `<button>`, `<form>`, `<section>`, `<svg>` fallback inside `<OrigamiFigure>`). Server-rendered open states (such as default open tabs, accordion rows, and forms) stay readable and submittable without client hydration; closed disclosure hinges should use native `<details>` or CSS-only fallbacks if zero-JS disclosure is required.

---

## 4. Origami Engine vs. Plain CSS 3D Folds (Measured)

Both belong in the foundation, but they solve different problems. Measured headless on `/concept` (Chromium 1440×900, Next.js production build, Apple Silicon):

| Mechanism | Example on `/concept` | Compile / Setup | Facets | Frame Time (Mean / P95 / Max) | Frames > 20 ms |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **CSS 3D `Crease(hinge)`** | `FoldAccordion` pleat (33 frames) | `0 ms` | 1 DOM plane | `15.89 / 16.80 / 16.80 ms` | `0` |
| **CSS 3D `Crease(turn)`** | `FoldCard` 1:1 drag flip (62 frames) | `0 ms` | 2 DOM faces | `16.21 / 16.70 / 16.80 ms` | `0` |
| **Origami Engine (1 target)** | Hero `Compass Rose` fold (59 frames) | `299 ms` | `459` | `16.40 / 16.80 / 16.80 ms` | `0` |
| **Origami Engine (4-stage chain)** | Scroll track `square→ridge→pavilion→compass` (325 frames) | `796 ms` | `2,209` | `16.59 / 16.80 / 16.80 ms` | `0` |
| **Origami Engine (complex SVGs)** | `tests/origami-table.test.mjs` (`letter-a` / `meta` / `apple`) | `1,231–5,494 ms` | 1,000+ | *(solver-bound startup)* | — |

**Rule of thumb**:
- Use **CSS 3D `<Crease>`** for 95% of web UI—every control that carries real text, inputs, links, or responsive layout. Startup is `0 ms`, DOM stays selectable and accessible, and 60 fps is effortless.
- Use **`<OrigamiFigure>`** for focal visual moments where true uncut-sheet topology matters (hero emblems, scroll-linked editorial transformations, product metaphors), keeping SVG targets to simple single-contour silhouettes (5–12 vertices) so worker compile stays under ~300–800 ms.

---

## 5. Developer API

```tsx
import { Sheet, Crease, Face, FoldCard, FoldAccordion, OrigamiFigure } from "@/app/concept/fold";

export function SpecimenBlock({ flipped, onFlip, compassSvg }: Props) {
  return (
    <Sheet face="#b83b2a" back="#a8c2b9" grain={0.5}>
      {/* True uncut-sheet canvas figure inheriting Sheet paper colours */}
      <OrigamiFigure targets={compassSvg} surface="table" autoplay label="Compass rose" />

      {/* Two-sided interactive DOM card with 1:1 pointer drag & inert handoff */}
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

## 6. Where This Idea Does NOT Work (Be Blunt)

- **Live HTML cannot fold across arbitrary origami creases.** `createOrigami` renders 3D polygons on a 2D `<canvas>`; it cannot host clickable buttons, selectable paragraphs, or form fields on its facets. Bridging arbitrary multi-crease folds to real DOM would require slicing elements into duplicated clipped subtrees—fragile for layout, text wrapping, and screen readers.
- **High-frequency utility UI hates physical animation.** Data grids, financial ledgers, IDE sidebars, command palettes, rich text editors, and rapid-fire filter bars suffer if every state change swings through 3D space. Folding adds visual weight; repeated 40 times a minute, weight becomes friction.
- **CSS `preserve-3d` fights modern CSS layout.** Any `overflow: hidden`, `overflow: auto`, `clip-path`, `opacity < 1`, or `filter` on an intermediate ancestor flattens `transform-style: preserve-3d`. Deeply nested multi-fold containers (a folding card inside a scrolling sticky panel inside a folding drawer) break subtly across browsers.
- **Engine gaps observed during this prototype**:
  1. `solver.ts` queues worker jobs strictly one-at-a-time—mounting two `<OrigamiFigure>` instances on one page serialized their compiles (`~1.0 s` combined readiness), and complex curved SVGs take `1–5.5 s`.
  2. `OrigamiOptions.scroll` binds directly to scroll events without `requestAnimationFrame` coalescing.
  3. `createOrigami` exposes no compile-duration telemetry or built-in non-canvas SSR placeholder; `<OrigamiFigure>` had to wrap both manually.

Folding works best as a **disciplined layout and disclosure grammar**—CSS 3D single hinges and two-sided turns for everyday UI, paired sparingly with the uncut-sheet canvas engine for signature moments—not as a universal replacement for flat boxes.
