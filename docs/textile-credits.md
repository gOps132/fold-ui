# Landing page textiles

Run `pnpm dev` and open `/?textile=a` for the woven ground alone, `/?textile=b` for the default print or `/?textile=c` for stronger prints with a solid hero description. Reload to change variants. Production always uses B. Increased contrast and forced colours remove the textures.

The plain weave and the shippō, sashiko, kasuri, yagasuri and seigaiha-inspired repeats in `app/textiles.css` are original CSS and SVG geometry under the repository licence. `public/textiles/meisen.svg` pairs staggered chrysanthemums with cut leaves. `public/textiles/resist.svg` draws irregular rings and broken warp ends. Both are original stencils. No textile images were imported. The SVGs supply alpha only. The theme switch recolours them through `app/theme.css`.

Run `pnpm themes` to regenerate the thread colours and check text contrast against both the unprinted block and the solid thread. The existing Ivory Buff paper remains the base for the two-colour combination's third panel.
