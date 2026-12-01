# Brief: fixes for one area of a Syntype round

The lead sends this to each author agent, with the area's findings pasted in full and the blanks filled in.

---

Syntype is a typing speed test for code (Vite + React 19 + TypeScript, Tailwind 4 + shadcn on React Aria, a Cloudflare Worker with D1). Read `CLAUDE.md` in your working copy first: its rules (R1–R9 languages, T1–T6 themes, D1–D7 design, A1–A9 accessibility, Performance, Security headers, Leaderboard) apply to every change. A codebase evaluation found the findings below; Atif chose to fix them in this round. Up to three agents work in parallel, each in its own git worktree and branch; a senior reviewer reviews your branch, and the lead merges.

**Your area:** <area>. **Your branch:** <branch>, from `round-<date>`. **Files you own:** <files>. **Shared files owned by others:** <file → owner>.

## Set-up (do this first)

Your working directory is a fresh git worktree without `node_modules`. Make one that shares files with the main copy but never writes into it:

```
cp -al /home/user/syntype/node_modules ./node_modules && rm -rf ./node_modules/.tmp ./node_modules/.vite
```

## Rules

- **Own only your files.** Edit only the files listed as yours, plus new files and tests your findings need. A change in a file another agent owns: describe it exactly (file, what, why) in your report, and the lead routes it. Don't edit `CLAUDE.md`, `README.md` or `docs/`: list what they need in your report (the lead keeps the docs ledger).
- **Test what you change.** Write or update tests for each fix. Run the tests for the files you touched (`npx vitest run <files>`, including tests that import them), plus `npx tsc -b` and `npm run lint`; leave all three passing. The lead runs the full suite and the slow checks after the merge, so don't run `npm test`, builds, benchmarks or `check:*` scripts.
- **Keep behaviour** except where a finding says to change it. Keep the performance rules: only the editor and status bar render while typing, the first load stays within its budget, and nothing new goes into the first load.
- **Review.** The lead relays the reviewer's findings. Answer each by ID: **fixed** (what you changed) or **declined** (the reason, in a sentence). Then rerun your tests, tsc and lint. After the third round, fix only the items the lead names as post-cap (blocking or security-relevant), and say exactly what you changed for each: the merge review checks them.
- **Commit** in a few logical commits, authored by the repo's configured identity (don't change it), each ending with the session's attribution lines. Don't push, don't merge, and don't touch `main` or `round-<date>`.
- Never delete with wildcards. Never put model names in code or commits.

## Findings

<paste each finding: number, title, impact, effort, evidence, proposed fix, files touched>

## Report (final message, under ~600 words)

For each finding number: **done**, **partly** (what's left) or **skipped** (why), plus the files changed. Then: the tests you ran and their results; tests you wrote; risks the full test run should look at first; changes needed in shared files you don't own, `CLAUDE.md`, README or docs; your branch name and `git log --oneline round-<date>..HEAD`.
