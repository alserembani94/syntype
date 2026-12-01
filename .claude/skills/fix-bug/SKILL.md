---
name: fix-bug
description: Fixes a bug in Syntype test-first — reproduce it, write a test that fails on it, then fix and release. Use when Atif or a player reports something broken, wrong or throwing, or a check finds a bug.
---

# Fix a bug

Prove the bug with a failing test, then fix it, so the test shows the fix works and keeps the bug from coming back.

**Size:** small (process 1); a feature if the fix touches more than one `evaluate-codebase` area, which also brings the senior review (`release`, "Before step 1").

**When not:** a bug found during a round (it's a finding: `fix-round`); a change in behaviour Atif wants rather than a defect (a feature).

## 1. Reproduce

Make the bug happen, with the smallest steps that do it: the language and snippet, the keys typed, the theme, the screen size, the API request. Read the code the steps go through until you can say which line goes wrong and why. For a hard bug, the `mattpocock-skills:diagnosing-bugs` loop helps.

Done when the same steps show the bug every time, and you can name the cause.

## 2. Write the failing test, and watch it fail

Write the test at the lowest level that shows the bug, next to its kind:

| Bug in | Test |
| --- | --- |
| engine, typing, suggestions, scoring | a `*.test.ts` in `src/lib/` (the harness in `src/test/` for typing a snippet) |
| a language's snippets or rules | the language's conformance group, or a unit test beside it |
| focus, keyboard, overlays, announcements | a `*.browser.test.tsx` |
| a worker route | an `*.api.test.ts` in `worker/lib/` |
| a run log replaying wrong | a `*.test.ts` in `src/lib/` that replays the log (`replayLog`, `runcore.ts`) and asserts the right result |

Run it (`npx vitest run <file>`) and see it **red** for the bug's reason: the wrong value or the throw you reproduced, not a typo or a missing import.

**Can't be tested** (only in a real deployment, a third-party service, timing no test can hold, a visual glitch the visual tooling doesn't catch): say why, and say how you'll check it instead (a `check:*` script, `check:visual --compare`, a manual step in the browser, `check:live` after the deploy). The report carries both.

## 3. Plan, and wait

Tell Atif in one line: the cause, the fix, and the test that fails now. Sized as a feature: also show the top 3 items in `docs/backlog.md`, and give the estimate and milestones with the plan. Wait for the go.

## 4. Fix

Change the least that fixes the cause, not the symptom.

**A server bug** (in `worker/**`, `src/lib/runcore.ts`, `src/lib/runlog.ts` or `checkRun`) is often a security bug, and its fix can open another (the last forged-run fix added a regex that could pin the Worker's CPU). Before step 5, go through the **security lens** in [review-brief.md](../fix-round/review-brief.md) on your diff (forged input, expensive patterns, limits, auth order, privacy), add a property test when the bug was a forged log getting through, and run the `security-review` skill on the changed files. Say what each found in the report.

A fix in the engine, typing, suggestions or `runcore` usually could replay an existing run log differently; `src/lib/golden.test.ts` failing after the fix is the signal. Then, as CLAUDE.md's Leaderboard section says:

- bump `ENGINE_VERSION` (`src/lib/runcore.ts`);
- keep the old behaviour behind the old version in `engineOptions`, so the fix is gated by version and old logs replay as they were recorded;
- append a golden log for the new version with `npm run record:golden`; existing golden logs are never re-recorded.

## 5. Green

1. The new test passes, and so do the tests for every file you changed (`npx vitest run <files>`), `npx tsc -b` and `npm run lint`.
2. `npm run check:changed -- --run` (`--help` gives the exact flags): the slow checks for what you changed.
3. A bug that couldn't be tested: the check you named in step 2, done and passed.

## 6. Release

Run the `release` skill. A changelog entry only if players notice the fix.

## Report to Atif

The bug and its cause (`file:line`); the test that reproduced it, and its failure before the fix; the fix; for a server bug, what the security lens and `security-review` found; the checks and their results; or, for a bug that couldn't be tested, why and how it was checked instead; what shipped.
