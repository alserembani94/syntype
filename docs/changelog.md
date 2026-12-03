# Changelog

What changed for players, newest first, in their words rather than the code's. The `release` skill adds an entry for every release a player would notice; posts and promo images are drafted from it (the `promo` skill). Internal work (tooling, refactors, checks) stays in the commit history.

## 3 December 2026

- **Dockerfile and Docker Compose.** Two new entries in Data & config: Dockerfiles (multi-stage builds, cache mounts, slim and distroless images, health checks) and Compose files (services with health checks, workers, proxies, secrets and watch).

## 2 December 2026

- **The ghost is a cat.** The ghost you race is now a cursor with Syncat's ghost on top, in place of the dashed box: easier to follow, and it never covers the code you're about to type.
- **Race a ghost.** Turn on a ghost on the status bar (or in Settings, or Ctrl/⌘+K, then G) and a ghost caret replays a past run beside you: your own best on that snippet, or the leaderboard's #1 for your typing aids. The status bar says how many seconds ahead or behind you are, and the results say who won. Off unless you turn it on.
- **Race any run on a leaderboard.** “Race” on a board row, or “Race this run” on its replay, opens that snippet with the run as your ghost, using its typing aids for that race so it's fair; your own come back with the next snippet.

## 1 December 2026

- **A brand page.** [syntype.vercel.my/brand](https://syntype.vercel.my/brand) shows the logo and how to use it, the colours and type, Syncat's poses and how Syntype writes, with the logo and Syncat to download.
- **A new logo.** A keycap shaped like a cat's head, with a terminal prompt on it: typing, code and Syncat in one mark. It takes your theme's colours in the header, and it's the new browser tab icon.
- **Settings.** A page of its own at `/settings` (Ctrl/⌘ + ,): theme, code font and size, the smooth caret, Syncat, and your data on this device, with a live preview of the editor.
- **Twelve code fonts.** Type in JetBrains Mono, Fira Code, Intel One Mono, Geist Mono, Space Mono, Inconsolata, Kode Mono, Share Tech Mono, Press Start 2P, Monocraft, Maple Mono or Monaspace Neon, in three sizes. Only the one you pick is downloaded.
- **Fairer leaderboards.** Runs that skip part of a snippet, accept a suggestion the game couldn't have offered, or score above 250 WPM are now turned away, as the fair-play page says. Runs already on the boards will be re-checked against these rules.
- **Kept runs are checked again.** When the fair-play checks improve, the top runs kept on each board are replayed against the new rules, and the moderator looks at any that fail (the fair-play page says so).
- **Word delete follows the language.** Ctrl+Backspace (⌥ on a Mac) deletes words by each language's own word characters, so a COBOL name like `WS-TOTAL` or Swift's `@State` goes in one press, and `$` no longer joins words in languages that don't use it. Runs recorded before replay exactly as they were.
- **Personal bests come from your run history**, so clearing your runs clears their bests too.
- **Smaller fixes.** Back restores the language and length you were on; the autocomplete status wraps on narrow phones and no longer takes the keyboard away from the editor; deleting your account always signs you out; clearing or exporting your runs says so if the browser's storage fails.

## 30 November 2026

- **Meet Syncat.** A small pixel cat on the status bar keeps you company: it naps while you type, wakes when you pause, celebrates a finished run, dashes when you beat your usual speed, and purrs or sends a heart when you pet it. Turn it off in Settings.

## 29 November 2026

- **Extended snippets.** A fourth length for snippets over 800 characters, about 3 to 6 minutes of typing.
- **Smarter Enter.** With suggestions open, Enter makes a new line when the suggestion is the word you already typed, as VS Code's "smart" setting does; the exact word you typed always comes first in the list.
- **New languages.** Java, Kotlin, Swift and Objective-C in Applications, and LangChain and LangGraph in a new AI & LLM section.
- **The languages page** lists every language's settings, rules and snippets, with the date each was added.

## 27 November 2026

- **Share your score** as a square image from the results screen.
- **C, C++ and C#**, each with 15 snippets and a page of its own.
- **Easier to read.** Every theme but One Dark Pro now meets WCAG AA contrast, and there's a new Light High Contrast theme.
- **Faster first load.** Each language's snippets load when you need them.

## 25 November 2026

- **The leaderboards.** Sign in with GitHub or Google to put your best runs on a board for every snippet, checked on the server by replaying your keystrokes. My runs keeps every run on your device, with replays.
- **Themes**, including three for colour vision deficiencies.
- **Many languages**: Python, TypeScript, Go, Rust, PHP, YAML, PostgreSQL, COBOL, x86-64 Assembly, Brainfuck, LOLCODE, and Playwright, Selenium and pytest tracks, with VS Code-style auto-close and suggestions.
