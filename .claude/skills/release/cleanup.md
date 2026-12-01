# Cleanup after a release

The last step of a release: remove what the work left behind, with one confirmation from Atif for the whole list.

## 1. Build the list

Gather, each with what it was for:

| Kind | Find it with | Keep if |
| --- | --- | --- |
| Git worktrees | `git worktree list` (agent worktrees under `.claude/worktrees/`) | another session is still using it |
| Visual worktrees | `ls .visual/worktrees` (made by `check:visual --compare`) | never: they're rebuilt on demand |
| Local branches | `git branch`, each checked as below | it fails the check |
| Remote branches | `git branch -r`, each checked as below | it fails the check |
| Preview artifacts | the artifacts published in this work for Atif to look at (not the game or Languages artifacts) | Atif wants to keep it |
| Temporary network hosts | hosts added to the environment's allowlist for this work (get_environment) | a later task needs it |

A branch is on the list only when its work is on `main`, by one of two checks:

- **Squashed** (an agent branch in a round): `git log origin/main --grep "^Squashed from <branch> at $(git rev-parse <branch>)\$"` finds its area commit, so the branch's tip is the commit that was squashed (a branch that gained commits since fails).
- **Fast-forwarded or rebased onto main** (`round-<date>`, a feature's PR branch, a branch pushed straight to main): `git merge-base --is-ancestor <branch> origin/main` succeeds (a fast-forward keeps the commits themselves), or, for a branch whose commits were rebased since, `git cherry origin/main <branch>` prints only `-` lines (every commit has an equivalent on `main`).

A branch that passes neither check stays off the list, whatever its name. Never include `main`, the integration branch of a round still open, or anything you can't say what it was for.

## 2. Confirm once

Show Atif the whole list in one message and ask once. Remove only what Atif confirms.

## 3. Remove and check each

Name every item; never delete with wildcards.

- Worktree: `git worktree remove <path>`, then `git worktree list` no longer shows it. A visual worktree under `.visual/worktrees/<name>`: `git worktree remove .visual/worktrees/<name>` if git knows it, else `rm -rf .visual/worktrees/<name>`; then `ls` it.
- Local branch: `git branch -D <name>` (squashed and rebased work doesn't count as merged to git, so `-d` may refuse it); it passed a check in step 1. Then `git branch --list <name>` is empty.
- Preview artifact: delete it with the Artifact tool, one by one; the listing no longer shows it.
- Network host: remove it with update_environment (`remove_allowed_hosts`), which asks Atif to approve; get_environment no longer lists it.

## 4. Remote branches: one command for Atif

Don't delete remote branches yourself. Give Atif one command for all of them:

```
git push origin --delete <branch-1> <branch-2> …
```

Then `git fetch --prune` once Atif has run it.
