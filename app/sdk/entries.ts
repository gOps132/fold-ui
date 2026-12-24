import type { Fold } from "./folds";

export type Prop = [name: string, type: string, about: string];

export type Entry = {
  /** Also the URL hash and the demo file name. */
  id: string;
  name: string;
  /** Registry item. */
  item: string;
  line: string;
  fold: Fold;
  avoid: string;
  props: Prop[];
};

const GRAIN: Prop = ["grain", "number", "Paper fibre, 0 to 1."];
const SPEED: Prop = ["speed", "number", "Fold speed, 0.25 to 4."];
const CLASS: Prop = ["className", "string", "Classes on the outer element."];
const PAPER = [GRAIN, SPEED, CLASS];

export const GROUPS: { name: string; tint: string; entries: Entry[] }[] = [
  {
    name: "Actions",
    tint: "actions",
    entries: [
      {
        id: "button", name: "Button", item: "fold-button",
        line: "The corner lifts when you reach for it.",
        fold: { kind: "turn", axis: "x", dir: 1 },
        avoid: "Do not use it to move to another page. Use a link.",
        props: [
          ["variant", '"primary" | "ink" | "indigo" | "secondary" | "ghost"', "Colour and weight."],
          ["size", '"lg" | "md" | "sm"', "Height and padding."],
          ["type", "string", 'Defaults to "button".'],
          ["…props", "button attributes", "Passed to the native button."],
        ],
      },
      {
        id: "menu", name: "Menu", item: "fold-menu",
        line: "Drops open one panel at a time.",
        fold: { kind: "slats", axis: "x", count: 4, order: "first", zigzag: true },
        avoid: "Do not use it to pick a value in a form. Use Select.",
        props: [
          ["label", "string", "Text on the trigger."],
          ["items", "{ id, label, detail?, disabled?, onSelect }[]", "The actions."],
          ["align", '"start" | "end"', "Edge the panel lines up with."],
          ["open, defaultOpen, onOpenChange", "boolean, boolean, function", "Controlled or not."],
          ["variant, tone", "string", "Trigger and panel colour."],
          ...PAPER,
        ],
      },
      {
        id: "tooltip", name: "Tooltip", item: "fold-tooltip",
        line: "A tab folds up beside the word it explains.",
        fold: { kind: "crease", angle: -40 },
        avoid: "Do not hide anything the reader needs. Touch users may never open it.",
        props: [
          ["content", "ReactNode", "A short description."],
          ["children", "ReactElement", "One focusable element that forwards its props."],
          ...PAPER,
        ],
      },
    ],
  },
  {
    name: "Forms",
    tint: "forms",
    entries: [
      {
        id: "field", name: "Field", item: "fold-field",
        line: "A mistake folds down a slip that says how to fix it.",
        fold: { kind: "gate", axis: "x" },
        avoid: "Do not use it around a checkbox or switch. They carry their own label.",
        props: [
          ["label", "string", "Visible label."],
          ["hint", "ReactNode", "Help shown under the control."],
          ["error", "ReactNode", "Shown on a folded slip. Marks the control invalid."],
          ["required", "boolean", "Passed to the control."],
          ["children", "(props) => ReactNode", "Spread the props on your input."],
          SPEED, CLASS,
        ],
      },
      {
        id: "select", name: "Select", item: "fold-select",
        line: "The list opens above and below what you already chose.",
        fold: { kind: "slats", axis: "x", count: 5, order: "center" },
        avoid: "Not for two or three choices, or long lists that need search.",
        props: [
          ["label", "string", "Visible label."],
          ["options", "{ value, label }[]", "The choices."],
          ["value, defaultValue, onValueChange", "string, string, function", "Controlled or not."],
          ["placeholder", "string", 'Shown when nothing is chosen. "Choose" by default.'],
          ["name, disabled", "string, boolean", "Form behaviour."],
          ...PAPER,
        ],
      },
      {
        id: "checkbox", name: "Checkbox", item: "fold-checkbox",
        line: "The square turns over corner to corner.",
        fold: { kind: "crease", angle: 140 },
        avoid: "For a setting that applies at once, use Switch.",
        props: [
          ["label", "ReactNode", "Text beside the box. Without it, set aria-label."],
          ["checked, defaultChecked, onCheckedChange", "boolean, boolean, function", "Controlled or not."],
          ["…props", "input attributes", "name, value, disabled and the rest."],
          ...PAPER,
        ],
      },
      {
        id: "switch", name: "Switch", item: "fold-switch",
        line: "One flap, two sides. Off is plain, on is coloured.",
        fold: { kind: "book", from: "left" },
        avoid: "Not for choices that wait for a submit button. Use Checkbox.",
        props: [
          ["label", "ReactNode", "Text beside the switch. Without it, set aria-label."],
          ["checked, defaultChecked, onCheckedChange", "boolean, boolean, function", "Controlled or not."],
          ["…props", "input attributes", "name, disabled and the rest."],
          ...PAPER,
        ],
      },
      {
        id: "number", name: "Number", item: "fold-number",
        line: "Half the page folds down to the next number.",
        fold: { kind: "book", from: "top" },
        avoid: "Not for large or exact amounts people would type, such as prices.",
        props: [
          ["label", "string", "Visible label."],
          ["value, defaultValue, onValueChange", "number, number, function", "Controlled or not."],
          ["min, max, step", "number", "Limits and increment."],
          ["name, disabled", "string, boolean", "Form behaviour."],
          ...PAPER,
        ],
      },
      {
        id: "calendar", name: "Calendar", item: "fold-calendar",
        line: "Months lift like pages on a wall calendar.",
        fold: { kind: "book", from: "bottom" },
        avoid: "Not for dates people know by heart, such as a birthday. Use a text field.",
        props: [
          ["value, defaultValue, onValueChange", "Date, Date, function", "Controlled or not."],
          ["min, max", "Date", "First and last day that can be picked."],
          ["today", "Date", "The day marked as today."],
          ["locale, weekStartsOn", "string, number", '"en" and 0 (Sunday) by default.'],
          ...PAPER,
        ],
      },
    ],
  },
  {
    name: "Surfaces",
    tint: "surfaces",
    entries: [
      {
        id: "card", name: "Card", item: "fold-card",
        line: "Two sides of one sheet. Turn it, or drag it over.",
        fold: { kind: "turn", axis: "y", dir: -1 },
        avoid: "Do not hide required information on the back.",
        props: [
          ["front, back", "ReactNode", "The two faces."],
          ["title", "string", "Names the card."],
          ["frontTone, backTone", "SheetTone", "Paper colour of each face."],
          ["frontActionLabel, backActionLabel", "string", "Button text."],
          ["frontHint, backHint", "string", "Small print beside the button."],
          ["flipped, defaultFlipped, onFlippedChange", "boolean, boolean, function", "Controlled or not."],
          ["axis, size, draggable", '"x" | "y", "md" | "lg", boolean', "How it turns."],
          ...PAPER,
        ],
      },
      {
        id: "dialog", name: "Dialog", item: "fold-dialog",
        line: "Unfolds from the button that opened it, and folds back there.",
        fold: { kind: "envelope" },
        avoid: "Not for messages that need no answer. Use Toast.",
        props: [
          ["title", "string", "Heading and accessible name."],
          ["trigger", "ReactElement", "The button that opens it."],
          ["open, defaultOpen, onOpenChange", "boolean, boolean, function", "Controlled or not."],
          ["origin", '"center" | "trigger"', "Where it unfolds from."],
          ["footerHint, closeLabel, kicker", "string", "Small text."],
          ["tone", "SheetTone", "Paper colour."],
          ...PAPER,
        ],
      },
      {
        id: "drawer", name: "Drawer", item: "fold-drawer",
        line: "Hangs from one crease and moves the page as it opens.",
        fold: { kind: "crease", angle: 180 },
        avoid: "Not for something that must cover the page. Use Dialog.",
        props: [
          ["open, defaultOpen, onOpenChange", "boolean, boolean, function", "Controlled or not."],
          ["orientation", '"vertical" | "horizontal"', "Which way it hangs."],
          ["angle, perspective, spring", "number, number, object", "The fold itself."],
          ["flapClassName, contentClassName", "string", "Classes on the panel."],
          CLASS,
        ],
      },
      {
        id: "toast", name: "Toast", item: "fold-toast",
        line: "A slip folds up from the edge, with time to undo.",
        fold: { kind: "crease", angle: -90 },
        avoid: "Not for errors that need fixing. It leaves on its own.",
        props: [
          ["children", "ReactNode", "The message."],
          ["open, defaultOpen, onOpenChange", "boolean, boolean, function", "Keep it mounted and set open."],
          ["onUndo, undoLabel", "function, string", "Adds the undo button."],
          ["duration", "number", "Milliseconds on screen. 5000 by default."],
          ...PAPER,
        ],
      },
    ],
  },
  {
    name: "Content",
    tint: "content",
    entries: [
      {
        id: "tabs", name: "Tabs", item: "fold-tabs",
        line: "Each tab turns the same page.",
        fold: { kind: "book", from: "right" },
        avoid: "Do not use it for steps that must happen in order.",
        props: [
          ["label", "string", "Names the tab list."],
          ["items", "{ id, code?, label, panel }[]", "One tab each."],
          ["value, defaultValue, onValueChange", "string, string, function", "Controlled or not."],
          ["variant", '"default" | "leporello"', "Layout."],
          ["tone", "SheetTone", "Paper colour."],
          ...PAPER,
        ],
      },
      {
        id: "accordion", name: "Accordion", item: "fold-accordion",
        line: "Rows that open like a folded letter.",
        fold: { kind: "slats", axis: "y", count: 6, order: "center", zigzag: true },
        avoid: "Do not fold away text that most readers need.",
        props: [
          ["items", "{ id, code?, title, summary?, content }[]", "One row each."],
          ["openIds, defaultOpenId, defaultOpenIds, onOpenIdsChange", "string[], string, string[], function", "Controlled or not."],
          ["allowMultiple", "boolean", "Let several rows stay open."],
          ["variant", '"default" | "timetable"', "Layout."],
          ["tone", "SheetTone", "Paper colour."],
          ...PAPER,
        ],
      },
      {
        id: "progress", name: "Progress", item: "fold-progress",
        line: "A strip that turns over one part at a time.",
        fold: { kind: "slats", axis: "y", count: 9, order: "first" },
        avoid: "Not for work with no known length.",
        props: [
          ["label", "string", "Names the bar."],
          ["value, max", "number", "max is 100 by default."],
          ["parts", "number", "Segments in the strip. 12 by default."],
          ["showValue", "boolean", "Print the percentage."],
          ...PAPER,
        ],
      },
    ],
  },
  {
    name: "Origami",
    tint: "forms",
    entries: [
      {
        id: "text", name: "Text", item: "origami-text",
        line: "Any word, each letter folded from one strip of paper.",
        fold: { kind: "gate", axis: "y" },
        avoid: "Not for body text or anything read at a glance.",
        props: [
          ["text", "string", "The word."],
          ["label", "string", "What a screen reader hears."],
          ["preset, scene", "string, object", "How the paper moves and looks."],
          ["caption", "ReactNode", "null removes the caption row."],
          ["themed", "boolean", "Take --fold-face and --fold-back. On by default."],
          ["canvasClassName", "string", "Size of the drawing."],
        ],
      },
      {
        id: "figure", name: "Figure", item: "origami-figure",
        line: "Any drawing, folded from one uncut sheet.",
        fold: { kind: "tiles", cols: 4, rows: 3 },
        avoid: "Not for icons or small sizes. The folds need room.",
        props: [
          ["targets", "string | string[]", "SVG markup to fold into."],
          ["label", "string", "What a screen reader hears."],
          ["face, back, grain", "string, string, number", "The paper."],
          ["view, orbit", "{ tilt, turn }, boolean", "Camera, and dragging it."],
          ["autoplay, scroll, progress", "boolean, boolean, number", "What drives the fold."],
          SPEED, CLASS,
        ],
      },
    ],
  },
];

export const ENTRIES = GROUPS.flatMap(({ tint, entries }) => entries.map((entry) => ({ ...entry, tint })));
