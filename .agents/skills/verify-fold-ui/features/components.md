# components

The index and stage on `/`: 18 components in five groups, one on screen at a time, chosen by the URL hash.

## Sub-features

- The index lists 18 components.
- Arrow keys move through the index and each component appears on the stage.
- A link such as `/#calendar` opens that component.
- `/llms.txt` includes both the origami element and `fold-foundation`.
- No sideways scrolling at 1440px or 390px, and no console errors.

## How to get to it (user POV)

Choose **Components** in the header of the landing page, or go to `/#components`. `/sdk` redirects to `/`.

## Driving it with Playwright

- The index: `getByRole("tablist", { name: "Components" })`. Tab ids are `t-<id>`.
- The stage: `#stage[aria-labelledby="t-<id>"] .d-face`.

## Gotchas

- Text and Figure load after the fold finishes, so wait for the stage to have a child.
- `scripts/e2e-sdk.mjs` in the repository checks each component's keyboard use.
