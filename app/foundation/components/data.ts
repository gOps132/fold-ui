export const REGISTRY_BASE = "https://fold-ui.cedrake.dev/r";

export type PropRow = {
  prop: string;
  type: string;
  defaultVal: string;
  note: string;
};

export type ComponentSpec = {
  id: string;
  number: string;
  name: string;
  slug: string;
  verb: string;
  tileRole: string;
  summary: string;
  whenNot: string;
  usage: string;
  propsRows: readonly PropRow[];
};

export const COMPONENT_SPECS: Record<string, ComponentSpec> = {
  "fold-nav": {
    id: "fold-nav",
    number: "01",
    name: "FoldNav",
    slug: "fold-nav",
    verb: "Masthead crease",
    tileRole: "Header and hinged index",
    summary:
      "A masthead whose desktop drawer and mobile flap fold open in place.",
    whenNot:
      "Do not use for multi-level mega-menus with nested flyouts or persistent application sidebars; keep top-level links short and flat.",
    usage: `import { FoldNav } from "@/components/fold-ui/fold-nav/fold-nav";

<FoldNav
  brand="fold-ui"
  items={[{ href: "#index", label: "Index" }]}
  drawerLabel="Index"
  drawerContent={<SheetDirectory />}
/>`,
    propsRows: [
      { prop: "brand / items", type: "ReactNode / FoldNavItem[]", defaultVal: "required", note: "Masthead brand mark and top-level navigation links." },
      { prop: "drawerLabel / drawerContent", type: "string / ReactNode", defaultVal: "\"Sheet Index\"", note: "Optional hinged panel unfolded beneath the desktop masthead." },
      { prop: "utility / action", type: "ReactNode", defaultVal: "undefined", note: "Utility renders at all viewport widths beside the mobile toggle; action shows from sm upward." },
      { prop: "drawerOpen / mobileOpen", type: "boolean", defaultVal: "uncontrolled", note: "Supports controlled or uncontrolled state via onDrawerOpenChange and onMobileOpenChange." },
      { prop: "sticky", type: "boolean", defaultVal: "true", note: "Set false when embedding inside inline previews." },
      { prop: "drawerClassName", type: "string", defaultVal: "undefined", note: "Optional classes for sizing or styling the unfolded desktop drawer." },
      { prop: "brandHref / subtitle", type: "string / ReactNode", defaultVal: "\"#top\" / undefined", note: "Link target of the brand mark and an optional line beneath it." },
      { prop: "drawerTone / mobileTone", type: "SheetTone", defaultVal: "ink / surface", note: "Paper tones of the desktop drawer and the mobile flap." },
      { prop: "defaultDrawerOpen / defaultMobileOpen", type: "boolean", defaultVal: "false", note: "Initial state when uncontrolled." },
      { prop: "speed", type: "number", defaultVal: "inherited", note: "Hinge spring speed (0.25 to 4)." },
      { prop: "containerClassName / className", type: "string", defaultVal: "undefined", note: "Classes for the inner container and the root element." },
      { prop: "Escape", type: "behaviour", defaultVal: "overlay stack", note: "Escape closes only the top overlay; the drawer under an open dialog stays open." },
    ],
  },
  "fold-card": {
    id: "fold-card",
    number: "02",
    name: "FoldCard",
    slug: "fold-card",
    verb: "Turn 180 deg",
    tileRole: "Two-sided reversible sheet",
    summary:
      "Two faces on one sheet, turning 180 degrees by drag or keyboard.",
    whenNot:
      "Avoid for cards whose users must compare front and back data simultaneously (such as pricing tiers or spec diffs) or cards packed with nested horizontal sliders.",
    usage: `import { FoldCard } from "@/components/fold-ui/fold-card/fold-card";

<FoldCard
  title="Seto Ferry Boarding Pass"
  frontTone="surface"
  backTone="celadon"
  front={<TicketFront />}
  back={<TicketBack />}
/>`,
    propsRows: [
      { prop: "title", type: "string", defaultVal: "required", note: "Accessible name of the card." },
      { prop: "front / back", type: "ReactNode", defaultVal: "required", note: "Primary front content and contrasting reverse face content." },
      { prop: "flipped / defaultFlipped", type: "boolean", defaultVal: "false", note: "Works controlled (flipped + onFlippedChange) or uncontrolled." },
      { prop: "frontTone / backTone", type: "SheetTone", defaultVal: "surface / celadon", note: "Contrasting two-sided paper tones." },
      { prop: "size", type: "\"md\" | \"lg\"", defaultVal: "\"md\"", note: "Use \"lg\" for large showcase cards or tickets." },
      { prop: "grain / speed", type: "number", defaultVal: "inherited", note: "Per-card texture and spring speed overrides." },
      { prop: "axis", type: "\"x\" | \"y\"", defaultVal: "\"y\"", note: "Axis the card turns around." },
      { prop: "draggable", type: "boolean", defaultVal: "true", note: "1:1 pointer drag across the card to turn it." },
      { prop: "frontActionLabel / backActionLabel", type: "string", defaultVal: "\"Turn over\" / \"Return to front\"", note: "Labels of the turn buttons on each face." },
      { prop: "frontHint / backHint", type: "string", defaultVal: "\"Drag sheet or turn\" / \"Reverse face\"", note: "Small hint text on each face." },
      { prop: "onFlippedChange / className", type: "(flipped: boolean) => void / string", defaultVal: "undefined", note: "Change callback and root classes. When focus was inside the card, it moves to the other face's turn button after a turn." },
    ],
  },
  "fold-dialog": {
    id: "fold-dialog",
    number: "03",
    name: "FoldDialog",
    slug: "fold-dialog",
    verb: "Folio unfold",
    tileRole: "Letter modal from envelope",
    summary:
      "A modal letter that unfolds over a dimmed table and drags up to close.",
    whenNot:
      "Avoid for brief non-blocking confirmations (use an inline undo or toast) or full multi-step workflows that belong on their own route.",
    usage: `import { FoldDialog } from "@/components/fold-ui/fold-dialog/fold-dialog";

<FoldDialog
  kicker="Letter 03"
  title="Dispatch notice"
  trigger={<FoldButton>Open envelope</FoldButton>}
>
  <LetterBody />
</FoldDialog>`,
    propsRows: [
      { prop: "open / defaultOpen", type: "boolean", defaultVal: "false", note: "Controlled with onOpenChange, or uncontrolled when paired with trigger." },
      { prop: "trigger", type: "ReactNode", defaultVal: "undefined", note: "Optional inline trigger element; receives focus back when the dialog closes. The dialog is portaled to document.body after mount, so transformed or perspective ancestors cannot trap it. Tokens set on a non-root ancestor are not inherited by the portaled dialog; set them on :root or pass props." },
      { prop: "title / kicker", type: "string", defaultVal: "required / none", note: "Accessible aria-labelledby heading and optional top label." },
      { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper appearance and fold speed." },
      { prop: "closeLabel / footerHint", type: "string", defaultVal: "\"Close dialog\" / \"Drag sheet upward, click outside, or press Escape to fold shut\"", note: "Close button label and footer hint." },
      { prop: "onOpenChange / className", type: "(open: boolean) => void / string", defaultVal: "undefined", note: "Change callback and sheet classes. Escape closes only the top overlay." },
    ],
  },
  "fold-menu": {
    id: "fold-menu",
    number: "04",
    name: "FoldMenu",
    slug: "fold-menu",
    verb: "Pocket slip",
    tileRole: "Hinged action sheet",
    summary:
      "A folded action slip that opens beside its trigger and closes on selection.",
    whenNot:
      "Do not use as a searchable select or combobox with dozens of options; keep menus to 3 to 8 short actions.",
    usage: `import { FoldMenu } from "@/components/fold-ui/fold-menu/fold-menu";

<FoldMenu
  label="District sheet"
  items={[
    { id: "naka", label: "Nakagyo grid", detail: "1:5,000", onSelect: () => {} },
    { id: "higashi", label: "Higashiyama ridge", detail: "1:10,000", onSelect: () => {} },
  ]}
/>`,
    propsRows: [
      { prop: "label / items", type: "string / FoldMenuItem[]", defaultVal: "required", note: "Trigger text and list of { id, label, detail?, onSelect, disabled? }." },
      { prop: "open / defaultOpen", type: "boolean", defaultVal: "false", note: "Controlled via open + onOpenChange or uncontrolled." },
      { prop: "align / variant", type: "\"left\" | \"right\" / FoldButtonVariant", defaultVal: "\"left\" / \"secondary\"", note: "Dropdown alignment and trigger button variant." },
      { prop: "panelClassName", type: "string", defaultVal: "undefined", note: "Optional width or positioning classes for the unfolded menu slip." },
      { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper tone, texture and spring speed." },
      { prop: "onOpenChange / className", type: "(open: boolean) => void / string", defaultVal: "undefined", note: "Change callback and root classes. Escape closes only the top overlay, so a menu inside a dialog closes first." },
    ],
  },
  "fold-tabs": {
    id: "fold-tabs",
    number: "05",
    name: "FoldTabs",
    slug: "fold-tabs",
    verb: "Leporello leaf",
    tileRole: "Indexed accordion book",
    summary:
      "Indexed leaves that turn from the spine with arrow keys.",
    whenNot:
      "Do not use for top-level page routing (use real links) or for more than 5 to 6 tabs that force horizontal scrolling on phones.",
    usage: `import { FoldTabs } from "@/components/fold-ui/fold-tabs/fold-tabs";

<FoldTabs
  label="Leporello folios"
  defaultValue="kozo"
  items={[
    { id: "kozo", code: "I", label: "Kozo", panel: <KozoLeaf /> },
    { id: "mitsumata", code: "II", label: "Mitsumata", panel: <MitsumataLeaf /> },
  ]}
/>`,
    propsRows: [
      { prop: "label / items", type: "string / FoldTabItem[]", defaultVal: "required", note: "Accessible tablist label and array of { id, label, panel, code? }." },
      { prop: "value / defaultValue", type: "string", defaultVal: "first item", note: "Controlled via value + onValueChange, or uncontrolled via defaultValue (alias defaultTab). A value that matches no item falls back to the first item; empty items render no tab." },
      { prop: "variant", type: "\"default\" | \"leporello\"", defaultVal: "\"default\"", note: "Use \"leporello\" for an open spine-indexed specimen book." },
      { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper surface tone and unfold speed." },
      { prop: "onValueChange / className", type: "(value: string) => void / string", defaultVal: "undefined", note: "Change callback and root classes." },
    ],
  },
  "fold-accordion": {
    id: "fold-accordion",
    number: "06",
    name: "FoldAccordion",
    slug: "fold-accordion",
    verb: "Concertina pleat",
    tileRole: "Pleated disclosure stack",
    summary:
      "Pleated rows that unfold from their top crease and grow with their content.",
    whenNot:
      "Avoid when readers need to scan all answers at once (use flat headings) or inside deeply nested sub-accordions where multiple 3D hinges compete.",
    usage: `import { FoldAccordion } from "@/components/fold-ui/fold-accordion/fold-accordion";

<FoldAccordion
  defaultOpenId="0812"
  items={[
    { id: "0812", code: "08:12", title: "Takamatsu to Miyanoura", content: <StopList /> },
  ]}
/>`,
    propsRows: [
      { prop: "items", type: "FoldAccordionItem[]", defaultVal: "required", note: "Each row has id, title, content, plus optional code and summary." },
      { prop: "allowMultiple", type: "boolean", defaultVal: "false", note: "Allows several pleats to remain open simultaneously." },
      { prop: "openIds / defaultOpenId", type: "string[] / string", defaultVal: "none", note: "Controlled via openIds + onOpenIdsChange, or uncontrolled via defaultOpenId(s)." },
      { prop: "variant", type: "\"default\" | \"timetable\"", defaultVal: "\"default\"", note: "Use \"timetable\" to render item.code at large tabular display scale." },
      { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Sheet colour and hinge spring speed." },
      { prop: "defaultOpenIds / onOpenIdsChange", type: "string[] / (ids: string[]) => void", defaultVal: "undefined", note: "Uncontrolled initial set and change callback." },
      { prop: "className", type: "string", defaultVal: "undefined", note: "Root classes." },
    ],
  },
  "fold-field": {
    id: "fold-field",
    number: "07",
    name: "FoldField",
    slug: "fold-field",
    verb: "Folded edge",
    tileRole: "Slip with hinged error",
    summary:
      "A form slip whose error unfolds on the contrasting reverse edge.",
    whenNot:
      "Avoid folding the input control itself or animating every keystroke; validate on blur or submit so typing stays calm.",
    usage: `import { FoldField } from "@/components/fold-ui/fold-field/fold-field";

<FoldField label="Dispatch email" required error={error}>
  {(aria) => <input {...aria} type="email" value={email} onChange={onChange} />}
</FoldField>`,
    propsRows: [
      { prop: "label / children", type: "string / (aria) => ReactNode", defaultVal: "required", note: "Render prop receives id, aria-invalid, aria-describedby and required." },
      { prop: "id", type: "string", defaultVal: "useId()", note: "Optional explicit ID; auto-generated uniquely when omitted." },
      { prop: "error / hint / required", type: "string / string / boolean", defaultVal: "undefined / false", note: "Unfolds error slip when error is non-empty." },
      { prop: "speed / className", type: "number / string", defaultVal: "inherited / undefined", note: "Hinge spring speed and root classes." },
    ],
  },
  "fold-button": {
    id: "fold-button",
    number: "08",
    name: "FoldButton",
    slug: "fold-button",
    verb: "Corner dog-ear",
    tileRole: "Tactile cut-paper press",
    summary:
      "A square cut-paper control whose corner turns to show the dyed back.",
    whenNot:
      "Do not use inside dense icon toolbars or data-table cells where a 44 px minimum target height and folded corner would crowd adjacent controls.",
    usage: `import { FoldButton } from "@/components/fold-ui/fold-button/fold-button";

<FoldButton variant="primary" onClick={handleStamp}>
  Stamp proof sheet
</FoldButton>`,
    propsRows: [
      { prop: "variant", type: "primary | ink | indigo | secondary | ghost", defaultVal: "primary", note: "Visual weight mapped to --fold-accent, --fold-block-ink, or surface ink." },
      { prop: "size", type: "\"lg\" | \"md\" | \"sm\"", defaultVal: "\"md\"", note: "Controls padding, type scale, and corner dog-ear size. \"sm\" keeps a 44 px minimum height. Also accepts every native button attribute." },
      { prop: "disabled", type: "boolean", defaultVal: "false", note: "Suppresses active press and corner fold." },
    ],
  },
  "fold-section": {
    id: "fold-section",
    number: "09",
    name: "FoldSection",
    slug: "fold-section",
    verb: "Scroll settle",
    tileRole: "Full-width scroll arrival",
    summary:
      "A full-width sheet that tilts into view on scroll and settles flat.",
    whenNot:
      "Do not wrap sticky toolbars, fixed overlays, or tall tables inside FoldSection; keep entry angles subtle (6 to 10 degrees) so long pages stay calm.",
    usage: `import { FoldSection } from "@/components/fold-ui/fold-section/fold-section";

<FoldSection maxAngle={8}>
  <Sheet tone="stage" padded>
    <SectionContent />
  </Sheet>
</FoldSection>`,
    propsRows: [
      { prop: "maxAngle", type: "number", defaultVal: "8", note: "Maximum entry tilt in degrees before flattening to 0." },
      { prop: "onAngleChange", type: "(angle: number) => void", defaultVal: "undefined", note: "Optional callback receiving live arrival angle in degrees." },
      { prop: "id / ariaLabelledBy", type: "string", defaultVal: "undefined", note: "Landmark anchor and heading association." },
      { prop: "speed / className", type: "number / string", defaultVal: "inherited / undefined", note: "Spring speed and root classes." },
    ],
  },
  primitives: {
    id: "primitives",
    number: "P",
    name: "Primitives (Sheet, Crease, Face)",
    slug: "fold-primitives",
    verb: "Four building blocks",
    tileRole: "Shared paper and spring layer",
    summary:
      "The four plain building blocks behind all nine components: Sheet sets paper tokens, Crease hinges or turns leaves, Face toggles inert, and useFoldMotion runs one spring across state, drag, and scroll.",
    whenNot:
      "Skip Crease if a flat show/hide or native <details> element already communicates the state without adding spatial context. Do not nest turning leaves inside overflow-hidden containers, which flatten CSS preserve-3d.",
    usage: `import { Sheet, Crease, Face } from "@/components/fold-ui/lib/fold-ui/fold-primitives";

<Sheet grain={0.8} speed={1}>
  <Crease mode="turn" axis="y" flipped={flipped} onFlippedChange={setFlipped}>
    <Face side="front"><FrontSlip /></Face>
    <Face side="back"><BackSlip /></Face>
  </Crease>
</Sheet>`,
    propsRows: [
      { prop: "Sheet.tone", type: "surface | cream | stage | ink | indigo | accent | vermilion | cypress | celadon | ochre", defaultVal: "surface", note: "Selects paper surface tokens from the active light or dark theme." },
      { prop: "Sheet.grain / speed", type: "number", defaultVal: "1 / 1", note: "Overrides --fold-grain (0..1) and --fold-speed (0.25..4) for descendants." },
      { prop: "Crease.mode", type: "\"hinge\" | \"turn\"", defaultVal: "required", note: "Hinge folds a single panel along an edge; turn flips a two-sided leaf." },
      { prop: "Face.side", type: "\"front\" | \"back\"", defaultVal: "required", note: "Automatically receives inert and aria-hidden when rotated past 90 degrees." },
      { prop: "Sheet.back / light / perspective / creaseColor / padded", type: "string / number / number / string / boolean", defaultVal: "inherited / inherited / inherited / inherited / false", note: "Reverse-face colour (--fold-back), light angle, perspective, crease colour and default padding. There is no face prop; the front colour comes from the tone." },
      { prop: "Crease (hinge)", type: "open, progress, edge, perspective, spring, speed, creaseOpacity, draggable, onOpenChange, className, flapClassName", defaultVal: "edge top / creaseOpacity 0.36 / draggable false", note: "Hinge-only props." },
      { prop: "Crease (turn)", type: "flipped, axis, perspective, spring, speed, draggable, onFlippedChange, className", defaultVal: "axis y / draggable true", note: "Turn-only props." },
    ],
  },
  "origami-figure": {
    id: "origami-figure",
    number: "E",
    name: "OrigamiFigure (Optional Engine)",
    slug: "origami-figure",
    verb: "Uncut canvas",
    tileRole: "Optional solver escape hatch",
    summary:
      "A standalone canvas bridge to createOrigami for focal uncut-sheet emblems, loaded separately so plain fold-foundation installs ship zero solver code.",
    whenNot:
      "Never use for live interactive HTML, forms, links, or complex multi-path logos with hundreds of curves (worker compilation grows with vertex count). Keep targets to clean 5 to 12 vertex silhouettes.",
    usage: `import { OrigamiFigure } from "@/components/fold-ui/origami-figure/origami-figure";

<OrigamiFigure
  targets={starSvg}
  label="Eight-point paper star"
  surface="table"
  preset="crisp"
  fallbackSvg={starSvg}
/>`,
    propsRows: [
      { prop: "targets / label", type: "FoldInput | FoldInput[] / string", defaultVal: "required", note: "SVG string(s), letter(s), or standard target shapes plus accessible label." },
      { prop: "surface / preset", type: "\"table\" | \"flat\" / \"crisp\" | ...", defaultVal: "\"table\" / \"crisp\"", note: "Table lighting and paper stiffness preset." },
      { prop: "face / back / grain", type: "string / string / number", defaultVal: "paper defaults / Sheet back / Sheet grain x 0.12", note: "Colours default to the paper palette; back follows --fold-back from the nearest Sheet." },
      { prop: "scroll / autoplay", type: "boolean | string / boolean", defaultVal: "false", note: "Drive progress from a scroll track or autoplay on mount." },
      { prop: "startShape / view", type: "string", defaultVal: "\"square\" / undefined", note: "Starting sheet shape and camera view." },
      { prop: "steps / progress / start", type: "FoldStep[] / number / number", defaultVal: "undefined / undefined / 0", note: "Each step sets the style and view at a moment of the fold, blending in between; controlled and initial progress." },
      { prop: "orbit", type: "boolean", defaultVal: "false", note: "Dragging changes the view instead of folding." },
      { prop: "light / shading / shadow", type: "number", defaultVal: "inherited / 0.72 / 0.44", note: "Light angle and shading and shadow strengths." },
      { prop: "lines / lineWidth", type: "boolean / number", defaultVal: "true / 0.45", note: "Crease line drawing." },
      { prop: "damping / response / speed", type: "number", defaultVal: "1 / 0.75 / inherited", note: "Motion feel." },
      { prop: "fallbackSvg", type: "string", defaultVal: "undefined", note: "Inline SVG shown until the solver finishes." },
      { prop: "onStep / onProgress / onReport", type: "function", defaultVal: "undefined", note: "Progress and solver report callbacks." },
    ],
  },
};

export const SCENE_ORDER = [
  "fold-nav",
  "fold-card",
  "fold-dialog",
  "fold-menu",
  "fold-tabs",
  "fold-accordion",
  "fold-field",
  "fold-button",
  "fold-section",
] as const;
