---
name: evaluate-codebase
description: Evaluates Syntype's codebase with one reviewer agent per area and writes a ranked list of findings for Atif to pick a round's scope from. Use only when Atif asks for a codebase evaluation, review or health check of the whole codebase (or of named areas).
---

# Evaluate the codebase

Find what's worth fixing, ranked, so Atif can choose a round. This is an **evaluation**: it ends with a list and a question, and changes no code. The fixes happen later, in `fix-round`, from the scope Atif picks.

**Size:** round (process 1). Say the estimate and milestones at the start, then report at each milestone.

**When not:** a review of one change (use `review-screen` for UI, or the senior review in `fix-round`); a bug Atif already named (fix it as a small change or a feature). Run it only when Atif asks: it's expensive, and the backlog already holds what earlier rounds found.

## 1. Set up

1. Read `docs/backlog.md` and show Atif its top 3 items, so known work isn't found again as new.
2. Pick the areas. Default split, one reviewer each:

   | Area | Paths |
   | --- | --- |
   | Typing engine and editor | `src/App.tsx`, `src/main.tsx`, `src/lib/` except `apiTypes.ts` and `http.ts`, `src/hooks/`, `src/blocks/`, `src/components/CodeView.tsx`, `SuggestBox.tsx`, `src/styles/editor.css` |
   | Languages | `src/languages/`, `src/lib/ts/`, `src/test/` (harness, conformance), `docs/languages.md` |
   | UI and design system | the rest of `src/components/`, `src/styles/`, `src/themes/`, `src/design/`, `src/gallery/`, `src/admin/`, `src/routes.ts`, `src/assets/` |
   | Server and leaderboard | `worker/`, `migrations/`, `src/lib/apiTypes.ts`, `src/lib/http.ts`, `docs/leaderboard.md` |
   | Build, SEO, security and tooling | `scripts/`, `src/seo/`, `public/`, root config (`package.json`, `vite*.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `knip.jsonc`, `wrangler.jsonc`, `components.json`), `.github/`, `CLAUDE.md`, `README.md` and the docs no other area names |

   Narrow or merge areas when Atif names fewer. Areas are done when every source folder belongs to exactly one.

## 2. Review, one agent per area

Launch one reviewer agent per area, at most 3 at once, more in waves. Each gets [reviewer-brief.md](reviewer-brief.md) with its area and paths filled in. Reviewers read and run read-only checks; they edit nothing.

Every finding uses the format in [finding-format.md](finding-format.md). Send back any finding missing a field, or whose evidence isn't a real `file:line`.

## 3. Merge the findings

1. **De-duplicate.** Two findings with the same cause become one, keeping the stronger evidence and every file touched.
2. **Drop known work.** A finding already in `docs/backlog.md` is noted as "in backlog", not listed again as new.
3. **Flag overlaps.** Where two findings touch the same file, mark both with `⚠ overlaps #n`; `fix-round` uses this to split agents. Mark the hot shared files (`src/App.tsx`, `worker/lib/api.ts`, `src/seo/site.ts`, `src/routes.ts`, `src/languages/catalog.ts`) wherever they appear.
4. **Rank** by impact (critical first), then by effort (S before L) within an impact.

Merging is done when no two findings share a cause, and every file touched appears in the overlap flags if more than one finding touches it.

## 4. Write the round file

Write the list to `docs/rounds/<YYYY-MM-DD>.md` (today's date), as in [round-file.md](round-file.md). Create the round's integration branch `round-<date>` from `origin/main`, commit the file there and push it; `fix-round` reuses that branch. The file lives while the round runs; `fix-round`'s close commit deletes it and moves leftovers to the backlog.

## 5. Report, then ask

Tell Atif, in chat:

- the count per impact level, and the critical and high findings in one line each (number, title, effort);
- which findings overlap, and which touch the hot shared files;
- the path of the round file;
- your suggested scope (for example: every critical and high, plus the S-effort mediums), with the agent count and waves it would need.

End with the question: which findings go in the round. Fix nothing before the answer; findings not chosen go to `docs/backlog.md` when the round ends.
