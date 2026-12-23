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
      "A masthead bar whose desktop index drawer and mobile flap unfold in flow on opaque paper, returning focus to the trigger on Escape.",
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
      "A two-sided sheet that turns 180 degrees by 1:1 horizontal drag or keyboard button, marking the face turned away inert.",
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
      { prop: "front / back", type: "ReactNode", defaultVal: "required", note: "Primary front content and contrasting reverse face content." },
      { prop: "flipped / defaultFlipped", type: "boolean", defaultVal: "false", note: "Works controlled (flipped + onFlippedChange) or uncontrolled." },
      { prop: "frontTone / backTone", type: "SheetTone", defaultVal: "surface / celadon", note: "Contrasting two-sided paper tones." },
      { prop: "size", type: "\"md\" | \"lg\"", defaultVal: "\"md\"", note: "Use \"lg\" for large showcase cards or tickets." },
      { prop: "grain / speed", type: "number", defaultVal: "inherited", note: "Per-card texture and spring speed overrides." },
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
      "A modal letter folio that unfolds over a dimmed table with ref-counted scroll lock, LIFO Escape stacking, focus trapping, and upward drag to close.",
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
      { prop: "trigger", type: "ReactNode", defaultVal: "undefined", note: "Optional inline trigger element; receives focus back when the dialog closes." },
      { prop: "title / kicker", type: "string", defaultVal: "required / none", note: "Accessible aria-labelledby heading and optional top label." },
      { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper appearance and fold speed." },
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
      "A compact paper action slip hinged beneath its trigger with arrow-key navigation, Escape focus return, and clean sibling handoff.",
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
      "Paper index tabs whose active panel unfolds from the seam with roving arrow keys and inert inactive leaves.",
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
      { prop: "value / defaultValue", type: "string", defaultVal: "first item", note: "Controlled via value + onValueChange, or uncontrolled via defaultValue." },
      { prop: "variant", type: "\"default\" | \"leporello\"", defaultVal: "\"default\"", note: "Use \"leporello\" for an open spine-indexed specimen book." },
      { prop: "tone / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper surface tone and unfold speed." },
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
      "A pleated stack where each row unfolds from its top crease, navigates by Up/Down/Home/End keys, and resizes cleanly when open content grows.",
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
      { prop: "tone / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Sheet colour and hinge spring speed." },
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
      "A form slip whose validation error unfolds on the contrasting folded-back edge beneath the input, wiring aria-invalid and aria-describedby automatically.",
    whenNot:
      "Avoid folding the input control itself or animating every keystroke; validate on blur or submit so typing stays calm.",
    usage: `import { FoldField } from "@/components/fold-ui/fold-field/fold-field";

<FoldField label="Dispatch email" required error={error}>
  {(aria) => <input {...aria} type="email" value={email} onChange={onChange} />}
</FoldField>`,
    propsRows: [
      { prop: "label / children", type: "string / (aria) => ReactNode", defaultVal: "required", note: "Render prop receives id, aria-invalid, and aria-describedby." },
      { prop: "id", type: "string", defaultVal: "useId()", note: "Optional explicit ID; auto-generated uniquely when omitted." },
      { prop: "error / hint / required", type: "string / string / boolean", defaultVal: "undefined / false", note: "Unfolds error slip when error is non-empty." },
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
      "A square cut-paper control with immediate pointer-down press travel and a turned corner exposing the paper reverse colour on hover and focus.",
    whenNot:
      "Do not use inside dense icon toolbars or data-table cells where a 44 px minimum target height and folded corner would crowd adjacent controls.",
    usage: `import { FoldButton } from "@/components/fold-ui/fold-button/fold-button";

<FoldButton variant="primary" onClick={handleStamp}>
  Stamp proof sheet
</FoldButton>`,
    propsRows: [
      { prop: "variant", type: "primary | ink | indigo | secondary | ghost", defaultVal: "primary", note: "Visual weight mapped to --fold-accent, --fold-block-ink, or surface ink." },
      { prop: "size", type: "\"lg\" | \"md\" | \"sm\"", defaultVal: "\"md\"", note: "Controls padding, type scale, and corner dog-ear size." },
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
      "A full-width panel that settles gently from an entry tilt down to 0 degrees as it scrolls into view, then strips its 3D transform completely.",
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
      { prop: "Sheet.tone", type: "surface | stage | ink | accent | celadon | cypress | ochre", defaultVal: "surface", note: "Selects paper surface tokens from the active light or dark theme." },
      { prop: "Sheet.grain / speed", type: "number", defaultVal: "1 / 1", note: "Overrides --fold-grain (0..1) and --fold-speed (0.25..4) for descendants." },
      { prop: "Crease.mode", type: "\"hinge\" | \"turn\"", defaultVal: "required", note: "Hinge folds a single panel along an edge; turn flips a two-sided leaf." },
      { prop: "Face.side", type: "\"front\" | \"back\"", defaultVal: "required", note: "Automatically receives inert and aria-hidden when rotated past 90 degrees." },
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
      { prop: "face / back / grain", type: "string / string / number", defaultVal: "inherited / 0.12", note: "Inherits Sheet colours unless explicitly overridden." },
      { prop: "scroll / autoplay", type: "boolean | string / boolean", defaultVal: "false", note: "Drive progress from a scroll track or autoplay on mount." },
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
