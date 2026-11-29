# Backlog

Work that's agreed or open but not done, so it outlives any one working session. Take an item off when it's done (the commit says what changed), and add new ones here rather than only in a chat.

## Next

- **Smart Enter.** While the suggestion list is open, Enter always accepts, as VS Code does by default. At a line end the list often shows the word just typed, so Enter "accepts" it and the new line is lost: 233 of the 268 line ends where the list is open, across every language. Agreed fix: VS Code's own `acceptSuggestionOnEnter: "smart"` (Enter accepts only when that changes the text; otherwise it makes a new line), one rule for everyone, no setting. In the other 35 the list offers a different word (`data` → `dataTaskWithRequest`) and Enter still accepts, as in VS Code. Plan: decide in a pure function in `src/lib/typing.ts`, use it for Enter in `src/App.tsx` (the run's log records what happened, so replays and the server check don't change), update the hint under the editor, make the test player press plain Enter where the rule allows, a browser test, and the README's autocomplete notes. Probably the Enter mistake reported earlier.

## Waiting on something

- **Compare real usage with the cost simulation.** Once the site has had a few weeks of real traffic, compare Cloudflare's dashboard (Workers requests and CPU per request, D1 rows read and written per day, storage) with the 30-day simulation and cost table in `docs/leaderboard.md` ("Cost and limits"), and update the doc and the limits where real usage differs. Needs the numbers from Atif's Cloudflare account.

## Parked

- **The typing test with a screen reader** (optional; may not be done). Let a screen-reader user follow the snippet, their position, mistakes and progress, for example announcing the current line and mistakes on request, without announcing every keystroke or slowing typing. Game design work more than code. After the usage comparison.
- **Forced-colours mode** (Windows High Contrast) isn't styled yet (CLAUDE.md, A7): ask Atif before relying on it.
- **Undecided design questions** listed in `docs/design-system.md`: a warning colour, a sheet for pickers on phones.

## Known limits, accepted

- `cn()` misreads `text-display`, `text-display-sm` and `text-shadow-glow` (`docs/performance.md`); don't override them through `className`.
- In the single-file artifact, the share dialog's Download (and possibly Share and Copy) are blocked by the artifact's frame. The live site isn't affected.
