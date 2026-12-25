# components

The index and stage on `/`: 71 entries in collapsible groups, one on screen at a time, chosen by the URL hash.

## Sub-features

- The index lists 71 entries, none twice.
- Arrow keys move through the index and each component appears on the stage.
- A link such as `/#calendar` opens that component.
- `/llms.txt` includes both the origami element and `fold-foundation`.
- No sideways scrolling at 1440px or 390px, and no console errors.

## How to get to it (user POV)

Choose **Components** in the header of the landing page, or go to `/#components`. `/sdk` redirects to `/`.

## Driving it with Playwright

- The index: one tablist per group; all tabs are `.d-item[role="tab"]`. Tab ids are `t-<id>`.
- Closed groups hide their tabs: open the group's `.d-group-toggle` before clicking.
- The stage: `#stage[aria-labelledby="t-<id>"] .d-face`.

## Gotchas

- Text and Figure load after the fold finishes, so wait for the stage to have a child.
- `scripts/e2e-sdk.mjs` in the repository checks each component's keyboard use.
