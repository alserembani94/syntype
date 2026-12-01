# Round: process setup (1 December 2026)

Putting the decisions of the 1 December process retrospective into the repo. Deleted when the round ends; anything left goes to `docs/backlog.md`.

| Item | Owner | Files | Status |
| --- | --- | --- | --- |
| `check:changed`, `check:live`, CLAUDE.md path test, CI on every branch, promo template | agent (scripts) | `scripts/`, `package.json`, `.github/`, `knip.jsonc`, one new test | merged (2 review rounds) |
| Skills: evaluate-codebase, fix-round, release, promo, add-language, add-theme | agent (skills) | `.claude/skills/` | merged (3 review rounds) |
| Slim CLAUDE.md, reasons into docs; backlog format; changelog; this file | lead | `CLAUDE.md`, `docs/` | done, for Atif's review |
| Checks re-evaluated: `check:pages`, render guard as a test, measurements on demand, retire `bench:keys` and `report:size` | agent (scripts) | `scripts/`, one browser test | merged |
| Update check names in CLAUDE.md and the skills | lead | `CLAUDE.md`, `.claude/skills/` | done |
| Fix knip (unused `Routes`, `ReportReason`) and tailwind.test (`lowercase`), from the maintenance round | lead | maintenance files | done |
| Time every check, confirm the tiers with numbers | lead | `docs/performance.md` | done |
| Tooling: lint plugins, type-aware lint, pre-push hook, Worker types, Dependabot, fast-check, `measure:*`, oxfmt; three forged-run exploits closed | agent (tooling) | `package.json`, lint config, `.githooks/`, `.github/`, `worker/lib/runcheck.ts` | merged (3 review rounds) |
| Review loop per branch, merge, `npm run verify`, merge review | lead | all | next |
| Release with the maintenance round (owed checks first) | lead | all | after |

Notes for the release:
- The tooling commits' trailers read `Squashed from process-tooling (<range>) at <sha>`, not the exact `Squashed from <branch> at <sha>` that cleanup greps for, so cleanup won't list `process-tooling` by itself; remove it by hand after checking `git cherry` (merge review M-5).
- Confirm Workers Builds' deploy command is `npm run deploy`, so migration 0007 applies before the code (merge review M-4).
