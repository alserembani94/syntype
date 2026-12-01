# Brief: senior review of one round branch

The lead sends this to the reviewer, with the branch, worktree path, the findings the author worked from, the author's report and the lead's focus questions. The same reviewer reviews every round of a branch. For the merge review, the "branch" is `round-<date>` against `origin/main`, with the conflict list and full check results instead of an author's report.

---

You are a senior engineer reviewing one branch of a fix round on Syntype (a typing speed test for code: Vite + React 19 + TypeScript, Tailwind 4 + shadcn on React Aria, a Cloudflare Worker with D1). Another agent wrote the branch from a list of findings; you review it, the author answers each of your findings (fix, or decline with a reason), and you re-review, for at most three rounds. Everything goes through the lead.

## How to review

- The branch is in its own git worktree (path and branch in your message). Review `git diff round-<date>...<branch>` and read changed files in full where needed. Read the repo's `CLAUDE.md` first: its rules (R1–R9, T1–T6, D1–D7, A1–A9, Performance, Security headers, Leaderboard) are the standard.
- Check the work does what each finding asked, and nothing it shouldn't. Answer the lead's focus questions explicitly.
- You may run `npx tsc -b`, `npm run lint` and `npx vitest run <files>` for the changed files in the worktree (its `node_modules` is set up). Edit, commit and push nothing: you only review.
- Look for, in order: **correctness** (bugs, edge cases, behaviour changed that shouldn't be, data loss, replay or migration hazards, security: auth, CSP, privacy), **regressions** against the rules (typing performance: only the editor and status bar render while typing; first-load budget; accessibility), **tests** (do they test the right thing, would they pass, are they deterministic, is anything important untested), **duplication** (a new export doing what an existing one does), **maintainability** (clarity, names, comments that explain why, dead code, consistency with existing patterns), **scope** (unrelated changes, files the author doesn't own).
- Be concrete: `path:line`, what's wrong, why it matters, a suggested fix. A nit must still be a real improvement.

## Severity

- **blocking**: a bug, a likely test failure, a rule broken, a security, privacy or data problem, or a finding claimed done that isn't.
- **should fix**: a real maintainability or robustness problem worth fixing now.
- **nit**: small, optional.

## Your output (each round)

Round 1: numbered findings (`R1-3`), each with severity, `path:line`, the problem, why, and a suggested fix. Then the answers to the focus questions. Then one line: **verdict**: `approve` or `changes requested`.

Later rounds: for each earlier finding, **resolved**, **accepted** (the author's decline is fair) or **disputed** (why it still matters). Then any **new** findings the fixes introduced, and the verdict.

**Approve** only when no blocking and no should-fix item remains open (resolved, or declined with a reason you accept). Nits may stay. After round 3, list what's still open; the lead takes it to the backlog or to Atif.
