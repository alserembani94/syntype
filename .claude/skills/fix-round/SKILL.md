---
name: fix-round
description: Runs a fix round on Syntype — parallel author agents split by files touched, a senior review loop, lead merges onto an integration branch, then a pull request to main. Use when Atif has picked a round's scope (from evaluate-codebase, or a list of fixes across several areas).
---

# Run a fix round

Fix a chosen list of findings with parallel agents, review each branch, merge them into one integration branch and take it to `main` through a pull request. You are the **lead**: you plan, relay, merge and report; authors and reviewers are agents.

**Size:** round (process 1): the full plan once, then check-ins at each milestone (plan approved, each wave merged, merge review done, PR green).

**When not:** one fix, or several in the same few files (a small change or a feature: do it yourself); a new language or theme (`add-language`, `add-theme`).

## 1. Plan

1. Read the round file (`docs/rounds/<date>.md`) for the scope Atif chose, and `docs/backlog.md`; show Atif the backlog's top 3.
2. **Split by files touched.** Findings that share a file go to the same agent. Each hot shared file (`src/App.tsx`, `worker/lib/api.ts`, `src/seo/site.ts`, `src/routes.ts`, `src/languages/catalog.ts`, and any file three or more findings touch) gets **one owner**; other agents that need a change there describe it in their report and the owner or the lead makes it.
3. **Order by foundation.** An agent whose change others build on (a shared helper, a type, a schema) goes in the first wave. At most 3 agents run at once; the rest wait for the next wave.
4. Write the plan into the round file: each agent's findings, files and wave, and the owner of each shared file. Tell Atif the plan with the estimate and milestones, and wait for the go.

The plan is done when every in-scope finding has exactly one agent and every file has at most one agent editing it.

## 2. Integration branch

Use `round-<date>`, the branch `evaluate-codebase` created from `origin/main` with the round file on it (without an evaluation, create it from `origin/main` and commit the round file there). Commit the plan to it and push it. Every author branches from it; nothing goes to `main` until step 6.

## 3. Authors

Launch each agent of the wave in **its own git worktree**, on a branch from `round-<date>`, with [author-brief.md](author-brief.md) and its findings pasted in full (impact, evidence, proposed fix, files touched). Authors run the tests for their files, `npx tsc -b` and `npm run lint`; the full suite and slow checks run once, after the merge.

Keep a **docs ledger** in the round file: every change an author says `CLAUDE.md`, `README.md` or `docs/` needs. Authors don't edit those; you apply each entry when that area merges.

## 4. Senior review loop

For each finished branch, launch a senior reviewer with [review-brief.md](review-brief.md), the author's findings and report, and your **focus questions** (the riskiest parts you see: a replay hazard, a shared file, a test that may be flaky). A branch that touches `worker/**`, `src/lib/runcore.ts`, `src/lib/runlog.ts` or `checkRun` also gets the brief's **security lens**: its checklist (forged input, expensive patterns, limits, auth order, privacy) and the `security-review` skill. Say so in your message, so the reviewer can't miss it.

- Severities: **blocking**, **should fix**, **nit**. **Approve** only when no blocking and no should-fix item remains open; nits may stay.
- You relay every message: reviewer findings to the author, the author's answers back. The author **fixes** each item or **declines** it with a reason; the reviewer accepts or disputes each decline.
- The **same reviewer** reviews every round of a branch, so it remembers what it asked.
- **At most 3 rounds.** Open items at the cap are marked "to backlog" in the round file (they move in the close commit, step 6), and you tell Atif which. A dispute the reviewer and author don't settle goes to Atif with both sides in two lines each; the branch waits on that item only.
- **The post-cap exception.** An item open at the cap that is **blocking or security-relevant** may still be fixed by its author after round 3, without another review round. Name each such fix in the round file ("post-cap fix: R2-3, what changed"), and give the list to the merge review (step 5), which must check each one. Everything else at the cap goes to the backlog, and Atif is told.

A branch is ready to merge when the reviewer approves, or the cap is reached and each leftover is either fixed post-cap (and listed for the merge review) or marked for the backlog.

## 5. Merge

Merge approved branches into `round-<date>` in foundation order, following [merging.md](merging.md): duplicate check first, one squashed commit per area, checks after each merge, push after each merge. Start the next wave of authors from the updated integration branch.

After the last merge: `npm run verify`, then `npm run check:changed -- --run` (the slow checks for what the round changed; `--help` gives the exact flags), then the **merge review** in [merging.md](merging.md), told about every post-cap fix. Fix what it finds and rerun the affected checks.

## 6. Close the round, then the pull request

1. **Close commit** on `round-<date>`, `Round <date>: close`: move every finding not done (not chosen, declined, left at the cap) to `docs/backlog.md`, dated, with impact, effort and why, and delete `docs/rounds/<date>.md` (the commits and the backlog now hold what it held; the file passes through `main` only in history). If players will notice the round, add its changelog entry in the same commit (`release` step 1 says how), so it ships verified. Rerun `npm run verify`.
2. Push `round-<date>` and open a pull request to `main` (`gh pr create --base main`): its body lists each area commit, the findings it fixes and the checks run. Without a signed-in `gh`, skip the pull request, say so in the report, and rely on the local gate (`verify`, `check:changed`) plus CI on the branch push.
3. Watch CI on the pushed head: subscribe to the pull request's activity, or without one, CI's run for the branch push. A failure: fix it on `round-<date>`, push, and wait again.
4. When CI is green, ask Atif to proceed (unless Atif already did for this round; proceed includes the deploy), then run the `release` skill. It takes the verified head to `main` by a fast-forward push when `main` hasn't moved, so `main` keeps the round's commits, one per area, with their hashes ([deploy.md](../release/deploy.md)).

## 7. After the release

Remove the round's worktrees and local branches in `release`'s cleanup step.

## Report to Atif

For each finding: **done** (its area commit), **partly** (what's left, now in the backlog) or **not done** (why). Then: the review rounds per branch, any disputes and how Atif settled them, and each post-cap fix; every conflict and how it was resolved; the checks after the last merge and their results; the pull request link (or that `gh` wasn't available) and CI result; what moved to the backlog; what Atif will notice in the app.
