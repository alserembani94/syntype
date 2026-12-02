# Performance: what Syntype ships and why

What a first visit downloads, the decisions behind it, and how to measure it again. The rules that keep typing fast are in CLAUDE.md, Performance; the measurements behind them are in "Why the typing rules" below.

## The first load today

The typing page's first load is **137.5 KB of JavaScript and 22.9 KB of CSS, gzip** (29 November 2026, with 19 languages). `npm run build` fails above **145 KB JS or 24 KB CSS** (`scripts/size-budget.mjs`), so Cloudflare won't deploy a change that grows it past that. Raise a limit only on purpose, with a comment beside it saying why.

What's in it, roughly (shares from the November 2026 analysis, before languages moved out):

| Part | Notes |
| --- | --- |
| React + ReactDOM | The largest piece (ReactDOM alone about 64 KB gzip). Stays: see the decisions below. |
| App code | The shell, the editor (typing engine, `CodeView`, suggestions, auto-close), the result screen. |
| React Aria | Its core (about 21 KB gzip); overlay code (`Dialog.js`, 31 KB) loads with the first dialog. |
| `cn` | Class merging, about 11 KB gzip. Stays: see below. |
| The language catalog | Names and sections of every language. Snippet names and lengths (`src/languages/snippetIndex.ts`, about 3.8 KB gzip, estimated) load with the picker, My runs and the leaderboards; each language's rules and snippets are their own file. |
| Icons, runtime | lucide-react ships only the icons used. |

For reference, two published budgets for first-load JavaScript: web.dev's 2018 figure of 170 KB, and Alex Russell's 2024 figure of 365 KB compressed for a 3-second load on a budget Android phone over a slow network (the Performance Inequality Gap). Syntype was at 172 KB before languages moved out.

## Decisions

### Languages load on demand (November 2026)

Every language's snippet text (24 KB gzip) and rules (11 KB) used to be in the first load, though a visit plays one language, and each new language added about 3 KB to every visit. Now the first load keeps a catalog of names and sections (`src/languages/catalog.ts`; since December 2026 the snippet index, `snippetIndex.ts`, and the blurbs stay out of it too) and each language is its own file (1–4 KB gzip), fetched for the language being played, the one My runs, the leaderboard or a replay shows, and all of them when the picker opens. Language pages preload their language with a `modulepreload` link; `/`, `/runs` and `/leaderboard` add it from a small boot script (the saved language). The single-file artifact keeps every language in its one script.

| Measured (slow phone and slow 4G emulated, median of 7) | Before | After |
| --- | --- | --- |
| First-load JavaScript, gzip | 172.2 KB | 137.3 KB (−20%) |
| First snippet on screen, `/` | 1,563 ms | 1,419 ms |
| First snippet, `/c` | 1,536 ms | 1,348 ms |
| First snippet, `/` with C++ saved | 1,558 ms | 1,391 ms |
| Leaderboard's first paint | 2,169 ms | 2,001 ms |

How it works and how to add a language: CLAUDE.md, "Registered once, loaded once".

### `cn` stays as it is (November 2026)

`cn` (shadcn's replacement for `clsx` + `tailwind-merge`) costs about 11.3 KB gzip and misreads three of Syntype's own classes (`text-display`, `text-display-sm`, `text-shadow-glow`). The options, measured:

| Option | Bundled, gzip | Fixes the misreads |
| --- | --- | --- |
| Today's `cn` | 11.3 KB | no |
| `cn` build mode (tables fitted to our CSS) | 9.6 KB | yes, with a build step and a generated file |
| `tailwind-merge` + `clsx`, set up for our sizes | 10.2 KB | yes, with a list kept by hand |
| `cn` with a runtime config extension | 16.9 KB | yes, but ships its compiler |
| `clsx` only (no merging) | 0.3 KB | n/a; 7 conflicts in our code to fix by hand, and every later override must avoid conflicts |

Kept: 1–2 KB isn't worth a build step or a hand-kept list while no code hits the misreads, and dropping merging trades 11 KB for a safety net shadcn's components rely on. The misreads are documented (`docs/design-system.md`, Merging classes) and pinned by `src/lib/cn.test.ts`, which fails once `cn` learns them.

### ReactDOM stays

ReactDOM is the largest single piece. The usual escape, Preact's compatibility layer, isn't a safe swap: React Aria depends on React internals and React 19 features, and the typing screen's render benchmarks are tuned to React's scheduler. It's paid once and cached for a year.

## Already right (checked November 2026)

- **No duplicates:** one copy each of React, React Aria and every other package, and no module in more than one chunk.
- **Tree shaking:** lucide-react ships only the icons used; React Aria arrives as small modules, so only what's imported ships.
- **Heavy code on demand:** the TypeScript service worker (3.9 MB, the TypeScript compiler) loads only when a JavaScript, TypeScript or Playwright snippet needs suggestions. My runs, the leaderboard, replays, the account dialogs, About and the share dialog are their own chunks; the pickers are fetched once the page is idle.
- **Admin kept out:** the admin page and gallery are a separate build, behind Cloudflare Access.
- **Caching:** Brotli on every file; hashed assets cached for a year (`immutable`); HTML revalidated on every visit, so a deploy shows at once.
- **No source maps in production;** only `measure:bundle` builds with them, into `.visual/`.
- **Snippet data files** (`/data/snippets/…`) are for the server, which replays submitted runs against them; the game doesn't fetch them.

- **No CSS from language data:** Tailwind doesn't scan `src/languages` (`src/styles/system.css`), which holds no UI, so a word in a snippet or a suggestion list (`ordinal`, `lowercase`, `resize`) can't become a utility class; `tailwind.test.ts` checks it with Tailwind's own scanner. Before the rule, three such classes shipped (39 bytes gzip).

## Why the typing rules (measured November 2026)

CLAUDE.md's Performance rules each come from a measurement on the longest snippet with the CPU slowed 4×:

- **Colour mixing, not opacity.** `CodeView` draws each character's state by mixing its token colour with the secondary text colour (`--tc`, `--a` in `src/styles/editor.css`). Hundreds of characters with their own `opacity` made every keystroke repaint the whole snippet: about 47 ms a key, against about 6 ms with mixing.
- **Only the editor and status bar render while typing.** Ten React Aria controls around the editor, left unmemoised, added 2.5–3.1 ms of React work per key, nearly tripling it; cheap as plain buttons, but not as React Aria components. Hence the memoised blocks in `src/blocks/` and `useStableCallback`.
- **No CSS transitions on anything a keystroke changes** (the caret aside). React Aria listens for transition events on the whole page, so each transition costs script time per key: a 60 ms colour fade on typed characters made typing about 1.5 ms slower per key.

## Typing cost and snippet size (measured November 2026)

The extended length (over 800 characters) made the longest snippet three times longer: Selenium's `test_checkout.py` is 2,277 characters on 72 lines, where the longest had been about 850. The cost of a keystroke grows with the whole snippet, not only the caret's line, so long snippets show work that's O(n) per key:

| Snippet | Characters | Main thread per key | Elements restyled per key | `bench:keys` (retired 1 Dec 2026) at 4×, median / p95 |
| --- | --- | --- | --- | --- |
| `customer_report.cbl` | 853 | 4.6 ms | 12.8 | 6.2 / 13.4 ms |
| `test_checkout.py` | 2,277 | 6.1 ms | 26.8 | 12 / 19.2 ms |

`measure:renders` measures 2.5 ms of React work per key on the longest snippet (1.6 ms before), with the header and settings row still not rendering. Typing stays smooth, but the backlog has an item to find the O(n) work. Part of it was in the reducer, which copied the whole action log on every key and walked the whole snippet for each once-a-second sample; on the server that made replaying the longest snippet take 22.8 ms against a 10 ms limit. The replay now runs in place in 1.0 ms (`docs/leaderboard.md`, "CPU per submitted run"). The game still copies the log each key (a few microseconds) and its character states (which the memoised lines need). The benchmark scripts play `test_checkout.py`, the longest, so this is what they measure from now on.

Not measured yet: the Google Fonts families, loaded from another site.

## The ghost (measured 2 December 2026)

Racing a ghost (`docs/design-system.md`, "Ghost") adds one element that moves on its own, so it was measured with `measure:restyle` on the longest snippet, 100 keys at a key a frame, before and after, and with a ghost racing (`--ghost`: the snippet typed once, then retried):

| | Main thread per key | Elements restyled per key | Style per key (recalcs) | Keydown handling |
| --- | --- | --- | --- | --- |
| Before (main) | 4.64 ms | 26.8 | 0.39 ms (201) | 0.058 ms |
| After, ghost off | 4.86 ms | 26.9 | 0.40 ms (201) | 0.055 ms |
| After, racing a ghost | 5.48 ms | 27.9 | 0.48 ms (399) | 0.050 ms |
| After review: reads before writes | 5.40 ms | 27.9 | 0.48 ms (303) | 0.050 ms |
| The pin, 2 December (box and pin measured back to back, two runs each) | box 5.93–7.50, pin 6.41–6.74 ms | 27.9 both | 0.50–0.69 / 0.55–0.57 ms (303) | 0.06–0.08 ms |

The pin (a bar with a head) replaced the dashed box at the same cost: the counts are identical, and the timings, which swing by up to 2 ms between runs on this container, overlap.

- **Ghost off** costs nothing measurable: its code isn't loaded, and the status bar gains a button that doesn't change while you type.
- **First load:** 140.2 → 143.0 KB of JavaScript (gzip; budget 145). What stays in it is what shows with the ghost off: the status-bar control's placeholder, the hook that finds a ghost (`useGhost`, which loads the rest), the choice and race wording, and the results line. The replay, the ghost's caret, its sources and its menu load on demand. 2.0 KB of the budget is left. (`indexAt`, the timeline search the ghost shares with replays, lives in `src/lib/timeline.ts` so importing it doesn't pull the replay engine into the first load: that cost 3.9 KB when it did.)
- **Racing** adds the ghost's box (+1 element) and a style recalculation on the frames it moves. Here it moves every frame, because its run was typed at a key a frame; at human speed it moves far less often. Its loop writes the box's style only when it changed (an unchanged write still restyled, 5.72 ms per key before that fix), reads every box and the scroll position before writing anything (writing first forced a layout mid-frame: 399 → 303 recalcs), runs only while a run is on, and never moves anything through a CSS transition. Key handling is unchanged: the ghost never makes React render (`typing-renders.browser.test.tsx` checks with a ghost on too).

## What each check costs (measured 1 December 2026)

On the cloud container that runs our sessions, on the maintenance round's code. These set the tiers in CLAUDE.md: `verify` runs before every push to main, `check:pages` when pages change, measurements only when their question comes up.

| Check | Time | Tier |
| --- | --- | --- |
| `npm run verify` (lint, types, 4,237 tests, knip; before oxfmt and type-aware lint were added) | about 90 s (lint under 1 s, `tsc` 12 s, unit tests 56 s, browser tests 18 s) | always |
| `npm run build` with the size budget | 19 s | always, and at every deploy |
| `check:csp`, `check:controls`, `check:a11y` (Light and Dark), run apart | 45 s, 56 s, 190 s; each starts with its own build and server | now one `check:pages`, when pages change |
| `measure:renders`, `measure:restyle` | 40 s, 41 s | on demand |
| `measure:contrast` (every theme) | 33 min | on demand, when a theme changes |

## Measuring

- `npm run build` prints the first load against its budget, and fails over it.
- `npm run build` prints the first load against its budget, then the chunks on demand, the TypeScript worker and admin-only code, gzip; `npm run build:page` prints the artifact page's size.
- `npm run measure:bundle`: a treemap of every module in each bundle (game, TypeScript worker, admin), with source maps, in `.visual/bundle/`. Use it to find what an import pulled in. It uses rollup-plugin-visualizer, pinned to an older release as a supply-chain precaution.
- Startup timing, keystroke cost and renders while typing: `scripts/visual/README.md`.
