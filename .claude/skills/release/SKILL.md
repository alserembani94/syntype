---
name: release
description: Ships Syntype to production — the changelog entry, the verify gate, merge or push to main, Cloudflare's deploy, live checks, artifact republishing and cleanup. Use whenever work is about to reach main (after Atif says proceed), or when asked to release, deploy or ship.
---

# Release

Take finished work to `main`, see it live, update what depends on it, and clean up. Atif's **proceed** covers the whole release, deploy included; ask once, before step 3, if it hasn't been given.

**Size:** the size of the work it ships (process 1: small, feature or round). Every size runs every step; the changelog, migration, artifact and promo steps run when their condition holds.

**When not:** pushing a work branch or `round-<date>` (that's part of the work, not a release); a preview artifact for Atif to look at (publish it from the work branch).

**Route to main:** a round or a large feature goes through a pull request (for CI; without a signed-in `gh`, through the local gate and CI on the branch push); everything else goes straight to main. Either way `main` gets the verified head by a fast-forward push, so commit hashes stay; a rebase only when `main` has moved. [deploy.md](deploy.md) defines "large" and gives the commands for both routes and the deploy wait.

## Before step 1: senior review (a feature touching more than one area)

A feature that touches more than one area (the areas in `evaluate-codebase`) gets the senior review loop before it ships; a one-area feature with a migration goes through a PR but not this review. Run the loop as `fix-round` step 4 describes, with [review-brief.md](../fix-round/review-brief.md), and the diff base `origin/main` instead of a round branch. You are both lead and author: answer each item yourself, fixing it or declining it with a reason. The rules and the 3-round cap are the same (with `fix-round`'s post-cap exception for blocking or security-relevant items), and the release starts when the reviewer approves. When the feature touches `worker/**`, `src/lib/runcore.ts`, `src/lib/runlog.ts` or `checkRun`, tell the reviewer to apply the brief's **security lens**: its checklist and the `security-review` skill. A round has had its review already.

## 1. Changelog entry (only if players can see the change)

Before the gate, so the entry ships in the verified commit. Add it at the top of `docs/changelog.md`, in players' words: what they can now do or will notice, not how it was built. Use the file's format, a date heading and one bullet per change:

```markdown
## 1 December 2026

- **Short title.** One or two sentences a player understands.
```

If today's heading is already there, add bullets under it.

**Check every claim against the code** before committing: each thing the entry says players can do or will see must be true in the code that ships, for the settings it names. An example of language behaviour (a key that auto-closes, a suggestion that appears, an indent) must hold for that language's own settings (its `index.ts`: `autoClosingPairs`, `completion`, `indentSize`), so try it in the harness or the game, or read the setting. A claim you can't confirm is reworded or cut.

Commit it on the work branch as `Changelog: <title>`. A round's entry is in its close commit (`fix-round` step 6): check it's there, check its claims the same way, and skip the rest of this step.

## 2. Verify gate

Run `npm run verify` on exactly the commit that will reach `main`. It must pass. **Never waived**, whatever the size or urgency: CI only reports, so this is the gate that keeps a broken build off the live site. A failure: fix it, commit, run it again.

A round's verify result from `fix-round` step 6 counts while the branch's head SHA is unchanged. For a feature or round, `npm run check:changed -- --run` has run too (in `fix-round` it already did; `--help` gives the exact flags); rerun it if commits landed since.

## 3. Merge or push

Before pushing, note the name of the entry script the live home page loads, for step 4. Then follow [deploy.md](deploy.md) for your route: through the pull request (opening one for a large feature when `gh` works, then a fast-forward push of exactly the verified head to `main`; a rebase, verify again and updated `.git-blame-ignore-revs` hashes only if `main` moved) or straight to main.

## 4. Wait for the deploy

Cloudflare (Workers Builds) builds and deploys `main` on its own, applying D1 migrations before the new code runs. Wait with Monitor, never with sleep, until the live entry script's name changes; [deploy.md](deploy.md) says how to read each outcome. The step is done when the deploy is confirmed or its failure is reported to Atif.

## 5. Check the live site

`npm run check:live`. It checks the home page, a language page, `/leaderboard`, `/settings`, API health and a board. Every check passes; a failure is the release's first problem to fix (or revert), before anything below.

## 6. Migration (only if one shipped)

If the release added a file in `migrations/`, confirm it applied: `npx wrangler d1 migrations list syntype --remote` shows nothing pending. Without Cloudflare credentials in the session, ask Atif to run it, and meanwhile check that the routes using the new schema answer.

## 7. Republish artifacts

- **Game** (when the release changes `src/` or the build): `npm run build:page`, then republish `dist-page/index.html` to the game artifact (URL in CLAUDE.md, "Working in this repo").
- **Languages** (when a language was added or changed): `npm run build:languages`, then republish `dist-languages/index.html` to the Languages artifact (URL in CLAUDE.md).

## 8. Promo?

For a release players can see, confirm its changelog entry is on `main`, then ask Atif: **"Promo for this?"** A yes runs the `promo` skill.

## 9. Cleanup

Build one list of what the work left behind and ask Atif to confirm it once; then remove each item and check it's gone. The list, the commands and the checks are in [cleanup.md](cleanup.md).

## Report to Atif

- What shipped: the commits on `main` (`git log --oneline <old main>..origin/main`), and the route (PR link; no PR because `gh` wasn't signed in; or straight to main).
- The verify gate's result, the deploy wait, and each `check:live` result.
- The migration check, if one shipped.
- Which artifacts were republished, with their links.
- The changelog entry, quoted.
- What was cleaned up, and the remote-branch command for Atif to run.
- Anything that failed and what you did.
