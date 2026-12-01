# Backlog

The one list of work that's agreed or open but not done, so it outlives any one working session. A round's own to-do list lives in `docs/rounds/<date>.md` while the round runs; what's left of it at the end comes here.

Each item has a title, then `added <date> · impact · effort`, then why it matters and what to do. Impact uses the scale of the `evaluate-codebase` skill: **critical** (data loss, security, or bugs players see), **high** (will cause bugs or block growth), **medium** (friction), **low** (tidiness). Effort is **S** (under an hour), **M** (an afternoon) or **L** (a day or more). At the start of each round or feature, the top three by impact are offered for it. Take an item off when it's done; the commit says what changed.

## Next

- **Run the checks on the maintenance round.** added 2026-12-01 · critical · M. It was merged with only `tsc -b` and lint, so nothing in it has run. Run `npm run verify`, then the slow checks `npm run check:changed` lists. Watch first: the harness's word characters against R8/R9; `deletion.api.test.ts`'s `pragma_table_info`; the API tests' 30 s timeouts; the golden logs' exact numbers; `navigate.test.ts`'s stubbed globals; the status button and Results' late "New personal best" announcement under axe. Then confirm the snippet-index size in `docs/performance.md` from the sizes `npm run build` prints.
- **`report:contrast -- --themes` doesn't narrow the page measurement.** added 2026-12-01 · low · S. The flags reach only the last script in its `&&` chain (`contrast-report.ts`), though `scripts/visual/contrast.ts`'s header and `docs/contrast-testing.md` say they narrow it. Pass them through to each step, or fix the docs; `add-theme` runs `scripts/visual/contrast.ts --themes <id>` directly meanwhile.
- **Find the per-key work that grows with the snippet.** added 2026-11-29 · medium · M. A keystroke costs twice as much on the 2,277-character `test_checkout.py` as on an 853-character snippet (`docs/performance.md`, "Typing cost and snippet size"), so some of App's work per key is O(n) though `CodeView` re-renders only the caret's line. Profile with `bench:restyle` and `bench:renders`, find what walks the whole snippet, and make it proportional to the line.
- **Fix `shop.lol`.** added 2026-11-29 · low · S. `IM IN YR shop WILE …` isn't valid LOLCODE 1.2: a loop with a condition needs an operation and a variable (`IM IN YR shop UPPIN YR i WILE …`). Found while checking the extended snippets.
- **A best still loading when the account menu opens is lost.** added 2026-12-01 · low · S. On a very short first run with a slow history read, opening the account menu at once drops that run's "New personal best" and the cat's cheer (`useRunOutcome`'s early return on `recorded.current`); the run itself is recorded. Keep the early return only once that run's best is known.

## Waiting on something

- **Compare real usage with the cost simulation.** added 2026-11-29 · medium · M. Once the site has had a few weeks of real traffic, compare Cloudflare's dashboard (Workers requests and CPU per request, D1 rows read and written per day, storage) with the 30-day simulation and cost table in `docs/leaderboard.md` ("Cost and limits"), and update the doc and the limits where real usage differs. Needs the numbers from Atif's Cloudflare account.

## Parked

- **The typing test with a screen reader.** added 2026-11-29 · medium · L. Optional; may not be done. Let a screen-reader user follow the snippet, their position, mistakes and progress, for example announcing the current line and mistakes on request, without announcing every keystroke or slowing typing. Game design work more than code. After the usage comparison.
- **Forced-colours mode.** added 2026-11-29 · low · M. Windows High Contrast isn't styled yet (CLAUDE.md, A7): ask Atif before relying on it.
- **Undecided design questions.** added 2026-11-29 · low · S each. Listed in `docs/design-system.md`: a warning colour, a sheet for pickers on phones.

## Known limits, accepted

- Enter accepts a suggestion when the list offers a different word from the one typed (44 line ends across all snippets on 29 Nov 2026, such as `data` → `dataTaskWithRequest`), as VS Code does; press Esc first for a new line. Where the list only repeats the typed word, Enter makes the new line (`enterAccepts`).
- `cn()` misreads `text-display`, `text-display-sm` and `text-shadow-glow` (`docs/performance.md`); don't override them through `className`.
- In the single-file artifact, the share dialog's Download (and possibly Share and Copy) are blocked by the artifact's frame. The live site isn't affected.
