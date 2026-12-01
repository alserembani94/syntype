# Getting to main and waiting for the deploy

Reference for `release` steps 3 and 4.

## Which route

- **Through a pull request:** a round, or a **large feature**: one that touches more than one area (the areas in `evaluate-codebase`) or ships a migration.
- **Straight to main:** every other feature and every small change, after verify and proceed.

## Through a pull request

1. **No PR yet** (a large feature): tidy the branch's history first (one commit per logical change, fixups folded in), then `gh pr create --base main`, subscribe to its activity, and wait for CI to go green. A round's PR already exists (`fix-round` step 6).
2. **`main` moved** since the branch was verified: `git fetch`, `git rebase origin/main` on the branch, run `npm run verify` again, then `git push --force-with-lease origin <branch>` (the work or round branch only, never `main`). CI reruns on the new head; wait for it to go green. That new head is now the verified SHA.
3. Merge exactly what was verified: `gh pr merge <n> --rebase --match-head-commit <verified sha>`. For a round, `main` then keeps one commit per area (plus the close commit); for a feature, the tidied commits.

## Straight to main

`git push origin HEAD:main`. If it's rejected because `main` moved, `git fetch`, `git rebase origin/main`, and go back to the verify gate (`release` step 2).

## Waiting for the deploy

Before pushing, note the name of the entry script the live home page loads: `assets/index-<hash>.js` in `https://syntype.vercel.my/`. Vite names files by content, so the name changes exactly when the code does. Poll it with Monitor:

- **Changed to the name in your `dist/index.html`** (from `npm run build` of that commit): deployed.
- **Changed to a different name:** deployed, but the live build differs from yours; report the mismatch to Atif and carry on.
- **Unchanged after about 10 minutes:** the build likely failed; tell Atif, who can see it in Cloudflare's dashboard.

A release that changes only the worker or docs keeps the name: poll a changed route's answer instead, or wait 10 minutes.
