# Syntype

A typing speed test for code (Vite + React + TypeScript). See README.md for how it plays and how it's built. This file holds the rules; the reasons and history behind them are in `docs/`.

## Commands

- `npm run verify`: lint (oxlint, type-aware), `format:check` (oxfmt), `lint:worker-types` (`wrangler types --check`), `tsc -b` and `npm test`. It must pass before anything reaches `main` (which deploys); never waived. A pre-push hook (`.githooks/`, set up by `npm install`) runs it before any push to `main` and keeps its output in `.visual/pre-push/`; CI (`.github/workflows/verify.yml`) runs it on every push, and only reports.
- `npm run format`: oxfmt (`.oxfmtrc.json`; CSS, Markdown, HTML and shadcn's components are left alone).
- `npm test`: every test, the language conformance suite included, then `npm run check:unused` (knip, entry points in `knip.jsonc`). An export only its own file uses isn't exported.
- `npm run check:changed`: the checks a change needs, from the files it touched; `-- --run` runs them. Slow page checks are one `npm run check:pages` (CSP, keyboard, then accessibility, on one build). Measurements (`measure:*`, `check:visual`) are listed with their condition and never gate.
- `npm run check:live`: a smoke check of the deployed site, including that its database has every migration (`/api/health`'s `migration`).
- `npm run build`: the site (the size budget fails it). `build:page`, `build:gallery` and `build:languages` build the single-page artifacts (`dist-page/`, `dist-gallery/`, `dist-languages/`).

## How we work

- Every step is a **small change**, a **feature** or a **round**. Analyse, ask what's unclear, plan in chat, and wait for Atif's go before building; "proceed" includes deploying. A feature is built with the `build-feature` skill: a spec in a round file, loops, then a product-manager agent's acceptance and a senior review in parallel. Anything built beyond the agreed spec goes to Atif as a question before acceptance.
- Skills hold the repeatable processes: `build-feature`, `evaluate-codebase`, `fix-round` (parallel agents, the review loop, merging), `release` (deploy, live check, artifacts, changelog, cleanup), `fix-bug` (a failing test first), `promo`, `add-language`, `add-theme`, and `review-screen` after any UI change.
- `docs/backlog.md` is the one list of open work; a round's to-do list lives in `docs/rounds/` while it runs. Product decisions go into the doc that owns the subject, dated. Changes players notice go into `docs/changelog.md`.

## Language rules

`conformanceSuite()` (`src/test/conformance.ts`) checks these for every entry in `LANGUAGES`, in parallel groups (`src/languages/conformance.*.test.ts`); `conformance.test.ts` fails if a language is in none. When a rule changes, change it here and in the suite together. To add a language, use the `add-language` skill.

- **R1 · Identity.** A unique `id`, a `name`, a picker section (`category`, one of `CATEGORIES` in `src/languages/types.ts`), a lowercase `extension` without a dot, and highlighting keywords. Add `aliases` people search for (`golang`, `sql`).
- **R2 · Variety.** At least 4 snippets each of short (under 120 characters), medium (up to 300) and long (up to 800), and at least 2 extended (over 800). Length comes from the character count (`lengthOf`).
- **R3 · Snippet names.** Unique within the language, ending in its extension.
- **R4 · Formatting.** Printable ASCII; no trailing whitespace; indentation in steps of `indentSize` (2 by default, 4 for Python and Rust) after `indentOffset` (0 by default, 7 for fixed-format COBOL), or tabs only with `indentWithTabs` (Go); lines of at most 88 columns (or `maxLineLength`), a tab counting as `indentSize`; no leading blank line.
- **R5 · Highlighting.** The highlight rules tokenize every snippet and its keywords are highlighted.
- **R6 · Playable without a service.** Every snippet can be typed literally to the end with auto-indent, auto-close and basic suggestions on, without a wrong character.
- **R7 · Service stand-in.** A language with a completion service has a synchronous stand-in in `TEST_COMPLETERS` (`src/test/harness.ts`).
- **R8 · Commit characters are safe.** With the service, typing every snippet literally never lets `.` `,` `;` or `(` insert a wrong word. A failure is usually an undeclared name: declare or import it in the snippet.
- **R9 · Suggestions help.** Accepting suggestions whenever the right word is selected finishes every snippet without mistakes and saves keystrokes overall.

**`symbolic` languages** (Brainfuck) have no words, only single-character commands. They're exempt from R1's keywords, R5 (every command gets its colour; the rest reads as a comment) and R9's savings, and nothing else. Never mark a language symbolic to get past a rule.

Beyond the automated rules, a language needs:

- **A written style** in `docs/languages.md` (a row in its table) and its `autoCloseSource` in `index.ts`; `spec.test.ts` fails without both.
- **VS Code parity.** Auto-close pairs from the language's VS Code `language-configuration.json` (or its most used extension's, named in a comment). With a language service, completion behaviour taken from VS Code's extension source, not memory. Enter follows `acceptSuggestionOnEnter: "smart"` (`enterAccepts`), with two deliberate differences in the engine (`docs/languages.md`, "Where the behaviour comes from").
- **Real code.** Idiomatic snippets that declare the names they use, so suggestions have something to work with.
- **Tracks** (Playwright, Selenium, pytest, LangChain) spread their base language, set `basedOn`, and add snippets plus a vocabulary pack or a type stub (`src/lib/ts/stubs.ts`); a track on a service language also needs a `TEST_COMPLETERS` entry. Their snippets must be self-contained.
- **Registration.** Identity in its folder's `meta.ts`, the rest in `index.ts`; its id in `ORDER` (`src/languages/catalog.ts`); `LANGUAGES` is built from the folders and `catalog.test.ts` checks they agree. Browser code reaches languages only through `catalog.ts` and `types.ts`, and the snippet index (`snippetIndex.ts`) only from views loaded on demand; a test checks. A service language names it (`completion.serviceName`).
- **Its page.** A unique `blurb` in `index.ts`, written from the snippets; `src/seo/site.test.ts` checks the page.
- **No borrowed service settings**: don't copy JavaScript's `completion.service`, `serviceMode` or `triggerCharacters` into a language that doesn't use TypeScript's service.

## Theme rules

`src/themes/themes.test.ts` checks these for every theme in `THEMES` (`src/themes/index.ts`). A theme is one `[data-syntype-theme="<id>"]` block in `src/themes/themes.css` setting semantic roles; colour values live only in `src/design/primitives.css`. Roles use shadcn's names plus `--input-border`, `--destructive-muted`, `--success`, `--overlay`, `--shadow-color`, the code colours, `--code-glow` and `--tab-indicator` (the list is `ROLES` in the test; `docs/design-system.md` says what each is for). To add a theme, use the `add-theme` skill and follow `docs/contrast-testing.md`.

- **T1 · Complete.** A unique id, a section (`THEME_SECTIONS`), its palette (`family`) and `scheme` (light or dark, matching its block's `color-scheme`; `dark:` follows it through `data-scheme`), and a block setting every role, `--code-glow` and `color-scheme`. Roles are registered with `@property`. Syntype Dark's block and System's dark-mode block stay identical.
- **T2 · Swatches** name themes that exist.
- **T3 · Readable**, the floor for every theme: 4.5:1 for text, 4:1 for code colours and mistakes on their tint, 2.5:1 for comments, 3:1 for `--primary`, `--destructive`, `--success`, chart colours and `--input-border`; chart colours at least 12 apart (CIEDE2000). Fill a borrowed palette's gap from the same theme. `KNOWN_FAILURES` may only shrink.
- **T4 · Colour vision.** A `vision` theme keeps text, comments, mistakes and the code colours 12 apart, both as its audience sees them (`src/test/colour.ts`) and with normal vision; chart colours 12 apart as seen; mistakes and success 30 apart; success 12 from the code colours. Don't trust a palette's colour-blind label without the check.
- **T5 · Own palette.** Every value is `var()` of a primitive from the theme's own family, never a literal (High Contrast's two `--vscode-hc-exception-…` tints excepted).
- **T6 · Meets WCAG AA.** A theme flagged `wcag: 'AA'` passes every colour pair the app draws (`src/themes/pairs.ts`): 4.5:1 for text, 3:1 for large text and non-text. Vision themes pass as their audience sees them too; System is flagged only if Light and Dark are. One Dark Pro is the one theme outside AA (`docs/contrast-testing.md`). A new theme starts flagged and clean. When a component draws a new colour combination, add it to `pairs.ts`.

A borrowed theme takes its colours from the editor theme's source files, added to `primitives.css` with their source key and the file named above its block; snapshots in `src/design/sources/` check them (`node scripts/design/sources.mjs` regenerates). Syntype's own primitives are named `<family>-<step>` by OKLCH lightness. `src/design/primitives.test.ts` checks both kinds. Old token names (`--bg`, `--tok-kw` …) are retired, and a test keeps them out.

## Design system

`docs/design-system.md` says what each layer, component and composite is for; the gallery (`/admin/gallery`) shows each in every state and theme. The logo and its rules are in `docs/brand.md`. Read both before building UI, and run the `review-screen` skill after changing a screen. Styles are Tailwind CSS 4 (`src/styles/system.css`) on the theme roles; the editor alone keeps hand-written CSS (`src/styles/editor.css`), because every keystroke goes through it.

- **D1 · Scale.** Sizes, spacing, radii, shadows and durations come from the primitives' scales; a missing size becomes a step in `primitives.css` first. Arbitrary values are for layout geometry only, and no arbitrary properties; `src/styles/tailwind.test.ts` checks. Exceptions: shadcn's components as installed, and the editor's 13px and 10px.
- **D2 · Roles only.** Colours are theme roles, never primitives, palette classes or literals; translucent uses mix a role (`bg-overlay/45`).
- **D3 · Reuse first.** A shadcn component or one of our composites; a variant or composite before a one-off; no new stylesheet without a reason as strong as the editor's.
- **D4 · Every state.** Interactive things style hover, focus-visible, selected or pressed, and disabled, and the gallery shows each (`src/gallery/coverage.test.ts`).
- **D5 · One of each.** Modals are `Dialog`, `AlertDialog` or `Sheet`; menus `DropdownMenu`; messages the toast (`useToast`); data tables `DataTable`; chip rows `Choice` and `Toggles`.
- **D6 · Motion.** Durations from the scale; reduced motion respected; no transition on anything a keystroke changes.
- **D7 · Contrast on what's drawn.** Pairs in `pairs.ts`; known lists may only shrink.

Accessibility, to WCAG 2.2 AA:

- **A1 · Keyboard.** Everything works by keyboard, in a sensible order, with no trap outside a modal. `ownsKey` (`src/lib/keyTarget.ts`) decides which keys a focused control keeps.
- **A2 · Focus.** One focus ring (shadcn's `focus-visible`), never hidden or clipped.
- **A3 · Targets.** At least 24 × 24 px.
- **A4 · Not only colour or `title`.** Links in text keep their underline; use `Tip`, not `title`.
- **A5 · Overlays** from React Aria: focus contained and returned, the page behind hidden.
- **A6 · Announcements.** Results and toasts politely, errors as alerts. A live region must be in the page before its text changes: one created already holding its words, or filled by an effect in the same commit, often isn't announced.
- **A7 · Motion.** Reduced motion respected. Forced-colours mode isn't styled yet: ask Atif first.
- **A8 · Reflow.** Works at 320 px wide and 200% zoom.
- **A9 · Checked.** `npm run check:pages` runs axe on every page (Light and Dark; `--themes <ids>` for others) and fails on WCAG A and AA; the gallery's browser test and the T6 pairs test cover every theme. Exemptions need a reason, in `AXE_EXEMPTIONS` (`src/test/axeExemptions.ts`); the only contrast exemption is One Dark Pro's.

Working with components:

- shadcn components (Nova on React Aria) go into `src/components/ui` only through `npm run ui:add <name>` (`scripts/ui-add.ts`), which guards our stylesheets and colours (`REWRITES`, `FIELDS` and `NOT_FIELDS` in `scripts/design/palette.ts`). It won't replace one without `--overwrite`; mark edits to a shadcn file with a `Local edit:` comment.
- Tailwind scans files, not imports: `src/styles/app.css` lists what the site uses (a test keeps it equal to the imports) and scans `scripts/build-pages.mjs`, whose pages use utilities too.
- Don't override `text-display`, `text-display-sm` or `text-shadow-glow` through `className`: `cn()` misreads them (`src/lib/cn.test.ts`).
- Views and their addresses are one table (`src/routes.ts`); change the address through `navigate()` (`src/lib/navigate.ts`). Saved settings go through `src/lib/settings.ts` (the theme through `startTheme()`). Personal bests come from run history (`src/lib/bests.ts`).
- Composites live in `src/components/composites`; parts shared by My runs and the leaderboards in `src/components/ViewParts.tsx`.
- A feature that adds more than a couple of state variables to App gets its own hook in `src/hooks/` (as `useGhostRace`), with its decisions as plain tested functions; App only wires it.
- Browser behaviour (focus, keyboard, overlays, axe) is tested in `*.browser.test.tsx`, run in Chromium by `npm test`.
- The shadcn skill (`.claude/skills/shadcn`) is installed; its theming and preset advice doesn't apply here.

## SEO

The site is https://syntype.vercel.my (`SITE_URL`, `src/seo/site.ts`). `npm run build` writes a page per language plus `sitemap.xml` and `robots.txt` (`scripts/build-pages.mjs`); titles within 60 characters, descriptions 70–160 (`src/seo/site.test.ts`). Keep the FAQ (`scripts/build-pages.mjs`) and the privacy and fair-play pages (`src/seo/policies.ts`) true when what the app does, stores, shares or checks changes.

## Leaderboard

`docs/leaderboard.md` describes the personal board and the global leaderboard as built; update it when a decision changes.

- Every API route is a row in `ROUTES` (`worker/lib/api.ts`) with its `auth`, typed in `Routes` (`src/lib/apiTypes.ts`) and called through `call()` (`src/lib/http.ts`).
- Admin routes (`auth: 'admin'`) check Cloudflare Access's token first (`accessEmail`, `worker/lib/access.ts`); every admin change is written to `admin_actions`.
- Schema changes are expand first, contract one deploy later: migrations apply before the new code runs.
- `checkRun` (`worker/lib/runcheck.ts`) turns away runs a person couldn't type; keep the fair-play page (`src/seo/policies.ts`) true when its rules change. After a rule change, re-check the kept runs (the admin page's Re-check tab, `worker/lib/recheck.ts`; it only reports).
- Run logs replay with the engine that recorded them (`ENGINE_VERSION`, `src/lib/runcore.ts`). Bump it for any change that could replay a log differently, keep the old behaviour in `engineOptions`, and add a golden log (`npm run record:golden`).

## Performance

Typing must stay fast on slow phones. The measurements behind these rules are in `docs/performance.md`.

- `CodeView` renders memoised lines, so a keystroke re-renders only the caret's line; character states are colour mixes (`--tc`, `--a` in `editor.css`), never `opacity`. Measure editor changes on the longest snippet before and after (`npm run measure:restyle`).
- While typing, only the editor and the status bar render: the header and settings row are memoised blocks (`src/blocks/`) with handlers through `useStableCallback`. `src/typing-renders.browser.test.tsx` fails otherwise, in every `verify`.
- No CSS transitions on anything a keystroke changes (the caret aside).
- The first load has a budget (`scripts/size-budget.mjs`: 145 KB JS, 24 KB CSS gzip) that fails the build; a value import into a module the first load reaches can pull a whole dependency in (`src/lib/timeline.ts` exists for that); raise it only deliberately, with a comment. Languages, overlays and the views behind the header load on demand. `npm run build` prints the first load and what loads later; `npm run measure:bundle` shows what's inside.

Tooling for screenshots, accessibility and speed is in `scripts/visual/README.md`.

## Security headers

`public/_headers` sets a Content Security Policy, built by `scripts/build-pages.mjs`, which hashes inline code automatically. Anything from another origin needs that origin added there. `npm run check:pages` fails on any violation.

## Working in this repo

- Commits are authored as Atif <alserembani94@gmail.com> (set in the repo's git config).
- Remote: https://github.com/alserembani94/syntype, branch `main`; a push to `main` deploys.
- The game artifact is https://claude.ai/artifact/G6DgBP2VgTzXX7X3zabmyg (from `dist-page/index.html`), the languages page https://claude.ai/artifact/EZcZJgJZEpH9nnXpLpAgjH (from `dist-languages/index.html`); the `release` skill republishes them.
