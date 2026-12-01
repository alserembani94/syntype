# Getting to main and waiting for the deploy

Reference for `release` steps 3 and 4.

## Which route

- **Through a pull request:** a round, or a **large feature**: one that touches more than one area (the areas in `evaluate-codebase`) or ships a migration.
- **Straight to main:** every other feature and every small change, after verify and proceed.

## Through a pull request

The pull request is how CI runs and gets watched before `main` moves; the merge itself is a push of the verified head, so the commits keep their hashes.

1. **No PR yet** (a large feature): tidy the branch's history first (one commit per logical change, fixups folded in), push it, then `gh pr create --base main`, subscribe to its activity, and wait for CI to go green. A round's PR already exists (`fix-round` step 6). **Without a signed-in `gh`** (`gh auth status` fails): skip the PR, say so in the report, and rely on the local gate (`verify`, `check:changed`) plus CI on the branch push, watched for its result.
2. **`main` hasn't moved** since the branch was verified (`git fetch`, then `git merge-base --is-ancestor origin/main <verified sha>` succeeds): the preferred merge. Fast-forward `main` to exactly the verified head:

   ```
   git push origin <verified sha>:refs/heads/main
   ```

   (`git push origin <branch>:main` when the branch's tip is the verified SHA.) The pre-push hook runs `verify` once more, so check out that SHA first, with a clean tree. GitHub marks the PR merged by itself, since `main` now contains its commits, and every hash stays as it was, `.git-blame-ignore-revs` included.
3. **`main` moved**: only then rebase. `git rebase origin/main` on the branch, run `npm run verify` again (and `check:changed` if the new `main` touched what the branch changes), then `git push --force-with-lease origin <branch>` (the work or round branch only, never `main`). A rebase gives every commit a new hash: before pushing, find each hash of the branch's commits listed in `.git-blame-ignore-revs` and replace it with the new one (in a commit on the branch, verified with the rest). CI reruns on the new head; wait for it to go green. That new head is now the verified SHA: fast-forward `main` to it as in 2.

Never use GitHub's **Rebase and merge** or **Squash and merge** buttons (or `gh pr merge --rebase`): both write new commits, so what reaches `main` isn't the SHA that was verified, and the hashes in `.git-blame-ignore-revs` break.

## Straight to main

`git push origin HEAD:main`: a fast-forward of the verified HEAD. If it's rejected because `main` moved, `git fetch`, `git rebase origin/main`, update any rebased hash in `.git-blame-ignore-revs`, and go back to the verify gate (`release` step 2).

## Waiting for the deploy

Before pushing, note the name of the entry script the live home page loads: `assets/index-<hash>.js` in `https://syntype.vercel.my/`. Vite names files by content, so the name changes exactly when the code does. Poll it with Monitor:

- **Changed to the name in your `dist/index.html`** (from `npm run build` of that commit): deployed.
- **Changed to a different name:** deployed, but the live build differs from yours; report the mismatch to Atif and carry on.
- **Unchanged after about 10 minutes:** the build likely failed; tell Atif, who can see it in Cloudflare's dashboard.

A release that changes only the worker or docs keeps the name: poll a changed route's answer instead, or wait 10 minutes.
