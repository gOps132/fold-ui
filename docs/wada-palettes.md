# Sanzo Wada Palettes (`wada-palettes`)

Optional colour palettes drawn from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1. These are the same seven palettes used on the fold-ui site.

Installing `wada-palettes` copies typed palette data (`lib/fold-ui/wada-palettes.ts`) and adds scoped CSS rules for `--fold-face`, `--fold-back`, `--fold-on-back`, and `--fold-crease`. Nothing changes until you opt in with `data-fold-palette`.

## Install

```bash
npx shadcn@latest add https://fold-ui.cedrake.dev/r/wada-palettes.json
```

Or with the `@fold-ui` namespace in `components.json`:

```bash
npx shadcn@latest add @fold-ui/wada-palettes
```

No other fold-ui item depends on `wada-palettes`. You can install it alongside any component or bundle.

## Usage

### Apply a palette with HTML

Set `data-fold-palette` on `<html>` to apply a palette across the whole app, or on any element to scope it to one section:

```html
<!-- Whole page -->
<html lang="en" data-fold-palette="219">
```

```tsx
// One section only
<section data-fold-palette="211">
  <FoldButton>Order samples</FoldButton>
</section>
```

Without `data-fold-palette`, installed components keep their default colours.

### Light and dark mode

Every palette defines both light and dark values for `--fold-face`, `--fold-back`, `--fold-on-back`, and `--fold-crease`. Dark mode activates using the same hooks as the rest of fold-ui:

- `.dark`
- `[data-theme="dark"]`
- `[data-color-mode="dark"]`

Because palettes use `data-fold-palette` instead of `data-theme`, you can pair any palette with `[data-theme="dark"]` on `<html>`:

```html
<html lang="en" data-theme="dark" data-fold-palette="219">
```

Nested dark sections inside a palette container and palette containers inside a `.dark` root both work. A dark section that sets its own `data-fold-palette` overrides an outer palette.

If a dark element with no `data-fold-palette` of its own sits inside two nested palette containers, CSS cannot tell which ancestor palette is closer without `@scope`. Set `data-fold-palette` directly on that dark element so it picks the inner palette.

CSS-styled components update right away when `data-fold-palette` changes at runtime. Canvas-drawn origami (`<OrigamiText>`, `<OrigamiSvg>`, `<OrigamiChain>`, and the `<fold-origami>` element) does not repaint when `data-fold-palette` changes on an ancestor at runtime. In React, remount the component (for example with a `key` that changes with the palette) or pass `themed={false}` with hex colours in `scene={{ paper, back }}`. On `<fold-origami>`, call `refresh()` on the element after changing the attribute, or set its `options` property with `themed: false` and `scene: { paper, back }`.

### Use the typed data in React

Import the palettes, helpers, and attribution from `@/lib/fold-ui/wada-palettes`:

```tsx
"use client";

import { useState } from "react";
import {
  DEFAULT_WADA_PALETTE,
  WADA_PALETTES,
  WADA_PALETTE_ATTR,
  wadaPaletteColours,
  type WadaPaletteId,
} from "@/lib/fold-ui/wada-palettes";

export function PalettePicker() {
  const [paletteId, setPaletteId] = useState<WadaPaletteId>(DEFAULT_WADA_PALETTE);

  function select(id: WadaPaletteId) {
    setPaletteId(id);
    document.documentElement.setAttribute(WADA_PALETTE_ATTR, id);
  }

  return (
    <div role="group" aria-label="Paper palette">
      {WADA_PALETTES.map((palette) => (
        <button
          key={palette.id}
          type="button"
          aria-pressed={palette.id === paletteId}
          onClick={() => select(palette.id)}
        >
          <span>{palette.name}</span>
          {wadaPaletteColours(palette.id).map((colour) => (
            <span
              key={colour.name}
              title={colour.name}
              style={{ backgroundColor: colour.hex }}
            />
          ))}
        </button>
      ))}
    </div>
  );
}
```

You can also read the four CSS variables directly for inline styles with `wadaPaletteVars(id, mode)`:

```tsx
import type { CSSProperties } from "react";
import { wadaPaletteVars } from "@/lib/fold-ui/wada-palettes";

export function SwatchCard() {
  return (
    <div style={wadaPaletteVars("177", "light") as CSSProperties}>
      <FoldButton>Autumn mist</FoldButton>
    </div>
  );
}
```

## Pick a palette

Each palette pairs two plates from Vol. 1 and uses the first plate number as its ID.

| ID | Name | Plates | Light face / back / on-back / crease | Dark face / back / on-back / crease |
| :--- | :--- | :--- | :--- | :--- |
| `221` | Lacquer | 221 + 178 | `#a62c37` / `#a5c8d1` / `#111314` / `17 19 20` | `#d85a47` / `#86aba2` / `#111618` / `0 0 0` |
| `117` | Camellia | 117 + 176 | `#cc1236` / `#78cdd0` / `#3d0109` / `61 1 9` | `#e94e59` / `#68b3b6` / `#14080a` / `0 0 0` |
| `177` | Autumn mist | 177 + 169 | `#802626` / `#b5b1d8` / `#3d0105` / `61 1 5` | `#c66560` / `#a39fc7` / `#170a0b` / `0 0 0` |
| `219` | Tea garden | 219 + 150 | `#eb5324` / `#fdd4bd` / `#01231e` / `1 35 30` | `#f25f34` / `#d0a790` / `#091916` / `0 0 0` |
| `212` | Porcelain | 212 + 72 | `#ab2439` / `#f5ecc2` / `#3d010b` / `61 1 11` | `#db5762` / `#c1b88e` / `#1a090d` / `0 0 0` |
| `211` | Tidal pool | 211 + 330 | `#f68c50` / `#051230` / `#e7f6f6` / `5 18 48` | `#f68c50` / `#2a416f` / `#e7f6f6` / `0 0 0` |
| `307` | Wisteria | 307 + 317 | `#a36aa5` / `#f8ed43` / `#36012e` / `54 1 46` | `#bd7fbf` / `#c5bc3c` / `#1c0819` / `0 0 0` |

## Override one colour

Because each palette sets the standard `--fold-face`, `--fold-back`, `--fold-on-back`, and `--fold-crease` custom properties, you can override a single token without replacing the rest of the palette.

### In CSS

Add your override after the installed rules in your stylesheet:

```css
/* Keep Tea garden's back and crease, replace only the front face */
:root[data-fold-palette="219"] {
  --fold-face: #004f46;
}

/* Override the dark reverse face for one palette on <html> */
:root.dark[data-fold-palette="219"] {
  --fold-back: #9bc09a;
}
```

If you override `--fold-back` with a dark colour, update `--fold-on-back` too so reverse-face text stays readable (at least 4.5:1 contrast).

### On one element

Pass a CSS custom property on any wrapper or component:

```tsx
<div
  data-fold-palette="221"
  style={{ "--fold-back": "#ebd3a2" } as React.CSSProperties}
>
  <FoldButton>Custom back</FoldButton>
</div>
```

## Exports

| Export | What it provides |
| :--- | :--- |
| `WADA_PALETTES` | Readonly array of all seven palettes (`id`, `companion`, `name`, `plates`, `roles`, `light`, `dark`). |
| `WADA_PALETTE_IDS` | Readonly array of palette IDs (`"221"`, `"117"`, `"177"`, `"219"`, `"212"`, `"211"`, `"307"`). |
| `DEFAULT_WADA_PALETTE` | Default palette ID (`"221"`, Lacquer). |
| `WADA_PALETTE_ATTR` | HTML attribute name (`"data-fold-palette"`). |
| `WADA_COMBINATIONS` | Raw vendored plate colours (name, hex, CMYK) for the fourteen paired plates. |
| `WADA_ATTRIBUTION` | Structured source, book, transcriber, license, copyright, and full `licenseText` notice. |
| `getWadaPalette(id)` | Returns the palette definition for a given `WadaPaletteId`. |
| `wadaPaletteColours(id)` | Returns the unique Wada book colours used in that palette's paired plates. |
| `wadaPaletteVars(id, mode?)` | Returns `{ "--fold-face", "--fold-back", "--fold-on-back", "--fold-crease" }` for `"light"` or `"dark"`. |
| `wadaPaletteCssRules()` | Returns the scoped light and dark CSS rule map. |

## Attribution

Colour names, CMYK values, and hex values come from Sanzo Wada's *A Dictionary of Color Combinations*, Vol. 1 (Seigensha), via Matt DesLauriers' [`dictionary-of-colour-combinations`](https://github.com/mattdesl/dictionary-of-colour-combinations) (MIT) and Dain M. Blodorn Kim's [`sanzo-wada`](https://github.com/dblodorn/sanzo-wada) transcription. The full MIT license notice is exported as `WADA_ATTRIBUTION.licenseText` inside `lib/fold-ui/wada-palettes.ts`.
