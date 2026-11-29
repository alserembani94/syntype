# Backlog

Work that's agreed or open but not done, so it outlives any one working session. Take an item off when it's done (the commit says what changed), and add new ones here rather than only in a chat.

## Next

Nothing agreed is waiting to be built.

## Waiting on something

- **Compare real usage with the cost simulation.** Once the site has had a few weeks of real traffic, compare Cloudflare's dashboard (Workers requests and CPU per request, D1 rows read and written per day, storage) with the 30-day simulation and cost table in `docs/leaderboard.md` ("Cost and limits"), and update the doc and the limits where real usage differs. Needs the numbers from Atif's Cloudflare account.

## Parked

- **The typing test with a screen reader** (optional; may not be done). Let a screen-reader user follow the snippet, their position, mistakes and progress, for example announcing the current line and mistakes on request, without announcing every keystroke or slowing typing. Game design work more than code. After the usage comparison.
- **Forced-colours mode** (Windows High Contrast) isn't styled yet (CLAUDE.md, A7): ask Atif before relying on it.
- **Undecided design questions** listed in `docs/design-system.md`: a warning colour, a sheet for pickers on phones.

## Known limits, accepted

- An exact keyword can rank below a longer one in the suggestion list: after `@main`, `@MainActor` scores 61 and `@main` 59, because `fuzzyMatch` (`src/lib/suggest.ts`) gives the capital M a strong-position bonus. Smart Enter then accepts the longer word. Swift leaves `@MainActor` out of its keywords for now; worth checking the ranking against VS Code's `fuzzyScore`, where an exact match should come first.

- Enter accepts a suggestion when the list offers a different word from the one typed (35 line ends across all snippets, such as `data` → `dataTaskWithRequest`), as VS Code does; press Esc first for a new line. Where the list only repeats the typed word, Enter makes the new line (`enterAccepts`).

- `cn()` misreads `text-display`, `text-display-sm` and `text-shadow-glow` (`docs/performance.md`); don't override them through `className`.
- In the single-file artifact, the share dialog's Download (and possibly Share and Copy) are blocked by the artifact's frame. The live site isn't affected.
