# Visual, accessibility and speed checks

Tooling for the design system work (and anything after it): every change to how
Syntype looks is compared against a baseline instead of judged by eye.

Checks pass or fail; measurements answer a question (is it faster, what's inside, does it look the same) and are taken when that question comes up. `npm run check:changed` says which a change needs.

| Command | Does |
| --- | --- |
| `npm run check:pages` | The page checks in one run, on one build and one server: `check:csp`, then `check:controls`, then `check:a11y` last. Every part runs even if one fails; the summary names each. `-- --themes a,b` goes to the accessibility part (default Syntype Light and Dark). The three remain their own commands, for working on one. |
| `npm run check:live` | A smoke check of the deployed site (or `-- --url <origin>`): home, a language page, the leaderboard, Settings and My runs load with their titles, mount, and log no errors or CSP violations, and the public read-only API answers. `-- --local` runs it against the local build and server here instead (`--no-build` to reuse the last). |
| `npm run check:visual` | Screenshots every state × theme × viewport into `.visual/<label>/`. `-- --compare <tag>` also captures that tag (in a git worktree, with its own scripts) and writes a pixel-diff report to `.visual/compare-<tag>/`. |
| `npm run check:a11y` | axe-core on the same pages. Fails on WCAG 2.0–2.2 A and AA rules; best practice is reported only. `-- --record` writes the report without failing. Every rule runs once per state × viewport in the first theme; the other themes run only the rules that depend on colour (`color-contrast`, `link-in-text-block`), since a theme changes nothing else. By default it checks Syntype Light and Dark, both held to WCAG AA; `-- --themes all` checks every theme. The gallery's states are left out by default: `src/gallery/gallery.browser.test.tsx` runs axe on the static gallery in every theme (failing on everything but contrast, which it records in a snapshot), so the gallery's focus, dialog and menu states run only when named, `--states gallery,gallery-focus,gallery-dialog,gallery-menu`. Exemptions, each with its reason, are `AXE_EXEMPTIONS` in `src/test/axeExemptions.ts`, shared with the browser tests. |
| `npm run measure:renders` | A measurement: how long each part of the typing screen takes to render per key, from React's profiling build (`<RenderMark>` regions, `src/lib/renderMark.tsx`) at 4× CPU slowdown. Also fails if the header or settings row renders at all, but that guard is a test in `npm run verify` now (`src/typing-renders.browser.test.tsx`). Builds the profiling version into `.visual/dist-profile/`, so `dist/` is never touched. |
| `npm run check:controls` | The typing screen's controls with a real keyboard and pointer: the settings row's toolbar keys, letters typed on a control going to the editor, Tab leaving controls, focus kept after a keyboard change, and the results keys (Enter, R, V). |
| `npm run measure:restyle` | What one keystroke costs, counted from a Chrome trace: elements restyled, style time, event handling and main-thread time per key. A measurement: take it before and after an editor CSS or `CodeView` change (`-- --label before`, then `after`). |
| `npm run check:csp` | Opens every kind of page (home, a language, My runs, leaderboard, policies, admin) on the local site with the real Content Security Policy and fails on any violation. |
| `npm run measure:bundle` | What's inside each bundle: builds the app (with its TypeScript worker) and admin into `.visual/bundle/dist/` with source maps, and writes a treemap (`app.html`, `worker.html`, `admin.html`) and its raw data (`.json`) per bundle to `.visual/bundle/` (rollup-plugin-visualizer; module sizes are minified, measured from source maps). Normal builds don't load the plugin. |
| `npm run measure:contrast` | The contrast report (`docs/contrast-testing.md`): every theme's role pairs, the colour vision study, what the browser draws per theme (axe's contrast rules, `scripts/visual/contrast.ts`), and the page that puts them together in `.visual/contrast/`. `-- --themes a,b` (and `--states`, `--viewports`, `--no-build`) narrows the browser measurement; `scripts/design/measure-contrast.mjs` runs the steps. |
| `npm run visual:fixtures` | Regenerates the test data in `fixtures/` (rerun after editing a snippet it uses). |

Sizes: `npm run build` prints the first load against its budget (`scripts/size-budget.mjs`, which fails the build over it), then what loads later: the chunks on demand (the largest three named), the TypeScript worker and admin-only code. `npm run build:page` prints the artifact page's size. Retired on 1 Dec 2026: `report:size` (the build prints the same sizes) and `bench:keys` (timings too noisy to compare; `measure:restyle` counts the same work exactly, and the render test guards what renders).

Subsets: `--states a,b --themes a,b --viewports phone,desktop`. `--no-build` reuses the last build in `.visual/dist-app/`.

## Running them

- **One at a time, on their own.** Each check builds the app and starts its own local server, and the timings (`measure:*`) are only comparable on an otherwise idle machine. Whatever builds or starts the server holds `.visual/lock` until it exits; a second one stops at once with "`<script>` is already running (pid …)". A lock left by a process that's gone (killed, crashed) is stale and taken over, so it never needs deleting by hand.
- **Their own build.** The app is built into `.visual/dist-app/` (`.visual/dist-profile/` for `measure:renders`' profiling build) and served from there with `wrangler dev --assets`, never from `dist/`: a check stopped halfway can't leave a strange build where `npm run build` and deploys look.
- **Port.** Without `VISUAL_PORT`, the server takes the first free port from 8787 up, chosen just before `wrangler dev` starts (and the next one if another check took it meanwhile), and prints it ("Local server: http://localhost:8788 …"). So checks in several worktrees at once need nothing set by hand; `.visual/lock` still guards one checkout. `VISUAL_PORT` wins when set (`VISUAL_PORT=8790 npm run check:csp`), and something already serving there is an error. The Worker accepts any `http://localhost` or `http://127.0.0.1` port as a development origin. `check:visual --compare <ref>` runs the older commit's own scripts, which may predate `VISUAL_PORT` (and the lock) and always use 8787.
- **How long.** Each starts with a build and a server start, about a minute. Rough times after that, on a laptop: `check:a11y` (default scope) 5–10 minutes and a few times that with `--themes all`; `check:visual` 20–40 minutes for every state × theme × viewport, twice that with `--compare`; `check:controls`, `check:csp`, `measure:renders` and `measure:restyle` a few minutes each; `check:pages` one build plus the three it runs. Use the subset options when working on one screen.

## How it stays repeatable

- **A local site with made-up data.** Each run builds the app, starts `wrangler dev` on the first free port from 8787 (or `VISUAL_PORT`) with a fresh local database (`.visual/state`), applies the migrations and `fixtures/seed.sql`. My runs states import `fixtures/history.json` through the app's own Import. Nothing comes from real players.
- **Throwaway secrets.** The server gets test values with `--var` (`config.ts`); `.dev.vars` is never read. Signed-in states carry a cookie signed with the test secret.
- **A fixed moment.** Playwright's clock starts at `FIXED_NOW`. Typing states pause it and replay a recorded run from the fixtures key by key, advancing the clock by each recorded gap, so results are identical every run.
- **No motion.** Reduced motion, animations frozen at capture, the text caret hidden and the smooth caret switched off (it glides into place frame by frame and can rest a sub-pixel apart). Every font face is loaded first, and a capture waits until no element has moved for 300 ms.
- **The same choices.** `Math.random` is seeded, so a language opens on the same snippet; pickers are opened from the keyboard, so the pointer doesn't hover a row; replays are paused at 40%.
- **Production build.** Vite (which runs these scripts) sets `NODE_ENV=development`; the build gets `production` back, or React's development build would be measured.

## Comparing

Images are compared with pixelmatch at a colour threshold of 0.015 (anti-aliased edges excluded), and an image counts as changed when more than 25 pixels differ. That catches a grey border moved seven steps (`compare.ts` has the numbers). Chromium is launched with rendering flags that keep runs identical (one colour profile, no font hinting, software raster).

About one page opening in ten still draws its text a shade differently: a few hundred scattered pixels nobody can see. In `--compare` mode, states with a changed image are captured again on both sides, up to twice, and an image counts only if it changed every time. A real change always repeats.

## Files

- `states.ts`: the 25 states and how each is opened. Add a state here when a screen is added.
- `walk.ts`: opens each state once per viewport and switches themes in place (the theme picker is reopened per theme). Captures settle the page again after each switch; `check:a11y` only finishes the theme's cross-fade (`quickThemes`).
- `server.ts`: the build (into `.visual/dist-<variant>/`), the local server and the lock; `runAlone` runs a check as its own command.
- `port.ts`: finds the free port. `config.ts` holds `FIRST_PORT` (8787), `FIXED_PORT` (from `VISUAL_PORT`) and `BASE`, which `startServer` sets through `setPort` once the server is up and also returns as `base`. The server is known to be this run's by a token it writes into the build (`visual-run.txt`) and reads back.
- `pages.ts`: `check:pages`. `csp.ts`, `controls.ts` and `a11y.ts` each export their check (`checkCsp`, `checkControls`, `checkA11y`), which expects the server running, and run it alone when they're the script asked for (`isEntry`).
- `make-fixtures.ts`: plays every fixture run through the real game (`src/test/harness.ts`).
- `run.mjs`: runs a script through Vite, which understands the languages' `?raw` imports.

The baseline before the design system revamp is the tag `ds-baseline`.
