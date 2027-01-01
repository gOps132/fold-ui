# Origami SDK

Folds any SVG, text or emoji from one uncut sheet of paper, on any web page, and lets you style the paper at every moment of the fold.

This guide is complete on its own. If you are an agent: pick a way to use it, take the settings from [From a wish to settings](#from-a-wish-to-settings), and [check your work](#check-your-work) before you finish.

## Install

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/origami-sdk.json
```

In a project without `components.json`, run `npx shadcn@latest init` first. `add` stops to ask about that file, even with `-y`. `add` can then ask whether to overwrite `lib/utils.ts`, again despite `-y`: answer `n` to keep yours, and the other files are still installed.

This copies the TypeScript source into the project, by default under `lib/fold-ui/origami/`. It needs a bundler and has no React in it. There is no npm package and no ready-made script file. For the React components, add `origami-svg.json` or `origami-chain.json` instead.

## Three ways to use it

**An HTML element**, for any page or framework. Define it once, in the browser:

```ts
import { defineFoldOrigami } from "@/lib/fold-ui/origami/element";

defineFoldOrigami();
```

```html
<fold-origami label="Star" autoplay>
  <svg viewBox="0 0 100 100"><path d="M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z"/></svg>
</fold-origami>
```

**A function**, for a canvas you already have:

```ts
import { createOrigami } from "@/lib/fold-ui/origami/sdk";

const paper = createOrigami(canvas, { targets: "Hello", label: "Hello", autoplay: true });
paper.stepTo(1);
paper.update({ preset: "soft" });
paper.destroy(); // when the canvas goes away
```

**React**, with `OrigamiSvg` for one drawing (`svg`) and `OrigamiChain` for several (`targets`). They take the same style options:

```tsx
<OrigamiSvg svg={markup} label="Star" preset="soft" steps={[{ at: "strip", scene: { back: "#c8553d" } }]} />
```

Give the canvas or element a size in CSS. `<fold-origami>` fills its container's width and is `14rem` high until you say otherwise.

## From a wish to settings

| Someone asks for | Do this |
| :-- | :-- |
| Other paper colours | Set `--fold-face` (the side the finished shape shows) and `--fold-back` (the other side) in CSS |
| Colours that follow the site's theme | Point the properties at the theme: `--fold-face: var(--brand)` |
| The drawing's own colours | `preserveColors: true`, or the `colors` attribute |
| Flat and graphic | `preset: "plain"` |
| Gentle and quiet | `preset: "soft"` |
| Every fold visible | `preset: "crease-map"` |
| Stronger creases | `shading` near `1`, `lines` on, `lineWidth` up to `1` |
| Rougher, more handmade paper | `grain` around `0.15` |
| Light from another side | `light` in degrees |
| Folding on a table | `surface: "table"` with `view: { tilt: 45, turn: -20 }` |
| Seen from an angle | `view`, with `tilt` up to `75` |
| Letting people look around | `orbit: true` |
| A colour change during the fold | `steps`, see [Styling each step](#styling-each-step) |
| A camera move during the fold | `steps` with `view` |
| Folding from one shape into another | A list in `targets`, or several drawings in the element |
| Calm motion | `damping: 1`, `response: 0.95` |
| Brisk motion | `damping: 1`, `response: 0.45` |
| Springy motion | `damping: 0.72`, `response: 0.6` |
| Folding as the page scrolls | `scroll: true`, see [Folding by scrolling](#folding-by-scrolling) |
| Folding by itself when seen | `autoplay: true` |

## Options

For `createOrigami(canvas, options)`, and for the element's `options` property.

| Option | Values | Meaning |
| :-- | :-- | :-- |
| `targets` | a shape or a list | Required. One shape folds from the start sheet. A list folds from each shape into the next, beginning at the first. |
| `startShape` | `"square"` (default), `"strip"`, `"diamond"`, or one you registered | The sheet a fold starts from. A word, or any other long figure, folds from one long `"strip"` in a single go. |
| `morphMode` | `"fold"` (default), `"cut"` | `"fold"` keeps one uncut sheet. `"cut"` may cut it; use it only when cuts are wanted. |
| `surface` | `"none"` (default), `"table"` | A flat table the paper never passes through. Needs `morphMode` `"fold"`. |
| `fidelity` | `{ tolerance, maxPanels }` | `tolerance`: how far a curve may stray, above `0` up to `0.05` (default `0.0025`). `maxPanels`: panels before a drawing is simplified (default `180`). |
| `preserveColors` | boolean, default `false` | Prints a drawing's own colours on the paper that shows. |
| `preset` | `"crisp"` (default), `"soft"`, `"plain"`, `"crease-map"` | The style to start from. |
| `scene` | object | [Style settings](#style-settings) on top of the preset. |
| `themed` | boolean, default `true` | Reads the `--fold-*` properties, which win over `scene`. |
| `steps` | list | [Style and view at moments of the fold](#styling-each-step). |
| `view` | `{ tilt, turn }` | `tilt`: `0` (straight above) to `75` degrees. `turn`: degrees clockwise. |
| `orbit` | boolean, default `false` | Dragging looks around the paper instead of folding it. |
| `autoplay` | boolean, default `false` | Folds once by itself when first seen. |
| `scroll` | boolean or a CSS selector, default `false` | [Folds as the page scrolls](#folding-by-scrolling). `progress` wins over it. |
| `start` | number, default `0` | Progress to begin at. |
| `progress` | number | Progress set from outside. Dragging and tapping then no longer fold. |
| `mark` | `{ target, fold }` | Points out the creases of one fold on the paper, by the `id` that [`folds()`](#timing-each-fold) gives. |
| `label` | text | Accessible name. Always set it: it also gives the canvas its role and keyboard control. |

Callbacks: `onStep(step)`, `onProgress(progress)`, `onReport(report)`, `onViewChange(view)`, `onBaseViewChange(view)`.

`onViewChange` gives the view on screen, including any step. `onBaseViewChange` gives the base `view` plus what dragging or the arrow keys added, for controls that write `view` back without baking a step's angle into it.

### Shapes

A string that starts with `<` is SVG markup. Any other string is text, emoji included. Use an object for more:

| Shape | Fields |
| :-- | :-- |
| `{ "type": "svg" }` | `svg`, and optionally `label` and `options` with `tolerance`, `maxPanels`, `preserveColors` |
| `{ "type": "text" }` | `text`, and optionally `label`, `preserveColors`, `perLetter` and `font` with `family`, `weight`, `style` |
| `{ "type": "standard" }` | `shape`: a plain sheet, such as `"square"` |

- An SVG or text shape can also have [`folds`](#timing-each-fold), which sets when its single folds happen.
- A font must already be on the page, through `@font-face` or the system. The fold is redrawn when it arrives.
- Text without a `font` uses the built-in letters where they exist.
- Text is one uncut sheet for the whole word. `"perLetter": true` gives every letter and emoji a sheet of its own.
- Emoji and colour fonts keep their colours unless the text target says `"preserveColors": false`.

### Progress

Progress counts shapes. With one shape, `0` is the sheet and `1` the shape. With a list, `0` is the first shape and the last is the length of the list minus one.

### Folding by scrolling

With `scroll: true` the paper folds on its way up to the middle of the view, and unfolds on the way back. Dragging and tapping then no longer fold it, and `autoplay` and `start` do nothing.

To hold the paper still while it folds, put it in a tall section, make it stick, and give `scroll` a selector for that section. The fold then lasts from the section's top reaching the top of the view until its bottom reaches the bottom.

```html
<section class="track">
  <fold-origami scroll=".track" label="Star">
    <svg viewBox="0 0 100 100"><path d="M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z"/></svg>
  </fold-origami>
</section>
<style>
  .track { height: 250vh; }
  .track fold-origami { position: sticky; top: 30vh; }
</style>
```

- The selector finds the closest ancestor that matches. One less than 1.25 times as tall as the view works like `true`.
- `position: sticky` needs every ancestor up to the scrolling one to leave `overflow` alone.
- On a page too short to scroll, the finished shape shows. People who ask for less motion see whole shapes only.

## Style settings

Set these in `scene`, in CSS, or in a step. The more specific place wins: **preset, then `scene`, then CSS, then steps**.

| In `scene` and steps | CSS property | Values | Meaning |
| :-- | :-- | :-- | :-- |
| `paper` | `--fold-face` | colour | The side the finished shape shows |
| `back` | `--fold-back` | colour | The other side; the start sheet lies with it facing up |
| `shading` | `--fold-shading` | `0` to `1` | Shading at creases |
| `light` | `--fold-light` | `0` to `360` | Direction of the light, in degrees |
| `ambient` | `--fold-ambient` | `0` to `1` | Light that reaches every face |
| `shadow` | `--fold-shadow` | `0` to `1` | Shadow in valley folds |
| `lines` | `--fold-lines` | true or false; in CSS `on` or `off` | Crease lines |
| `lineWidth` | `--fold-line-width` | `0` to `4` | Width of crease lines |
| `overlay` | `--fold-overlay` | true or false; in CSS `on` or `off` | Draws the crease map over the paper |
| `thickness` | `--fold-thickness` | `0` to `4` | Light along the edge of the paper |
| `grain` | `--fold-grain` | `0` to `0.2` | Fibres in the paper |

These belong to the whole fold. Set them in `scene` only; CSS and steps cannot change them:

| Setting | Values | Meaning |
| :-- | :-- | :-- |
| `angle` | `90` to `180` | How far each fold closes |
| `seed` | whole number | Varies the paper's grain |
| `damping` | `0.1` to `1` | `1` does not bounce |
| `response` | `0.1` to `3` | Seconds the motion takes to settle, roughly |

- In `scene` and in steps, colours are six hex digits: `#a62c37`. CSS and `<fold-step>` take any opaque CSS colour; `currentColor` and `light-dark()` work in CSS only.
- In CSS, `0` to `1` settings also take percentages, and `--fold-light` takes `deg`.
- If the page's theme sets `--fold-face`, it wins over `scene.paper`. Set the property closer to the element, or use `themed: false`.
- With `preserveColors`, the drawing's colours replace `paper`.
- `stripWidth`, `squash`, `stretch`, `stagger`, `order`, `connection`, `envelope`, `panelOrder`, `panelStagger` and `custom` belong to `OrigamiText`. They do nothing here, even when the playground exports them.

### Presets

| Preset | Paper and back | Look |
| :-- | :-- | :-- |
| `crisp` | `#24304b`, `#8999bf` | Clear creases, shading `0.7`, grain `0.1` |
| `soft` | `#171b24`, `#8290aa` | No lines, shading `0.4`, light shadow |
| `plain` | `#171b24`, `#8290aa` | Two flat colours, no light or texture |
| `crease-map` | `#213ec3`, `#9baef7` | Like crisp, with the crease map on top |

While `themed` is on, the colours come from the page or fold-ui's own default paper, not from the preset. With `themed: false` they come from the preset, so the paper is blue unless you set both sides: `scene.paper` for the front and `scene.back` for the back.

### Styling from CSS

```css
fold-origami {
  height: 20rem;
  --fold-face: oklch(0.45 0.14 25);
  --fold-back: #f3e9d2;
  --fold-shading: 80%;
}
fold-origami:hover { --fold-back: #e8b04a; }
@media (prefers-color-scheme: dark) {
  fold-origami { --fold-face: #f3e9d2; --fold-back: #a62c37; }
}
fold-origami::part(canvas) { cursor: pointer; }
```

A change of theme on the page's root, or of the element's own `class` or `style`, shows at once. After any other change, such as `:hover` above or a class on a parent, call `refresh()`.

## Styling each step

`steps` work like CSS keyframes. Each one names a moment and the style or view there; everything in between is blended.

```json
{
  "targets": "<svg viewBox='0 0 100 100'><path d='M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z'/></svg>",
  "label": "Star",
  "surface": "table",
  "steps": [
    { "at": "sheet", "scene": { "back": "#f3e9d2" }, "view": { "tilt": 50, "turn": -30 } },
    { "at": "strip", "scene": { "back": "#c8553d", "shading": 0.9 } },
    { "at": "figure", "scene": { "paper": "#2d3047" }, "view": { "tilt": 0, "turn": 0 } }
  ]
}
```

| Field | Meaning |
| :-- | :-- |
| `at` | `"sheet"` (lying flat), `"strip"` (pleated into a narrow strip), `"figure"` (the finished shape), or a progress number |
| `target` | Limits a named moment to the fold of one shape, by its number |
| `scene` | Any setting from the first table above |
| `view` | `tilt` and `turn` |

| Fold | Sheet | Strip | Figure |
| :-- | :-- | :-- | :-- |
| Start sheet to a shape | `0` | `0.4` | `1` |
| One shape to the next | `0.5` | `0.3` and `0.7` | `0` and `1` |
| A shape back to the start sheet | `1` | `0.6` | `0` |

- To colour the opening, set `back`. To colour the finished shape, set `paper`.
- Name a setting in at least two steps to see it change. Where no step names it at an end of the chain, the base style holds there.
- `turn` counts on: from `0` to `360` is a full spin. `light` swings the shorter way round.
- `morphMode` `"cut"` has no strip, and a sheet only where the chain has a start sheet. Use numbers there.

## Timing each fold

On uncut paper a shape is made by many folds, one after another. What `createOrigami` returns lists them, and a target can change when each one happens.

```ts
const paper = createOrigami(canvas, { targets: { type: "svg", svg: star } });
// once onReport has been called:
const folds = paper.folds();
const second = folds[1];
const timing = paper.limit(1, second.id, { start: 0.6, length: 0.2 });
paper.update({
  targets: { type: "svg", svg: star, folds: { [second.id]: timing } },
  mark: { target: 1, fold: second.id },
});
```

| Call | Gives |
| :-- | :-- |
| `folds(target?)` | The folds that make a shape, in order. `target` is a progress stop: `1` for a single shape, the last one when left out. Empty while shapes are worked out, with `morphMode: "cut"`, and for paper that folds all at once. |
| `limit(target, fold, wanted)` | The nearest timing to `wanted` that keeps the paper from running into itself. |

Each fold has an `id`, its `kind`, its `creases` on the flat sheet, `start` and `length`, its `usual` timing, and `from` and `to`, the progress it runs between. `start` and `length` are shares of the whole fold into that target, from `0` to `1`.

- Without `folds` on a target, every fold happens when it usually does.
- `folds` in the options are held to what the paper allows, so a timing that would make it collide folds at the nearest one that does not.
- `limit` can take a tenth of a second or more on a busy shape. Call it when a slider is let go, not while it moves.
- Fold ids belong to one shape. Changing the shape, `startShape`, `morphMode` or `fidelity` gives other folds, so drop the old timings.

## The element

The shapes are the `<svg>` children, or the `text` attribute, or `targets`. One drawing folds from the start sheet. With several, the sheet folds into the first, then each into the next. Until the script runs, the page shows the drawings.

```html
<fold-origami label="Heart" tilt="40" turn="-20" surface="table">
  <svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13Z"/></svg>
  <fold-step at="sheet" back="#f3e9d2"></fold-step>
  <fold-step at="figure" paper="crimson" tilt="0" turn="0"></fold-step>
</fold-origami>
```

| Attribute | Option |
| :-- | :-- |
| `label` | `label`; without it `aria-label`, the text, or the first drawing's `<title>` |
| `text`, `font`, `font-weight` | A text shape, its font family and weight |
| `targets` | `targets`, as JSON |
| `start-shape` | `startShape` |
| `mode` | `morphMode` |
| `surface`, `preset` | The same options |
| `tilt`, `turn` | `view` |
| `orbit`, `autoplay` | On when present, off with `"false"` |
| `colors` | `preserveColors` |
| `tolerance`, `max-panels` | `fidelity` |
| `scroll` | `scroll`: alone, or with a selector as in `scroll=".track"` |
| `progress` | `progress` |

`<fold-step>` takes `at`, `target`, `tilt`, `turn` and the style settings: `paper`, `back`, `shading`, `light`, `ambient`, `shadow`, `lines`, `line-width`, `overlay`, `thickness`, `grain`. Write its closing tag; HTML has no self-closing elements.

Paper settings are not attributes of `<fold-origami>` itself: use CSS. What attributes cannot say, such as `scene`, goes in the `options` property, which wins over attributes:

```ts
const el = document.querySelector("fold-origami")!;
el.options = { scene: { damping: 0.72, response: 0.6 } };
el.addEventListener("foldstep", (e) => console.log((e as CustomEvent).detail.step));
```

| | |
| :-- | :-- |
| Events | `foldstep` (`detail.step`), `foldreport` (the report), `foldview` (`detail.tilt`, `detail.turn`); all bubble |
| Methods | `play()`, `reverse()`, `toggle()`, `stepTo(n)`, `seek(progress)`, `pause()`, `refresh()`, [`folds(target)`, `limit(target, fold, wanted)`](#timing-each-fold) |
| Properties | `options`, `progress`, `maxProgress`, `animating`, `ready`, `report`, `problems` |

`createOrigami` returns the same methods, plus `update(change)` and `destroy()`. An option set to `undefined` in `update` goes back to its default.

People can drag the paper to fold it, tap it, or press Enter or Space. With `orbit`, dragging and the arrow keys look around, and Home goes back. With reduced motion turned on in the system, folding fades instead of moving.

### While shapes are worked out

Shapes not seen before are worked out in a background thread, so the page keeps running. Until they are there:

- `ready` is `false`. A flat start sheet is shown, or after a change the paper from before.
- `play()`, `reverse()`, `toggle()`, `stepTo()`, a tap and `autoplay` are remembered and done once the shapes are there. `seek()` and `pause()` act at once.
- `report` is `undefined` while the flat sheet stands in. `onReport` (`foldreport`) is called when the real shapes are there.

The thread is a file of its own, `solver-worker.ts`, which Next.js, Vite and webpack 5 bundle by themselves. A page with a content security policy has to allow it, usually with `worker-src 'self'`. Where it cannot start, the page does the work itself and is held up meanwhile.

A shape that takes long is shared by several threads, one fewer than the computer has cores and at most 4. They are started only for such a shape and let go when idle. The fold is the same with any number. To set the number for the whole page, before the first paper is made:

```ts
import { optimize } from "@/lib/fold-ui/origami/sdk";

optimize({ threads: 8 }); // or 1 to share nothing
```

## Examples

A word in a font from the page, seen from an angle:

```json
{
  "targets": { "type": "text", "text": "折り紙", "font": { "family": "Noto Serif JP, serif", "weight": 700 } },
  "label": "Origami",
  "preset": "soft",
  "view": { "tilt": 35, "turn": 15 },
  "autoplay": true
}
```

A chain from an emoji to a word and back to the sheet, with a colour for one fold only:

```json
{
  "targets": [{ "type": "standard", "shape": "square" }, "🦊", "FOX", { "type": "standard", "shape": "square" }],
  "label": "Fox",
  "steps": [
    { "at": "strip", "target": 2, "scene": { "back": "#e8b04a" } },
    { "at": "figure", "scene": { "back": "#d9d3c4" } }
  ]
}
```

Fixed colours that ignore the page's theme, with a springy fold:

```json
{
  "targets": "<svg viewBox='0 0 100 100'><circle cx='50' cy='50' r='34' fill='none' stroke='#000' stroke-width='20'/></svg>",
  "label": "Ring",
  "themed": false,
  "preset": "crisp",
  "scene": { "paper": "#a62c37", "back": "#f3e9d2", "grain": 0.15, "damping": 0.72, "response": 0.6 }
}
```

## Check your work

Settings that cannot be used are left out without an error, so ask what is wrong:

```ts
import { checkOrigami } from "@/lib/fold-ui/origami/check";

checkOrigami({ targets: "Hi", scene: { shadng: 1 } });
// ["scene.shadng is not an option. Did you mean shading?"]
```

- An empty list means every setting has an effect.
- For an element, read `element.problems`.
- `optionsSchema` in the same file is a JSON Schema of the options, also at <https://fold-ui.cedrake.dev/origami.schema.json>.
- `report.warnings` lists what could not be folded or had to be simplified.

## Saved folds

A drawing or a word that never changes can have its fold worked out once, when you build the site. The page then plays the saved fold with a much smaller player: no solver, no solver thread and no solving on the visitor's device.

Use a saved fold for SVG drawings and words that are fixed when you publish. Use the full engine for anything that changes on the visitor's device: typed text, an editor, a drawing that is chosen or fetched at run time. Emoji also need the full engine.

Install the player and the save command:

```sh
npx shadcn@latest add https://fold-ui.cedrake.dev/r/saved-origami.json https://fold-ui.cedrake.dev/r/save-folds.json
```

In a new project, run `npx shadcn@latest init` first, and see [the questions `add` asks](#install).

`saved-origami` holds the React component too. `createSavedOrigami` alone needs `lib/fold-ui/origami/` and `lib/fold-ui/paper.ts`, and no package. Without React you can delete `components/ui/saved-origami.tsx` and, in `lib/fold-ui/`, `origami-stage.tsx`, `fold-primitives.tsx` and `fold-motion.ts`, and you do not need `clsx` or `tailwind-merge` for them. Leave `lib/utils.ts`, which shadcn's own components use. The `--fold-*` entries added to `globals.css` set the paper's colours; with `themed: false` and your own `scene` colours you can remove them.

List the drawings in a JSON file. `svg` is SVG markup, or a `.svg` file beside the list. `options` is optional and takes the solve options `startShape`, `fidelity` and `preserveColors`.

```jsonc
[
  { "name": "star", "svg": "star.svg" },
  { "name": "logo", "svg": "logo.svg", "options": { "preserveColors": true } }
]
```

### Words

A word takes `text` and a `font` file in place of `svg`:

```jsonc
[
  { "name": "hello", "text": "Hello", "font": { "file": "fonts/GreatVibes.ttf", "weight": 400, "style": "normal" } }
]
```

`file` is relative to the list; `weight` and `style` default to `400` and `"normal"`. A font name alone is refused, because it depends on the computer. The file must be a TTF, OTF, WOFF or WOFF2 with one font in it; a font collection is refused.

The command also stops when the file does not have what the entry asks for, so that nothing is folded from another font or from a face the browser makes up:

- A character of the text is missing. The command reads the file's character table. A character counts when the font has it, or has it composed or in its parts (`é`, or `e` and the accent). Spaces and invisible characters need nothing.
- `weight` is 600 or more and the file is a lighter face. A browser would thicken it, so give the bold file.
- `weight` is outside the range of a variable font.
- `style` is `"italic"` or `"oblique"` and the file is neither, with no `ital` or `slnt` axis. Give the italic file.

It stops too when the browser draws part of the word with another font, or when the file does not load. A refused word writes no file.

The command draws each word in headless Chromium and writes `<name>.drawing.json`, then works out `<name>.fold.json` from that file. Commit both. The drawing records the text, weight, style and a hash of the font file; while these match the entry it is used again, and no browser starts. Only the build reads it: your page imports the fold alone, so the visitor needs neither the font file nor the solver. The drawing file does not notice a new version of fold-ui or Chromium. Delete it to draw the word again.

Drawing a word needs Playwright and its Chromium in your project:

```sh
npm install -D playwright && npx playwright install chromium
```

`--check`, a list of SVG drawings, and words whose drawings are already committed need neither. `--check` compares each drawing file with its entry and font file, then works the fold out again from the committed drawing, so it gives the same answer on every computer.

Both files hold the outlines of your letters, so the font's licence must allow that.

### Saving and playing

Run the save command and commit the `<name>.fold.json` files it writes beside the list. It needs Node 22.15 or later, and prints the paper faces, size and gzip size of each fold.

```sh
node scripts/save-folds.mjs folds/folds.json
node scripts/save-folds.mjs folds/folds.json --check   # exits 1 if a saved file is out of date
```

In React:

```tsx
import { SavedOrigami } from "@/components/ui/saved-origami";
import star from "./folds/star.fold.json";

<SavedOrigami fold={star} label="Star" autoplay />;
```

It takes the props of `OrigamiFigure`, without `targets` and `startShape`, including `fallbackSvg`. With `themed`, the CSS `--fold-*` properties set the look, as they do for `<fold-origami>`.

A word is not labelled for you: pass it as `label`, as above.

Without React, `createSavedOrigami(canvas, { fold: star })` from `lib/fold-ui/origami/saved-origami` returns the same controller as `createOrigami`, and takes the options that affect playback: `surface`, `preset`, `scene`, `steps`, `view`, `orbit`, `scroll`, `progress`, `start`, `mark`, `themed`, `autoplay`, `label` and the callbacks. [`themed` and the colours](#presets) work as they do there.

### From one saved shape to the next

A saved fold goes from the flat sheet to one shape. It cannot fold one saved shape straight into another. On a page that scrolls, open the first shape to flat, swap the fold, then fold the next. The flat sheet shows the back, so keep `scene.back` and `startShape` the same and the swap is not seen.

```ts
const origami = createSavedOrigami(canvas, {
  fold: star,
  progress: 1,
  themed: false,
  scene: { paper: "#56687a", back: "#efe4cc" },
});

// `section` is tall, and the canvas inside it is `position: sticky`.
addEventListener("scroll", () => {
  const box = section.getBoundingClientRect();
  const t = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
  origami.update({ fold: t < 0.5 ? star : heart, progress: Math.abs(2 * t - 1) });
});
```

Limits:

- SVG drawings and words. Emoji are refused. A sign such as `©` or `™` is kept when the font file has it.
- A word is folded as one drawing in one colour. It cannot be saved letter by letter; for separate letters, give each an entry of its own.
- Fold mode only. Cut mode is refused.
- There is no `<fold-origami>` attribute for a saved fold.
- A player reads one format version. After an update that changes it, run the save command again. Until you do, the player says so in the console and the component keeps showing `fallbackSvg`.
- A drawing with more than 10,000 paper faces animates slowly; the command warns you. [Lower the count](#too-many-paper-faces).
- Saving does not make the animation faster. Long or ornate words animate slowly on phones. On a desktop slowed six times, "Hi" in Geist Regular (about 12,000 paper faces) ran at about 40 frames a second, "Hello" (about 209,000) at about 18, and "Hi" in Shippori Mincho 600 (about 1.4 million) at about 8. A real phone is likely slower, and very ornate words slower again.
- What helps: fewer letters, or a plainer font. For the serif word above, `"startShape": "strip"` raised 8 frames a second to 13; it changed nothing for "Hello" in Geist. In `fidelity`, `tolerance` applies to SVG only, and `maxPanels` changes a word only when its outlines have more points than four times `maxPanels` (at least 400): they are then thinned. Five saved letters playing at once are no faster than the whole word.

### Too many paper faces

For an SVG drawing the outline decides the count. Use fewer points and straight edges. Measured on one-colour drawings with the default options:

| Outline | Paper faces | Change | Paper faces after |
| :-- | --: | :-- | --: |
| Cloud drawn with curves | 8,113 | redrawn with 11 points and straight edges | 759 |
| Cloud drawn with curves | 8,113 | `"fidelity": { "tolerance": 0.02 }` | 2,135 |
| Leaf drawn with curves | 22,523 | redrawn with 9 points and straight edges | 7,623 |
| Leaf drawn with curves | 22,523 | `"fidelity": { "tolerance": 0.02 }` | 7,221 |
| Star with 20 tips | 4,711,279 | 5 tips | 627 |

A higher `tolerance` (up to `0.05`) makes curves coarser, so look at the result. It does nothing for straight edges. `maxPanels` did not lower the count for any of these. The count can jump with a small change, so save again and read the number the command prints.

## Limits

- Paper does not pass through itself while letters, emoji and shapes fold: creases close one after another, in an order worked out once per shape, and a crease with no free path stays flat. This holds at the default `angle` of `180`, though in a very busy shape two pieces can still graze for a frame. At smaller angles paper can still cross, since it never lies flat between folds. The parts of an emoji are separate sheets and may overlap each other.
- `image`, `text`, `foreignObject`, filters and patterns inside an SVG are not folded; turn text into paths or use a text shape. Gradients become one colour. Soft masks get a hard edge.
- A drawing keeps at most seven colours.
- A drawing may have up to 400,000 characters, 2,000 shapes and 40,000 points.
- Working out a drawing takes from half a second to several seconds, and very busy ones, such as dozens of crossing lines, can take minutes. This happens [in the background](#while-shapes-are-worked-out), one shape after another, so many complex drawings on one page wait for each other.
- Holes come from folding alone, so a small gap can stay visible in them.
- Separate parts of a drawing are joined by standing paper that is edge-on from straight above. The last step of the fold pleats that paper down, so the parts end up almost on one level and stay together when you `tilt` them. From straight above the joining paper shows only while it is pleated; tilted, it stays as low strips between the parts. A drawing with dozens of parts keeps a little more depth between them, and draws slower from that step on.
- `OrigamiText`, the letter-by-letter React component, has no `view`, `surface` or `steps`. Use a text shape instead.
