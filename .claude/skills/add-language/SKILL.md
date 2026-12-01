---
name: add-language
description: Checklist for adding a language or framework track to Syntype, from its written style to the republished Languages page. Use when adding a language or track (Playwright-style, on a language Syntype has), or when changing a language's settings, rules or snippets wholesale.
---

# Add a language

Add a language (or a framework track) that meets every rule, plays well before and after its language service loads, and has its own page. The rules themselves are CLAUDE.md's **Language rules** (R1–R9, `symbolic`) and **Beyond the automated rules**: read both first, and follow them as written there; this skill is the order to do them in and the places they're easy to miss.

**Size:** feature (process 1): brainstorm and plan first, then the full checks.

**When not:** a fix to a few snippets or a highlight rule (a small change: edit, run that language's conformance tests); a new theme (`add-theme`).

## 1. Decide with Atif

Show Atif the top 3 items in `docs/backlog.md`, then settle:

- **Language or track?** A framework on a language Syntype has (a test runner, a web framework) is a track: it spreads the base language and sets `basedOn`.
- **Section** (`CATEGORIES` in `src/languages/types.ts`), **id**, **extension**, **aliases** people search for.
- **Version and style**: which version, which formatter or style guide, which topics the snippets cover.
- `symbolic` only for a language with no keywords at all (CLAUDE.md says why).

Done when Atif has agreed on each and has the plan with its estimate and milestones.

## 2. Write the style down

Add the language to `docs/languages.md`: version, formatting and topics in its own section, and a row in the "At a glance" table. Every snippet you write next follows it, so write it before the snippets.

## 3. VS Code parity, from source

Look up, in the source (never from memory):

- **Auto-close pairs:** `extensions/<lang>/language-configuration.json` in microsoft/vscode; if VS Code has no built-in support, the most widely used extension's configuration, named in a comment.
- **Completion behaviour** (only if the language has a service): triggers, commit characters and ranking from VS Code's extension for it.

Record where each came from: `autoCloseSource` in `index.ts` names the file. A language without TypeScript's service never copies JavaScript's `completion.service`, `serviceMode` or `triggerCharacters`.

## 4. Build the folder

Copy the shape of the closest existing folder in `src/languages/` (a track: `src/languages/playwright/`; a language with a service: `src/languages/javascript/`; without: `src/languages/cobol/`, `src/languages/yaml/`):

- [ ] `meta.ts`: id, name, category, extension, aliases.
- [ ] `index.ts`: spreads `meta` (a track: the base language), keywords and highlight rules, `indentSize` and friends if not the defaults, `autoCloseSource`, `blurb`, completion settings.
- [ ] `snippets.txt`: each snippet under `=== <name>.<ext>`.
- [ ] `completions.ts` (vocabulary) if the language has one; a track adds a pack or a type stub in `src/lib/ts/stubs.ts`.
- [ ] The id in `ORDER` (`src/languages/catalog.ts`), where it belongs in the picker.
- [ ] A service language or track: `completion.serviceName`, and its stand-in in `TEST_COMPLETERS` (`src/test/harness.ts`).
- [ ] Browser code reaches the language only through `catalog.ts` and `types.ts`.

## 5. Snippets

Write them to the style from step 2: idiomatic, real code, the counts R2 asks for in every length. Declare or import the names a snippet uses, so suggestions have something to work with and R8 holds. The `blurb` comes last, written from the snippets you actually wrote.

## 6. Test until clean

1. `npx vitest run src/languages src/seo/site.test.ts src/test`, `npx tsc -b`, `npm run lint`. Conformance assigns the new language to a group by itself.
2. R6, R8 and R9 failures name the snippet and the character: fix the snippet (declare the name, reorder an import), not the rule.
3. Play two snippets in the browser (`npm run dev`, then `/<id>`), with suggestions on: highlighting looks right, Enter and auto-close behave as in VS Code.
4. `node scripts/og-image.mjs`: the link preview counts the languages.
5. `npm run verify`, then `npm run check:changed -- --run` (`--help` gives the exact flags).

## 7. Ship and republish

If the work touched more than one `evaluate-codebase` area (an engine or editor change for the language, beyond its own folder, docs and test stand-in), it gets the senior review first: `release`'s "Before step 1".

Run the `release` skill. Its artifact step rebuilds the Languages page (`npm run build:languages`) and republishes it to the Languages artifact, as well as the game artifact; its changelog entry announces the language.

## Report to Atif

The language (section, id, extension, aliases, version and style); where the auto-close pairs and completion behaviour came from; the snippet counts per length; each check and its result; anything VS Code does that Syntype doesn't, and why; the language's page URL and the republished artifacts.
