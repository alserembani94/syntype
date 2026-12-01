---
name: add-theme
description: Checklist for adding a colour theme to Syntype, from its source palette to the contrast report, accessibility checks and screenshots. Use when adding a theme (borrowed from an editor or Syntype's own), or when changing a theme's colours.
---

# Add a theme

Add a theme that meets every theme rule and WCAG 2.2 AA, looks like its source, and works on every screen. The rules themselves are CLAUDE.md's **Theme rules** (T1–T6, roles, borrowed palettes) and the process in `docs/contrast-testing.md`: read both first, and follow them as written there; this skill is the order to do them in.

**Size:** feature (process 1): brainstorm and plan first, then the full checks.

**When not:** a new colour role or a component drawing a new combination (add the pair to `src/themes/pairs.ts`, as part of that change; `review-screen` checks it); a new language (`add-language`).

## 1. Decide with Atif

Show Atif the top 3 items in `docs/backlog.md`, then settle:

- **Source:** an editor theme (which one, which file, which version) or Syntype's own.
- **Picker section** (`THEME_SECTIONS` in `src/themes/index.ts`), **id**, name, credit, **scheme** (light or dark).
- **Colour vision** theme? Which deficiency (`vision`): T4 then applies.
- A new theme starts flagged `wcag: 'AA'` and clean (T6). Leaving it unflagged, as One Dark Pro is, needs Atif's say-so and a reason.

Done when Atif has agreed on each and has the plan with its estimate and milestones.

## 2. Primitives, from the source file

- [ ] **Borrowed:** read the theme's source file (never memory). Add a fetcher for it in `scripts/design/sources.mjs` if its family is new, run `node scripts/design/sources.mjs` and review the diff in `src/design/sources/`. Add each colour to `src/design/primitives.css` as a `--<family>-…` primitive with its source key, and a new family to `FAMILIES` in `src/themes/index.ts`.
- [ ] **Syntype's own:** primitives named `<family>-<step>` by OKLCH lightness.
- [ ] `npx vitest run src/design` passes (the primitives match their snapshots and names).

## 3. The theme

- [ ] One `[data-syntype-theme="<id>"]` block in `src/themes/themes.css`: every role, `--code-glow` and `color-scheme`, each value a `var()` of the family's own primitives (T5). A borrowed theme names its source file in a comment above the block.
- [ ] Its entry in `THEMES`: id, name, section, family, scheme, credit, `wcag: 'AA'`, `vision` if any, `swatches` if it needs them.
- [ ] Where the source has no colour for a role, take one the palette uses for that purpose elsewhere, and say so in a comment.

## 4. Contrast until clean

1. `npx vitest run src/themes src/design`: T1–T6 on every pair in `pairs.ts`. A failure names the theme and pair.
2. While iterating, measure only the new theme's pages: `node scripts/visual/run.mjs scripts/visual/contrast.ts --themes <id>` (flags after `npm run report:contrast --` reach only its last step, the report). Once clean, run the whole `npm run report:contrast` (about 25 minutes) for the record. Read the page results as `docs/contrast-testing.md` says: every `fail`, and every `review` checked by eye in the screenshots.
3. A colour vision theme: the study's simulated view meets T4 and T6 as its audience sees it.
4. A shortfall: a darker or lighter step of the same hue from the same palette, recorded in a comment by the block, never an invented colour.

## 5. Every screen, in the new theme

1. `npm run check:a11y -- --themes <id>`: axe on every page, no failures and no new exemption.
2. The gallery: `npx vitest run src/gallery` (axe on the gallery in every theme); then look at `/admin/gallery` in the new theme.
3. Screenshots: `npm run check:visual -- --themes <id>`, and look at every image: typing, results, the pickers, dialogs, the leaderboard. Compare the editor with the source editor's own look.
4. `npm run verify`, then `npm run check:changed -- --run` (`--help` gives the exact flags).

## 6. Ship

If the work touched more than one `evaluate-codebase` area (a script, the engine or the worker, beyond themes, design and components), it gets the senior review first: `release`'s "Before step 1".

Run the `release` skill. Its changelog entry names the theme; ask Atif whether the promo should show it.

## Report to Atif

The theme (id, section, scheme, source file and version); the role pairs and their lowest ratios; every colour that differs from the source and why; each check and its result; screenshots of the typing and results screens in the new theme.
