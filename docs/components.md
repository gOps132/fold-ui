# Components

Every item in [`registry.json`](../registry.json) is copied into your project by the shadcn CLI. Plain components use CSS 3D transforms and never pull in the origami canvas solver.

## Installing

You need a React 19 and Tailwind CSS project set up with [shadcn/ui](https://ui.shadcn.com) (`components.json`). The registry installs runtime packages where an item needs them: `react-dom` and `lucide-react` for some components, `clipper2-ts` and `earcut` for origami items. The automated browser tests run in Chromium (Playwright).

```bash
# everything
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json
# one item
npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-drawer.json
```

To install by name, add the registry to `components.json`:

```json
{
  "registries": {
    "@fold-ui": "https://fold-ui.cedrake.dev/r/{name}.json"
  }
}
```

```bash
npx shadcn@latest add @fold-ui/fold-button
```

The canvas engine and the `<fold-origami>` element work without React: see the [Origami SDK](origami-sdk.md). Theming is covered in [Theming and Portable CSS Variables](fold-foundation.md#4-theming-and-portable-css-variables), and keyboard, focus and reduced motion behaviour in [Real HTML, Accessibility, and Lifecycle Guarantees](fold-foundation.md#5-real-html-accessibility-and-lifecycle-guarantees).

## Catalogue

### Bundles and primitives

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-ui` | Full bundle: every UI component, scroll fold, origami component, and the SDK. | [Docs](fold-foundation.md#1-architecture-and-source-layout) |
| `fold-foundation` | Plain CSS 3D bundle: primitives plus all 72 plain components, zero origami solver files. | [Docs](fold-foundation.md#1-architecture-and-source-layout) |
| `fold-primitives` | Core building blocks (`Sheet`, `Crease`, `Face`, `useFoldMotion`) and portable CSS tokens. | [Docs](fold-foundation.md#2-the-primitives) |
| `origami-sdk` | Framework-free `createOrigami` API and `<fold-origami>` custom element. | [Docs](origami-sdk.md) |

### Actions

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-button` | Cut-paper button whose corner peels back on hover and focus to show the reverse face. | [Docs](fold-foundation.md#button-fold-button) |
| `fold-menu` | Hinged paper action menu with keyboard navigation, outside-click dismissal, and overlay stacking. | [Docs](fold-foundation.md#menu-fold-menu) |
| `fold-tooltip` | Short label that unfolds above or below its control on hover and focus. | [Docs](fold-foundation.md#tooltip-fold-tooltip) |
| `fold-button-group` | A static paper container that joins related buttons, labels, and inputs along shared 1 px crease seams. | [Docs](fold-foundation.md#button-group-fold-button-group) |
| `fold-toggle` | A two-state paper toggle button that flips its two-sided sheet on an interruptible spring. | [Docs](fold-foundation.md#toggle-fold-toggle) |
| `fold-toggle-group` | A ruled strip of two-state paper tiles that turn over onto their ink face when pressed. | [Docs](fold-foundation.md#toggle-group-fold-toggle-group) |
| `fold-context-menu` | A right-click and Shift+F10 context menu that unfolds as cascading paper leaves, with checkboxes, radio groups, and submenus. | [Docs](fold-foundation.md#context-menu-fold-context-menu) |
| `fold-menubar` | Horizontal application menubar whose menus unfold beneath each trigger as cascading paper leaves. | [Docs](fold-foundation.md#menubar-fold-menubar) |
| `fold-navigation-menu` | Horizontal site navigation bar whose content panels unfold as a two-sided hinged paper sheet. | [Docs](fold-foundation.md#navigation-menu-fold-navigation-menu) |
| `fold-command` | Searchable command menu with a two-leaf unfolding modal palette. | [Docs](fold-foundation.md#command-fold-command) |
| `fold-breadcrumb` | Paper trail showing the current path, with an optional ellipsis button that unfolds collapsed ancestors as cascading paper leaves. | [Docs](fold-foundation.md#breadcrumb-fold-breadcrumb) |
| `fold-pagination` | Ruled page navigation tiles whose active page turns onto its ink face. | [Docs](fold-foundation.md#pagination-fold-pagination) |

### Forms

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-field` | Form field wrapper whose validation error unfolds as a slip beneath the input seam. | [Docs](fold-foundation.md#field-fold-field) |
| `fold-select` | Listbox whose chosen row stays on the button while the remaining options hinge away. | [Docs](fold-foundation.md#select-fold-select) |
| `fold-checkbox` | Native checkbox whose four paper corners fold inward to mark selection. | [Docs](fold-foundation.md#checkbox-fold-checkbox) |
| `fold-switch` | Native switch rendered as a single two-sided paper flap that turns over. | [Docs](fold-foundation.md#switch-fold-switch) |
| `fold-number` | Number input with step controls where the new value folds down over the old one. | [Docs](fold-foundation.md#number-fold-number) |
| `fold-calendar` | Date grid where moving between months lifts and folds the page over. | [Docs](fold-foundation.md#calendar-fold-calendar) |
| `fold-form` | A native form that composes FoldField, validates fields on submit, unfolds red paper error slips beneath invalid controls, and focuses the first invalid input. | [Docs](fold-foundation.md#form-fold-form) |
| `fold-label` | A static paper label for form controls with square alignment and an optional required mark. | [Docs](fold-foundation.md#label-fold-label) |
| `fold-input` | A plain paper text input without a label wrapper, with square corners and a 44 px minimum height. | [Docs](fold-foundation.md#input-fold-input) |
| `fold-input-group` | A square paper strip joining an input or textarea with prefix, suffix, header, footer, or inline action addons. | [Docs](fold-foundation.md#input-group-fold-input-group) |
| `fold-input-otp` | One-time code slots backed by one native input, where each digit folds its square paper tile over on an interruptible spring. | [Docs](fold-foundation.md#input-otp-fold-input-otp) |
| `fold-textarea` | Multi-line text field with a turning focus corner tab and a hinged error slip. | [Docs](fold-foundation.md#textarea-fold-textarea) |
| `fold-native-select` | A real HTML select element styled as a square paper strip with a creased chevron seam. | [Docs](fold-foundation.md#native-select-fold-native-select) |
| `fold-combobox` | Searchable autocomplete combobox whose option list unfolds leaf by leaf. | [Docs](fold-foundation.md#combobox-fold-combobox) |
| `fold-radio-group` | Native radio inputs whose square paper mark turns over along a crease when selected. | [Docs](fold-foundation.md#radio-group-fold-radio-group) |
| `fold-slider` | Single or dual-thumb range control with a hinged paper value tab above each thumb. | [Docs](fold-foundation.md#slider-fold-slider) |
| `fold-date-picker` | Date field that unfolds a calendar inside a hinged popover. | [Docs](fold-foundation.md#date-picker-fold-date-picker) |

### Surfaces and layout

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-card` | Reversible two-sided card with 1:1 pointer drag, keyboard flip button, and `inert` handoff. | [Docs](fold-foundation.md#card-fold-card) |
| `fold-dialog` | Portaled letter-folio modal dialog with scroll lock, LIFO Escape stacking, and focus trap. | [Docs](fold-foundation.md#dialog-fold-dialog) |
| `fold-drawer` | Disclosure that hinges open from one edge while surrounding layout tracks the edge. | [Docs](fold-foundation.md#drawer-fold-drawer) |
| `fold-toast` | Polite live-region slip that folds in with an undo flap and hover-pausing countdown. | [Docs](fold-foundation.md#toast-fold-toast) |
| `fold-tabs` | Paper index tabs with roving keyboard navigation and optional turning panel leaf. | [Docs](fold-foundation.md#tabs-fold-tabs) |
| `fold-accordion` | Pleated disclosure stack with `ResizeObserver` height tracking and controlled or uncontrolled state. | [Docs](fold-foundation.md#accordion-fold-accordion) |
| `fold-progress` | Progress bar built from pleated segments that flatten as progress increases. | [Docs](fold-foundation.md#progress-fold-progress) |
| `fold-nav` | Masthead navigation bar with a hinged desktop index drawer and mobile menu flap. | [Docs](fold-foundation.md#nav-fold-nav) |
| `fold-section` | Scroll-driven section arrival that settles from an entry tilt to flat `0 deg`. | [Docs](fold-foundation.md#section-fold-section) |
| `fold-alert-dialog` | Two-leaf confirmation dialog that unfolds from a folded notice. | [Docs](fold-foundation.md#alert-dialog-fold-alert-dialog) |
| `fold-sheet` | Modal side panel hinged to any viewport edge as a two-sided paper leaf. | [Docs](fold-foundation.md#sheet-fold-sheet) |
| `fold-sidebar` | Collapsible workspace rail that folds along a single vertical crease on desktop and opens as a hinged sheet on mobile. | [Docs](fold-foundation.md#sidebar-fold-sidebar) |
| `fold-popover` | A floating paper sheet that hinges open from its trigger and clamps inside the viewport. | [Docs](fold-foundation.md#popover-fold-popover) |
| `fold-hover-card` | A rich preview card that hinges open from its trigger edge on hover, focus, or tap. | [Docs](fold-foundation.md#hover-card-fold-hover-card) |
| `fold-alert` | A flat paper notice with a thick left rule, title, description and optional action. | [Docs](fold-foundation.md#alert-fold-alert) |
| `fold-sonner` | Stack of paper notification slips driven by an imperative toast() call, built on FoldToast with hinged action flaps and countdown ticks. | [Docs](fold-foundation.md#sonner-fold-sonner) |
| `fold-wrap` | Four-flap paper wrap where one continuous spring turns each flap in sequence with an optional centre seal. | [Docs](fold-foundation.md#wrap-fold-wrap) |
| `fold-box` | Shallow paper box with a two-sided lid that hinges open 180 degrees or lifts off and rests beside the box. | [Docs](fold-foundation.md#box-fold-box) |

### Content

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-collapsible` | Expandable disclosure panel that hinges open along a single paper crease using layout-coupled 3D foreshortening. | [Docs](fold-foundation.md#collapsible-fold-collapsible) |
| `fold-carousel` | Slide viewer whose pages fold over like a half-turned book leaf. | [Docs](fold-foundation.md#carousel-fold-carousel) |
| `fold-table` | Ruled paper ledger table with semantic parts, RTL-safe alignment, and responsive horizontal scroll. | [Docs](fold-foundation.md#table-fold-table) |
| `fold-data-table` | Paper ledger data table on TanStack Table with sorting, a text filter, row selection, column visibility and pagination. | [Docs](fold-foundation.md#data-table-fold-data-table) |
| `fold-typography` | Static paper type: headings, paragraph, lead, large, small, muted, blockquote, list and inline code. | [Docs](fold-foundation.md#typography-fold-typography) |
| `fold-chart` | Folded-paper bar and faceted SVG line chart with baseline hinge folding, keyboard navigation, and a real data table for screen readers. | [Docs](fold-foundation.md#chart-fold-chart) |
| `fold-code-block` | Cut-paper code sheet with header, line numbers, diff lines, horizontal scrolling, and a two-sided turning copy slip. | [Docs](fold-foundation.md#code-block-fold-code-block) |
| `fold-skeleton` | Still creased paper placeholder sheet that unfolds once into real content without looping. | [Docs](fold-foundation.md#skeleton-fold-skeleton) |
| `fold-spinner` | Non-looping four-flap paper indicator that advances folds only on real progress or status changes. | [Docs](fold-foundation.md#spinner-fold-spinner) |
| `fold-avatar` | Square cut-paper portrait with image loading state, turned-back fallback stock, corner badge, and overlapping group stack. | [Docs](fold-foundation.md#avatar-fold-avatar) |
| `fold-badge` | Cut-paper status tag with six variants, asChild support, and a turning corner dog-ear on interactive badges. | [Docs](fold-foundation.md#badge-fold-badge) |
| `fold-kbd` | Pressed cut-paper keyboard shortcut keycaps using semantic kbd elements and zero-blur base edges. | [Docs](fold-foundation.md#kbd-fold-kbd) |
| `fold-item` | A static square paper list slip with media, content, title, description, actions, header, footer, and crease separator parts. | [Docs](fold-foundation.md#item-fold-item) |
| `fold-empty` | Blank cut-paper empty state sheet with dashed crease border, static turned corner, media slot, header, and actions. | [Docs](fold-foundation.md#empty-fold-empty) |
| `fold-marker` | Inline transcript marker, bordered status slip, or ruled paper separator with icon and content slots. | [Docs](fold-foundation.md#marker-fold-marker) |
| `fold-separator` | Static paper crease line dividing content horizontally or vertically. | [Docs](fold-foundation.md#separator-fold-separator) |
| `fold-aspect-ratio` | Cut-paper frame that holds media or artwork at a fixed width-to-height ratio. | [Docs](fold-foundation.md#aspect-ratio-fold-aspect-ratio) |
| `fold-scroll-area` | Scrollable paper viewport with custom crease scrollbars and folded edge lips. | [Docs](fold-foundation.md#scroll-area-fold-scroll-area) |
| `fold-resizable` | Split panels separated by a draggable paper crease with a folding seam tab. | [Docs](fold-foundation.md#resizable-fold-resizable) |
| `fold-direction` | Sets left-to-right or right-to-left reading order for a subtree via HTML dir and React context. | [Docs](fold-foundation.md#direction-fold-direction) |

### Chat

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `fold-attachment` | File and image attachments on cut paper with a hinged error slip and folded upload progress. | [Docs](fold-foundation.md#attachment-fold-attachment) |
| `fold-bubble` | Framed cut-paper conversational surface with variants, reactions, and grouped alignment. | [Docs](fold-foundation.md#bubble-fold-bubble) |
| `fold-message` | Conversation turn row with square avatar stamp, header, content, footer, and action toolbar. | [Docs](fold-foundation.md#message-fold-message) |
| `fold-message-scroller` | Chat scroll container that pins to streaming messages, pauses when scrolled up, and unfolds a jump-to-latest slip. | [Docs](fold-foundation.md#message-scroller-fold-message-scroller) |
| `fold-questionnaire` | Multi-step paper questionnaire with half-page fold transitions, hinged error slips, keyboard shortcuts, and native form submission. | [Docs](fold-foundation.md#questionnaire-fold-questionnaire) |
| `fold-trace` | Sequential execution log along a vertical paper crease with hinged collapsible steps. | [Docs](fold-foundation.md#trace-fold-trace) |

### Scroll folds

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `scroll-fold-stack` | Sticky header flaps (`ScrollFoldStack`, `ScrollFoldFlap`) that fold flat 1:1 as the page scrolls. | [Docs](fold-foundation.md#scroll-fold-stack-scroll-fold-stack) |
| `viewport-unfold` | Hinged sheet that unfolds flat as it scrolls into view and folds again as it leaves. | [Docs](fold-foundation.md#viewport-unfold-viewport-unfold) |

### Origami

| Item | What it does | Docs |
| :--- | :--- | :--- |
| `origami-text` | Canvas text folded from two-sided paper strips with drag, flick, and spring physics. | [Docs](fold-foundation.md#text-origami-text) |
| `origami-figure` | Uncut-sheet canvas figure wired to `<Sheet>` colours, scroll progress, and SVG fallback. | [Docs](fold-foundation.md#figure-origami-figure) |
| `saved-origami` | Plays a fold worked out at build time, without the folding solver. | [Docs](origami-sdk.md#saved-folds) |
| `save-folds` | The command that works those folds out from SVG drawings and words. | [Docs](origami-sdk.md#saved-folds) |
| `origami-svg` | Folds any SVG out of a standard sheet (`square`, `strip`, or `diamond`) with `fold` and `cut` modes. | [Docs](origami-svg.md) |
| `origami-chain` | Morphs one sheet through an ordered sequence of letters, SVGs, and standard shapes. | [Docs](origami-svg.md#chains-a--b--c--d--e) |

## Playground

The [playground](https://fold-ui.cedrake.dev/playground) is one pan-and-zoom paper canvas.

- Place text, SVG shapes and sequences on the sheet, move or resize them, and scrub or play any piece.
- Tune a selected piece: presets, font family, uncut or cut paper, paper and light settings, camera angle and drag-to-orbit, styled steps, and whether it starts on press, load or scroll.
- Switch colour palettes in the canvas settings, save a PNG or video, and export one piece or the whole scene with **Copy React** or **Copy JSON**.

## For agents

- [llms.txt](https://fold-ui.cedrake.dev/llms.txt): guide to all components and the Origami SDK.
- [origami.schema.json](https://fold-ui.cedrake.dev/origami.schema.json): JSON Schema for origami option objects.
