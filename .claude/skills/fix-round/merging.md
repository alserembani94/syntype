# Merging a round

How the lead merges approved branches into `round-<date>`. Work in a worktree checked out on `round-<date>`, never on `main`.

## Order

Foundations first: the branch others build on (a shared helper, a type, a schema, a hot shared file's owner) merges before the branches that use it. Within a wave with no dependencies, merge the smallest first, so conflicts land on the bigger branch while you still remember the small one.

## Before each merge: duplicate check

Parallel authors solve similar problems twice. Before merging a branch:

1. List its new exports: `git diff round-<date>...<branch> | grep '^+export'`.
2. For each, search the integration branch and every branch still in flight for something doing the same job (same input and output, a similar name): `git grep -n '<name or key word>' round-<date> <branch-a> <branch-b>`.
3. A duplicate: keep the better one, have the later author switch to it (back through the review loop if it's more than a rename), and note it in the round file.

Done when every new export has been searched for.

## Each merge

1. `git merge --squash <branch>`. Resolve each conflict, and record it in the round file: the file, what each side wanted, how you resolved it. The merge review reads this list.
2. Apply this area's docs ledger entries (`CLAUDE.md`, `README.md`, `docs/`), so the area's commit carries its docs.
3. Commit once for the area: `<Area>: <what changed, briefly>`, with the round's findings by number in the body and a line `Squashed from <branch> at <sha>` with the branch tip you squashed (`git rev-parse <branch>`; cleanup finds the branch's commit by it), authored by the repo's configured identity and ending with the session's attribution lines.
4. If the merge changed `package-lock.json`, run `npm install` before the checks (in this worktree, and in the main checkout once the change reaches it): otherwise `tsc` and the tests fail on packages that aren't installed. `check:changed` reminds you too.
5. Run `npx tsc -b`, `npm run lint`, and `npx vitest run` on the test files for every conflicted file (the file's own `*.test.ts` and the tests that import it). All three pass before the next merge.
6. `git push origin round-<date>`. Never push to `main`.

One commit per area is what `main` keeps: the release fast-forwards `main` to the verified head, so the commits keep their hashes (`release`, [deploy.md](../release/deploy.md)). A fix needed after an area's commit, such as one from the merge review, goes in a final commit `Round <date>: fixes after merge review`.

## After the last merge

1. `npm run verify` (lint, `tsc -b`, every test, knip). It must pass.
2. `npm run check:changed -- --run`, with `origin/main` as the base (`--help` gives the exact flags): the slow checks (a11y, controls, CSP, renders, build budget …) for what the round changed. Each it picks must pass.

## Merge review

A senior reviewer (the same brief, `review-brief.md`, with "merge review" as its focus) reviews, before the pull request:

- every conflict resolution in the round file, against both branches' intent;
- the combined change, `git diff origin/main...round-<date>`, for interactions no single branch showed (two fixes to one behaviour, a test one branch broke for another, docs that now disagree);
- the full results of `verify` and `check:changed`, pasted in;
- every post-cap fix named in the round file (`SKILL.md`, step 4), each checked against the open item it closes.

Same severities and approval rule as the branch review, same 3-round cap. Fix on `round-<date>`, rerun what the fix touches, and push.
