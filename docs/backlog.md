# Backlog

The one list of work that's agreed or open but not done, so it outlives any one working session. A round's own to-do list lives in `docs/rounds/<date>.md` while the round runs; what's left of it at the end comes here.

Each item has a title, then `added <date> · impact · effort`, then why it matters and what to do. Impact uses the scale of the `evaluate-codebase` skill: **critical** (data loss, security, or bugs players see), **high** (will cause bugs or block growth), **medium** (friction), **low** (tidiness). Effort is **S** (under an hour), **M** (an afternoon) or **L** (a day or more). At the start of each round or feature, the top three by impact are offered for it. Take an item off when it's done; the commit says what changed.

## Next

- **Re-check the runs already on the leaderboards.** added 2026-12-01 · critical · S. Until 1 December three forged-run exploits passed `checkRun`. A scan of the public boards found nothing suspicious (26 boards, highest top 55 WPM). After the release that adds the admin Re-check tab, Atif presses "Re-check kept runs" once and moderates what it lists.
- **Re-inserting a word counts its letters as typed.** added 2026-12-01 · low · S. In a forged log, accepting the same suggestion twice in a row turns its suggested characters into typed ones (`completed[p]`, `src/lib/engine.ts`), lifting WPM; the 250 WPM cap bounds it, and the game never does it (the list closes after an accept). Reject two accepts with no key between them in `checkRun`, which changes no honest replay.
- **Type-aware lint's other rules.** added 2026-12-01 · low · M. oxlint-tsgolint's rules beyond promises are off (unbound-method 49 places, no-misused-spread 17, and five more); go through them and turn on what's worth it.
- **Find the per-key work that grows with the snippet.** added 2026-11-29 · medium · M. A keystroke costs twice as much on the 2,277-character `test_checkout.py` as on an 853-character snippet (`docs/performance.md`, "Typing cost and snippet size"), so some of App's work per key is O(n) though `CodeView` re-renders only the caret's line. Profile with `measure:restyle` and `measure:renders`, find what walks the whole snippet, and make it proportional to the line.
- **Fix `shop.lol`.** added 2026-11-29 · low · S. `IM IN YR shop WILE …` isn't valid LOLCODE 1.2: a loop with a condition needs an operation and a variable (`IM IN YR shop UPPIN YR i WILE …`). Found while checking the extended snippets.
- **A best still loading when the account menu opens is lost.** added 2026-12-01 · low · S. On a very short first run with a slow history read, opening the account menu at once drops that run's "New personal best" and the cat's cheer (`useRunOutcome`'s early return on `recorded.current`); the run itself is recorded. Keep the early return only once that run's best is known.
- **A blocked Google Fonts request on /admin.** added 2026-12-01 · low · S. A reviewer saw a CSP `connect-src` block of a fonts.googleapis.com request on the local /admin page. Find what makes it (a code font loaded through fetch?) and either allow it or stop it; `check:pages` should then cover /admin's console.
- **A hovered primary button falls below AA in Syntype Light.** added 2026-12-01 · medium · S. White on `bg-primary/80` (shadcn Button's hover) measures 3.97:1, under 4.5:1 for its text; found by axe during the re-check work. `pairs.ts` has no hover pairs, so T6 never saw it. Add hover states of the button variants to `pairs.ts`, then fix the hover in the Button component (a `Local edit:`) or the role.
- **Re-check: four small leftovers from review.** added 2026-12-01 · low · S. (1) A catch-up page after a lost answer isn't counted, so `detail` can undercount by up to a page; say so or count it. (2) Another admin's re-check id is accepted and merges into their row; return 404 unless the row's admin is the caller. (3) A lone log whose cost estimate passes ~8,000 µs is still replayed and dies with a 503 about five times before the page shrinks to it and skips it; mark it `too-costly` without replaying. (4) The running button has no `aria-disabled`, and two quick presses can start two runs; add `aria-disabled` and guard with a ref (`worker/lib/recheck.ts`, `src/admin/Admin.tsx`).

- **The language-dates test can time out under load.** added 2026-12-02 · low · S. `scripts/language-dates.test.mjs` reads git history and hit Vitest's 5 s default once during `verify` (it takes about 0.2 s alone). Give it a longer timeout, or read the history once for all languages.
- **One announcer for the app.** added 2026-12-02 · low · M. The race's result is announced through a status region the status bar keeps across runs, because a region that arrives with its words often isn't read. Results' "New personal best" and other one-off announcements could use one always-mounted announcer, so the timing is solved once (review of the ghost, round 2).
- **Ghost: leftovers from review.** added 2026-12-02 · low · S each. (1) The menu describes each choice in general; it could name the run you'd race ("62 WPM", "ada_l · 118 WPM") once known. (2) Visual states for the off-screen marker, a results screen with a race, and the leader found (`check:visual`, against the seeded server), so acceptance doesn't need a hand-written script. (3) The suggestion list can cover the ghost's box (a hint, so acceptable). (4) The loop keeps running while a run is paused, writing nothing; it could stop until resume.

## Waiting on something

- **Compare real usage with the cost simulation.** added 2026-11-29 · medium · M. Once the site has had a few weeks of real traffic, compare Cloudflare's dashboard (Workers requests and CPU per request, D1 rows read and written per day, storage) with the 30-day simulation and cost table in `docs/leaderboard.md` ("Cost and limits"), and update the doc and the limits where real usage differs. Needs the numbers from Atif's Cloudflare account.

- **No `<main>` landmark.** added 2026-12-01 · low · S. axe's best-practice rules `landmark-one-main` and `region` flag 26 and 10 pages: no view wraps its content in `<main>`. Wrap the view area in `<main>` (one per page).
- **The autocomplete status can't be read on touch.** added 2026-12-01 · low · S. `ServiceStatus` is a button with no action, so its Tip (why the service failed) never opens on a phone; it isn't in the gallery or `docs/design-system.md` either (D4). Open the reason on press, and add its three states to the gallery.
- **A test for Results' late "New personal best".** added 2026-12-01 · low · S. Rerender Results with `isBest` going false to true and assert the sr-only status text, and that a badge present at mount isn't announced twice.
- **A storage error behind a dialog is blurred.** added 2026-12-01 · low · S. When clearing runs (DeviceData) or this device's history (account deletion) fails, the error toast is announced but sits behind the dialog's overlay, blurred and out of reach. Show the failure inside the dialog too (an inline `role="alert"` line), keeping the retry.

## Parked

- **The typing test with a screen reader.** added 2026-11-29 · medium · L. Optional; may not be done. Let a screen-reader user follow the snippet, their position, mistakes and progress, for example announcing the current line and mistakes on request, without announcing every keystroke or slowing typing. Game design work more than code. After the usage comparison.
- **Forced-colours mode.** added 2026-11-29 · low · M. Windows High Contrast isn't styled yet (CLAUDE.md, A7): ask Atif before relying on it.
- **Undecided design questions.** added 2026-11-29 · low · S each. Listed in `docs/design-system.md`: a warning colour, a sheet for pickers on phones.

## Known limits, accepted

- Enter accepts a suggestion when the list offers a different word from the one typed (44 line ends across all snippets on 29 Nov 2026, such as `data` → `dataTaskWithRequest`), as VS Code does; press Esc first for a new line. Where the list only repeats the typed word, Enter makes the new line (`enterAccepts`).
- `cn()` misreads `text-display`, `text-display-sm` and `text-shadow-glow` (`docs/performance.md`); don't override them through `className`.
- In the single-file artifact, the share dialog's Download (and possibly Share and Copy) are blocked by the artifact's frame. The live site isn't affected.
