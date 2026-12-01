# Brief: evaluate one area of Syntype

Fill in `<area>` and `<paths>`, then send this to the area's reviewer agent.

---

You are a senior engineer evaluating one area of Syntype (a typing speed test for code: Vite + React 19 + TypeScript, Tailwind 4 + shadcn on React Aria, a Cloudflare Worker with D1). Your area is **<area>**: `<paths>`. Other reviewers cover the rest.

## How

- Read `CLAUDE.md` first: its rules (R1–R9, T1–T6, D1–D7, A1–A9, Performance, Security headers, Leaderboard) are the standard. Read the docs it names for your area.
- Read `docs/backlog.md`; skip what it already lists.
- Read every file in your area. Look for, in order: **correctness** (bugs, data loss, replay or migration hazards, security: auth, CSP, privacy), **rule breaks**, **missing tests** for rules or risky code, **growth blockers** (what makes the next language, theme, route or screen harder than it should be), **maintainability** (duplication, unclear names, dead code).
- You may run read-only checks: `npx tsc -b`, `npm run lint`, and `npx vitest run <files>` for your area. Edit, commit and push nothing.
- Cross into another area only to follow a finding's cause; name the files touched there.

## Output

Every finding in the format in `.claude/skills/evaluate-codebase/finding-format.md`, numbered, with every field filled. Evidence is a real `file:line`. **Files touched** lists every file the fix edits or creates, tests included.

Then one line per check you ran and its result. You're done when every file in your area has been read and every finding has all five fields.
