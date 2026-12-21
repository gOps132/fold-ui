<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Verification

Before you claim a UI change works, run the fold-ui verification skill. It builds the app, starts it on a free port, drives the landing page, the origami engine and the component demos like a visitor, and writes screenshots and a report:

- Skill: `.agents/skills/verify-fold-ui/SKILL.md` (feature docs in `.agents/skills/verify-fold-ui/features/`)
- Entry script: `.agents/skills/verify-fold-ui/scripts/verify.sh run`

Evidence lands in `.verification/fold-ui/<run-id>/` (git-ignored). Read its `report.md` and look at the screenshots before you say the change works.
