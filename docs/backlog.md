# Backlog

Work that's agreed or open but not done, so it outlives any one working session. Take an item off when it's done (the commit says what changed), and add new ones here rather than only in a chat.

## Next

- **Find the per-key work that grows with the snippet.** A keystroke costs twice as much on the 2,277-character `test_checkout.py` as on an 853-character snippet (`docs/performance.md`, "Typing cost and snippet size"), so some of App's work per key is O(n) though `CodeView` re-renders only the caret's line. Profile with `bench:restyle` and `bench:renders`, find what walks the whole snippet, and make it proportional to the line.
- **Fix `shop.lol`.** `IM IN YR shop WILE …` isn't valid LOLCODE 1.2: a loop with a condition needs an operation and a variable (`IM IN YR shop UPPIN YR i WILE …`). Found while checking the extended snippets.

## Waiting on something

- **Compare real usage with the cost simulation.** Once the site has had a few weeks of real traffic, compare Cloudflare's dashboard (Workers requests and CPU per request, D1 rows read and written per day, storage) with the 30-day simulation and cost table in `docs/leaderboard.md` ("Cost and limits"), and update the doc and the limits where real usage differs. Needs the numbers from Atif's Cloudflare account.

## Parked

- **The typing test with a screen reader** (optional; may not be done). Let a screen-reader user follow the snippet, their position, mistakes and progress, for example announcing the current line and mistakes on request, without announcing every keystroke or slowing typing. Game design work more than code. After the usage comparison.
- **Forced-colours mode** (Windows High Contrast) isn't styled yet (CLAUDE.md, A7): ask Atif before relying on it.
- **Undecided design questions** listed in `docs/design-system.md`: a warning colour, a sheet for pickers on phones.

## Known limits, accepted


- Enter accepts a suggestion when the list offers a different word from the one typed (44 line ends across all snippets on 29 Nov 2026, such as `data` → `dataTaskWithRequest`), as VS Code does; press Esc first for a new line. Where the list only repeats the typed word, Enter makes the new line (`enterAccepts`).

- `cn()` misreads `text-display`, `text-display-sm` and `text-shadow-glow` (`docs/performance.md`); don't override them through `className`.
- In the single-file artifact, the share dialog's Download (and possibly Share and Copy) are blocked by the artifact's frame. The live site isn't affected.
