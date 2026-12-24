---
name: verify-fold-ui
description: Build and run the fold-ui site (production build on a free port), drive it like a visitor with Playwright (front page and its components, palette switch, component demos, origami text and SVG folds, playground), and keep screenshots plus a pass/fail report. Use before claiming any UI change to fold-ui works, or when asked to run, screenshot, or check the app in a browser.
---

# verify-fold-ui

Launches fold-ui and drives it through the same controls a visitor uses. Every check is an observable behaviour: an element renders, a fold reaches its end state, the palette changes the page ground, a letter seals after copying. Screenshots and a report are kept as evidence.

Run it from the repo root. The owner can run it from either path:

```sh
.agents/skills/verify-fold-ui/scripts/verify.sh run
.claude/skills/verify-fold-ui/scripts/verify.sh run     # same script via the symlink
```

Both resolve to the same files. The script finds its own directory with `pwd -P`, so the symlink works from any working directory.

## Launch

`verify.sh run` does these steps in order:

1. `pnpm build` (skip with `--no-build`). Output goes to `.verification/fold-ui/<run-id>/build.log`.
2. Picks a free loopback port with Node (`net` listen on port 0). Nothing is hard-coded, so it never collides with a dev server you already have running on 3100.
3. Starts `pnpm exec next start -H 127.0.0.1 -p <port>` in its own process group, with `set -m`. The server log goes to `server.log` in the evidence directory.
4. Polls `http://127.0.0.1:<port>/` for up to 60 seconds. If the server exits or never answers, the run stops and points at `server.log`.

`next start` runs the production build. `next dev` is deliberately not used: it rewrites the auto-generated blocks in `AGENTS.md` and the output is not what ships.

Options:

- `--feature <slug>` (repeatable): run only the named feature. Slugs are in `features/README.md`.
- `--no-build`: reuse the existing `.next`. Only safe when `.next` came from the current checkout.
- `--port <n>`: use a fixed port. The run fails before building if anything already listens on that port, so a foreign server can never stand in for fold-ui.

## Doctor

Read-only. Starts nothing and changes nothing:

```sh
.agents/skills/verify-fold-ui/scripts/verify.sh doctor
.agents/skills/verify-fold-ui/scripts/verify.sh doctor --url http://127.0.0.1:3100
```

It checks that `node` and `pnpm` exist, that `node_modules/playwright` is installed, that `.next/BUILD_ID` exists (a build is present), and that Playwright's Chromium is installed. It also reports how many palettes `lib/themes.ts` defines. With `--url`, it also checks that a server answers there.

If Chromium is missing: `pnpm exec playwright install chromium`.

## Drive

`scripts/drive.mjs` opens a headless Chromium context per feature (1280×900 unless a journey asks for another width) and runs the journeys in `scripts/journeys.mjs`. Journeys use only what a visitor can reach:

- roles and accessible names (`getByRole("button", { name: "Unread" })`, `nav[aria-label="Main"]`, `[role="menuitemradio"]`);
- visible text and labels (`getByLabel("Your text")`, "Hide details");
- stable `data-slot` hooks where the registry already sets them (`viewport-unfold-sheet`, `scroll-fold-flap-wrap`, `origami-svg-toggle`);
- the state a visitor sees: `aria-pressed`, `aria-expanded`, `aria-current`, `data-theme` on `<html>`, `localStorage["fold-ui:theme"]`, the canvas picture.

Folds are checked by sampling the canvas. A fold counts as "animated" when the picture changes at least once, and "settled" when it holds still for four samples in a row. Sheets count as "flat" when their computed transform is `none` or identity.

Selectors that depend on copy are kept to the copy the site actually shows. If a label changes, update the journey and the matching feature file together.

To add a check: add it to the feature's journey in `scripts/journeys.mjs`, then add a line for it under the feature's "Sub-features" in `features/<slug>.md`.

## Evidence

Every run writes to `.verification/fold-ui/<run-id>/` at the repo root. The directory is git-ignored.

| File | What it is |
| --- | --- |
| `report.md` | Table of every check (pass/fail, feature, detail) and the screenshot list |
| `checks.json` | The same results, machine-readable |
| `screenshots/<feature>-<name>.png` | Screenshots taken by the journeys |
| `drive.log` | Each check as it ran |
| `server.log` | `next start` output |
| `build.log` | `pnpm build` output (not written with `--no-build`) |

A run passes only when `result: PASS` is printed and `checks.json` has `failed: 0`. The process exits 0 on pass and 1 on any failed check. A crash inside a journey counts as a failed check.

Evidence survives cleanup. Only the scratch directory and the server are removed.

## Cleanup

Cleanup runs on every exit path (EXIT trap in `verify.sh`), including failures and Ctrl-C:

- The server is stopped by the pid the script recorded when it started it. The script signals that process group only after checking that the pid leads its own group. It never kills by name and never touches processes it did not start.
- The scratch directory `${TMPDIR:-/tmp}/verify-fold-ui-<run-id>` is removed.
- `.verification/fold-ui/<run-id>/` is kept.

If a run was killed hard (`kill -9` on the script itself), the trap cannot run. Clean up the recorded pid by hand:

```sh
.agents/skills/verify-fold-ui/scripts/verify.sh cleanup "${TMPDIR:-/tmp}/verify-fold-ui-<run-id>"
```

`cleanup` only removes a `verify-fold-ui-<run-id>` directory directly under `${TMPDIR:-/tmp}`. It refuses any other path, including symlinks, so a mistyped argument cannot delete anything else.

## Helpers

| Script | Purpose |
| --- | --- |
| `scripts/verify.sh` | Entry point: `run`, `doctor`, `cleanup` |
| `scripts/drive.mjs` | Playwright runner: launches Chromium, runs journeys, writes evidence. `--doctor` for the read-only Chromium check. Run it directly with `--base <url> --evidence <dir> [--feature <slug>]` |
| `scripts/journeys.mjs` | One journey per feature (`FEATURES` array) |
| `features/README.md` | Index of features, with the journey slug and what each covers |

`drive.mjs` has no `--help`. Its arguments are `--base`, `--evidence`, `--feature` (repeatable) and `--doctor`, parsed at the top of the file.

## Features

Index: [`features/README.md`](features/README.md). One file per feature, each with: Sub-features, How to get to it (user POV), Driving it with Playwright, Gotchas.

## Gotchas

- `pnpm build` replaces `.next`. Do not run `verify.sh run` while another build or a server from this checkout is using `.next`. Run one at a time.
- `scripts/e2e.mjs` (`pnpm e2e`) is the older browser check against a server you start yourself. It stays as is. This skill does not replace it; run both when a change touches layout or accessibility.
- Playwright's Chromium must be installed (`pnpm exec playwright install chromium`). The doctor command reports whether it is.
- Scrolling a fold section in starts its intro fold. Clicking during the intro reverses it. The journeys wait for the intro to settle before they click.
- Verification covers the production build only. Hot-reload issues in `next dev` are not visible here.
- `/origami-lab` is not covered by any journey yet (see `features/origami-text.md`).

## Maintenance

To keep this skill in step with the site, use `/maintain-verification-skill`. That skill is not installed in this environment, so until it is, update this file and the feature files by hand when a journey or a route changes.
