# Syntype

A typing speed test for code, in the spirit of monkeytype. It uses real code snippets, colours them like an editor, and reports how fast and how accurately you type them. Languages: JavaScript, TypeScript, Python, C, C++, C#, Java, Kotlin, Objective-C, Swift, Rust, Go, x86-64 Assembly, PHP, YAML, Dockerfile, PostgreSQL, COBOL, Brainfuck and LOLCODE, plus framework tracks (Playwright, Selenium, pytest, LangChain, LangGraph and Docker Compose). The game is built so more can be added.

## Run it

```bash
npm install
npm run dev
```

Other scripts: `npm test` (unit and playthrough tests, Vitest), `npm run build`, `npm run lint`, `npm run format`.

`npm run build:page` builds `dist-page/index.html`: the whole app as one self-contained page, for hosts that serve a single HTML file (such as a claude.ai artifact). It runs its own build with every on-demand view inlined into one script. The TypeScript worker is embedded in the page gzipped (about 1.4 MB instead of 4 MB), decompressed and started from a `blob:` URL as a classic worker when the player first types, so it runs even where the page has no address of its own or sits in a sandboxed frame. The regular `npm run build` keeps the worker as a separate file.

## Deploy

The site deploys to Cloudflare as a Worker with static assets (`wrangler.jsonc`): `npm run build` produces `dist/`, and Cloudflare serves those files as they are. A small Worker (`worker/index.ts`, its own `tsconfig.worker.json`) answers `/api/*` only, for the leaderboard (`docs/leaderboard.md`); every other request is a file and never runs code. Public settings (OAuth client IDs, the Turnstile sitekey) are `vars` in `wrangler.jsonc`; secrets are added in the dashboard (Workers & Pages → syntype → Settings → Variables and Secrets), never in the repo. After changing `wrangler.jsonc`, run `npx wrangler types worker/worker-configuration.d.ts`.

The API's database is D1 (`DB`); its tables are migrations in `migrations/`. The build's deploy command is `npm run deploy`, which applies new migrations and then deploys. To run the site with its API locally: put local secrets in `.dev.vars` (not committed; Cloudflare's always-pass Turnstile test key works locally) and run `npm run dev:api`, which serves it at http://localhost:8787. The API's code is in `worker/lib/`, tested against a local D1 database with GitHub, Google and Turnstile simulated (`worker/lib/*.api.test.ts`, sharing `worker/lib/test-api.ts`). `public/_headers` caches the hashed files in `/assets/` for a year and keeps `index.html` fresh, so a new deploy shows up at once.

**The admin page** (`/admin`, built from `admin.html` and `src/admin/` by `vite.admin.config.ts` into its own `admin-assets/`, so the game's bundle never includes it) is the report queue, player search (rename, hide, sign out everywhere), the action log, and Re-check, which replays every kept run with today's checks and lists the ones that fail (it changes nothing; `docs/leaderboard.md`, Moderation). Cloudflare Access guards `/admin` and `/api/admin`, and the API also checks Access's signed token on every admin request (`worker/lib/access.ts`, against `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`), so the API refuses anything that didn't come through Access. With `npm run dev:api`, http://localhost:8787/admin works without Access, as `admin@localhost`.

- **From GitHub (recommended):** in the Cloudflare dashboard, Workers & Pages → Create → import this repository. Build command `npm run build`, deploy command `npm run deploy` (it applies new D1 migrations, then deploys; plain `npx wrangler deploy` would skip the migrations). Every push to `main` then deploys.
- **From your computer:** `npx wrangler login` once, then `npm run build && npm run deploy`.

## How it plays

- Nothing is scored on screen while you type: no clock, no WPM, no accuracy, no personal best. Timing starts quietly on your first key, and everything appears on the results screen when you finish. The status bar does show your line, column and how many characters are done. The **new snippet** button next to the language button, or `Ctrl+Enter` (`⌘+Enter` on a Mac), loads a different snippet. `Esc` only ever closes things (the suggestion list, a picker), so it can't throw a run away.
- **Layout:** the header has the logo, two tabs, **Type** and **My runs**, and small buttons for **About** (ⓘ) and the **theme** (◑). Above the editor is everything that changes the run: language, length, typing aids, and **new snippet** on the right. Keyboard hints sit under the editor.
- **Smooth caret** (on by default; switch it off in Settings): the caret glides between letters (150 ms, `--caret-glide`) and doesn't blink while moving; it jumps to a new line rather than sliding across the text. When it crosses several letters at once, as when a suggestion fills in a word, a comet tail streaks behind it and the inserted text flashes. Replays always use it, and keep text that came from suggestions tinted. With "reduce motion" set on the computer, nothing glides or flashes.
- **My runs** (`/runs`): your personal board, from the run history below. Summary cards (runs, time typing, best for the chosen length, your last 10 runs against the 10 before), then a language's snippets of one length, each with its best, average, accuracy, run count, trend and when you last played; unplayed snippets are listed too, with **type it**. Filter by typing aids (any, all on, all off, or an exact combination). Open a snippet for a chart of every run and the list of runs, with **Type this snippet**; any run whose keystrokes were kept has **▶ replay**, which plays it back in the editor at its own pace (0.5× to 4×, with a scrubber), mistakes included and pauses cut out. At the bottom: **Keep my history safe** (asks the browser not to delete it), **Export**, **Import** and **Clear** (one language, or everything). On the site, where you are on the board is part of the address, so Back and bookmarks work; the page isn't indexed by search engines. Keys don't type while My runs is open, and a run in progress pauses.
- **Signing in** (on the site, not in the single-file artifact): **Sign in** in the header, with **GitHub** or **Google**, asking for the basic profile only (no email). The first time, you confirm a **leaderboard name**, prefilled with your GitHub username or your Google first name plus digits: 3–24 characters (letters, numbers, spaces, `-`, `_`), unique whatever the case, changeable once a week. Once signed in, the header shows your name, with a menu to change it, open My runs or sign out. Playing never needs an account. Signed in with a name, every finished run of at least 75% accuracy is sent to the leaderboard: the server replays its keystrokes against the snippet and checks the typing is human (`docs/leaderboard.md`), and the results screen and My runs show what happened. **Leaderboard** in the header lists each language's snippets with their top score; each snippet's board shows the top 15 (filterable by typing aids), your own place, replays of the top runs, and a flag to report a run or a name. Signed in, **Account & data** in the account menu hides you from the boards, lists and deletes your entries, downloads everything kept about you, and deletes your account. `/fair-play` has the rules, and `/privacy` what's kept and why (published once a contact address is set in `src/seo/policies.ts`).
- **Run history:** every finished run is saved in your browser (IndexedDB) with its keystroke log, for the personal board. Results are kept for every run; logs only for each snippet's best 3 runs and your last 10. Nothing leaves your device, and where the browser won't store data (some private windows), the game simply doesn't save.
- **Length:** short (under 120 characters), medium (up to 300), long (up to 800) or extended (over 800, about 3–6 minutes of typing). There is no mixed "any" option: a short snippet's best WPM runs well above a long one's for the same typist, so speeds are only ever compared within one length. Personal bests saved under the old "any" are dropped.
- **Language:** the button above the editor (`</> JavaScript`), or `Ctrl+Shift+L` (`⌘+Shift+L`), opens a searchable list of languages, grouped into sections (Web, Systems, Applications, Scripting, Data & config, Testing & QA, AI & LLM, Mainframe, Esoteric). Type to filter by name, extension, alias (`golang`, `sql`, `yml`) or section (`web` lists every web language), `↑`/`↓` and `Enter` to choose, `Esc` or a click outside to close. While it's open, keys go to the search and a run in progress is paused.
- **Settings:** the gear at the top right, or `Ctrl+,` (`⌘+,`), opens Settings (`/settings`): a live preview of the editor on the snippet you're on, the theme (as cards with their colours), the **code font** and its size, the smooth caret and Syncat, and the run history on this device (storage used, keep it safe, export, import, clear). Every change applies at once and is saved on the device. The twelve code fonts are JetBrains Mono (the default), Fira Code, Intel One Mono, Geist Mono, Space Mono, Inconsolata, Kode Mono, Share Tech Mono and Press Start 2P from Google Fonts, and Monocraft, Maple Mono and Monaspace Neon served from the site itself (`src/assets/fonts`, licences in `public/fonts`: Monocraft cut down to ASCII from its release; Maple Mono and Monaspace Neon, whose licences reserve their names, as Fontsource publishes them, unchanged). Only the chosen font is downloaded, and the boot script in `index.html` requests it before the first paint. Wide fonts are drawn smaller so lines stay about as long (Press Start 2P at 0.6), pixel fonts snap to whole pixels of their design, and a font without an italic shows comments upright (`src/lib/fonts.ts`). The font only changes the code, its line numbers and the suggestion list; the tab bar and status bar stay in JetBrains Mono.
- **Theme:** the ◑ button at the top right, or `Ctrl+K` then `T` (`⌘+K` then `T`), opens the theme list for a quick switch (themes only; **More settings** at the bottom leads to Settings). **System** (the default) uses Syntype Light or Syntype Dark to match your computer; the others are Syntype Light and Dark themselves, **Dark High Contrast** and **Light High Contrast** (VS Code's own high-contrast themes), **One Dark Pro**, **GitHub Light**, **Green Phosphor** (a retro terminal with a soft glow), and three **colour vision** themes, for **protanopia**, **deuteranopia** and **tritanopia**. Every theme except One Dark Pro (which keeps its original comment and error colours) meets WCAG 2.2 AA in every colour and carries a **WCAG AA** badge in the list, and searching "accessible" finds them. The colour vision themes are built on GitHub Dark with GitHub's colour-blind error and success colours, and code colours chosen so that text, comments, mistakes and each kind of code stay clearly apart as someone with that colour vision sees them (checked in the tests with the Machado et al. 2009 simulation). Resting on a theme in the list previews it (after a short pause, so sweeping past rows doesn't flash each one), and colours cross-fade rather than switch at once; `Enter` or a click keeps it, `Esc` puts the previous one back. The choice is saved and applied before the page first draws, so it never flashes the default colours.
- When the page can't receive keys (on first load in a frame, after clicking elsewhere, or when switching tab or window), the code blurs and asks you to click, or tap on phones. Mid-run, this **pauses the clock**. Time away isn't counted, and results show how long you were paused.
- **Results:** WPM and accuracy beside a per-second chart (wpm, raw, and errors as ✕ with their own axis). Below that: test details, raw WPM, characters (right / wrong / suggested / auto-inserted), **consistency** (100% minus the variation in your per-second speed, shown for runs of 3 seconds or more) and time. A second row has code speed, keys saved, symbol accuracy and the keys you missed most. **Review** (`v`) shows the snippet with your mistakes, suggested text and auto-inserted text marked.
- **Sharing a score:** the share button on the results screen, or `s`, opens a square 1080 × 1080 image of the run in the current theme: WPM, accuracy, language, length, snippet, the typing aids that were on, a personal-best badge when it is one, the date and the language's page. **Share** (where the browser can share files, as on phones) opens the system share sheet with the image and a line of text; **Copy image** puts it on the clipboard; **Download** saves `syntype-<language>-<wpm>wpm.png`. X and Threads can't take an image through a link, so these are how it gets into a post. The image is drawn on a canvas in the browser (`src/lib/shareImage.ts`, loaded only when the dialog opens) and never uploaded. In the single-file artifact, downloading, and possibly sharing and copying, are blocked by the artifact's frame.
- **Ad spaces:** placeholders only for now, at fixed sizes so nothing shifts once they're filled: a 728×90 banner on the results screen, below the buttons (it narrows on small screens), and a 160×600 column either side of the app on screens at least 1360px wide and 680px tall, which fades back while you type. Sizes are in `src/lib/ads.ts`, the placeholder in `src/components/AdSlot.tsx`.
- **Auto-indent** (on by default) skips the leading spaces after Enter, the way an editor would. Skipped spaces don't count toward your score. With it off, you type the indentation, and Tab inserts 2 spaces.
- **Auto-close** (on by default) behaves like VS Code:
  - Typing `(`, `[`, `{` or a quote inserts the closer after the caret (highlighted). Type the closer to step over it, or press `→` / `End` to move past it.
  - Enter between `{` and its closer moves the closer down onto its own line. At the end of the block, Enter steps over that line break (and its indentation), counted as typed, like typing over an auto-inserted closer; `↓` moves past it too. (VS Code would add a blank line there; Syntype follows what players press.)
  - VS Code's rules apply: quotes don't auto-close inside strings, `'` and `` ` `` don't inside comments, and no quote closes right after a letter or digit. Nothing auto-closes unless the next character is whitespace, end of line or one of `;:.,=}])>`.
  - Backspace on an opener also removes the closer it inserted.
  - The one difference from VS Code: a mistyped opener doesn't auto-close anything.
  - Closers you move past with `→`, `End` or `↓` don't count toward WPM.
- **Autocomplete** (on by default) behaves like VS Code's suggestion list (IntelliSense):
  - It opens as you start a word or type a trigger character such as `.`, but not for words inside strings or comments (VS Code's `quickSuggestions` defaults). A quote is a trigger character, so `"` can still offer a string union's values. Matching is fuzzy, so `uC` finds `useCallback`.
  - `Tab` or `Enter` accepts, `↑`/`↓` choose and `Esc` closes. Clicking or tapping a row also accepts. Enter follows VS Code's `acceptSuggestionOnEnter: "smart"`: it accepts only when that changes the text, so at the end of a line where the list shows the word you just typed (`return`, `@end`), Enter makes the new line. When the list offers a different word, Enter accepts it; press `Esc` first if you want a new line. The hint under the editor says which Enter will do.
  - Ranking follows VS Code: match quality, then the language's own priority (names from the file before globals and keywords), then alphabetical. Recommended items are pre-selected.
  - Accepting a wrong suggestion inserts it anyway, and its letters are checked like typed ones.
- **Python suggestions** come from keywords, words you've typed, and vocabulary for Python's built-ins plus the standard-library modules a snippet imports (`json`, `re`, `collections`, `pathlib`, `asyncio` and more). There's no type engine for Python yet, so after a dot on an unknown value it offers common `str`/`list`/`dict`/`set` methods. Auto-close follows VS Code's Python configuration, including string prefixes (`f"`, `r'`), and indentation is 4 spaces.
- **Rust suggestions** work the same way: keywords, typed words, the prelude (`Vec`, `String`, `Option`, `Some`/`None`, primitive types, macros like `println`/`vec`) and the `std` modules a snippet `use`s (`collections`, `fs`, `io`, `fmt`, `thread`, `sync`). Both `.` and `::` open member lists, so `String::` offers `new`/`from` and `HashMap::` offers `new`. Auto-close follows VS Code's Rust configuration: brackets and `"` only, with no `'` pair because Rust uses `'` for lifetimes and chars. Indentation is 4 spaces (rustfmt).
- **Go suggestions** cover keywords, typed words, built-ins (`len`, `make`, `append`…) and the standard-library packages a snippet imports, including inside an `import ( … )` block (`fmt`, `strings`, `errors`, `sync`, `time`, `net/http`, `encoding/json`, `context` and more). A package's members follow its last path part, so `net/http` gives `http.`. Go is indented with **tabs**, as gofmt does: auto-indent skips them, Tab types one, they display 4 columns wide, and the status bar shows "Tab Size: 4". Auto-close follows VS Code's Go configuration, including backtick raw strings and `'` runes.
- **PHP suggestions** cover keywords, typed words and PHP's built-in functions, classes and constants (no imports needed). `$` is part of a word, as in VS Code's PHP word pattern, so `$us` finds `$user`. Both `->` and `::` open member lists (`PDO::` offers `FETCH_ASSOC`). Auto-close follows VS Code's PHP configuration, where brackets don't auto-close inside strings, so `"{$name}"` types as written. Indentation is 4 spaces (PSR-12).
- **YAML suggestions** offer words from the file, as VS Code does, plus the keys of formats Syntype recognises from the file's shape: GitHub Actions, Docker Compose, Kubernetes, GitLab CI, OpenAPI and Ansible. That stands in for the schema-based completion the YAML extension gives VS Code. Keys are highlighted, and auto-close follows VS Code's YAML configuration (brackets and both quotes, so `${{ … }}` expressions nest). Indentation is 2 spaces.
- **Dockerfile** snippets are multi-stage builds, cache mounts, slim and distroless images and health checks. Instructions are keywords and variables (`$NAME`, `${NAME}`) are coloured; suggestions add the instructions' flags (`--from`, `--mount`, `--chown`). Continuation lines are 4 spaces. **Docker Compose**, a track on YAML, has Compose files with its keys always suggested.
- **PostgreSQL** snippets follow the PostgreSQL docs' style: keywords uppercase, types lowercase. Keywords are highlighted in any case, types (`integer`, `timestamptz`, `jsonb`) in their own colour, and `$$ … $$` function bodies as strings. Suggestions cover keywords, PostgreSQL's built-in functions and types, and tables, columns and aliases typed earlier (`u.` offers columns). Auto-close follows VS Code's SQL configuration, including the `N'` prefix.
- **x86-64 Assembly** is NASM (Intel) syntax for Linux: labels at column 0, instructions one level (4 spaces) in. Instructions, directives and registers are matched in any case; labels (`_start:`, `.loop:`) are coloured as names and registers as types, `;` starts a comment, and hex numbers (`0x3c`) are numbers. Suggestions cover instructions, directives, registers, and labels and data names typed earlier; a local label like `.loop` is one word, dot included. VS Code has no built-in assembly support, so auto-close comes from the most used x86-64 assembly extension (`13xforever.language-x86-64-assembly`: brackets and `"`). Every snippet is real code, checked in the tests: NASM assembles each one, programs are run and their output checked, and functions are called from a small C program (skipped where NASM, ld or a C compiler isn't installed).
- **COBOL** is written in **fixed format**: code starts at column 8 (Area A), statements at column 12 (Area B), nothing past column 72. Auto-indent skips the 7-column margin, so typing starts at column 8. Hyphenated words (`WS-TOTAL`, `END-PERFORM`) are single words for highlighting and suggestions, keywords are matched in any case, and `*>` starts a comment. Suggestions cover keywords, intrinsic functions (`UPPER-CASE`, `CURRENT-DATE`) and data names declared earlier. VS Code has no built-in COBOL support, so auto-close comes from the widely used COBOL extension (`bitlang.cobol`).
- **Esoteric:** **Brainfuck** is a pure symbol drill: its eight commands are coloured by role (`+ -` values, `< >` moves, `[ ]` loops, `. ,` input and output) and everything else is a comment. Every snippet is a working program, checked by running it through an interpreter in the tests. **LOLCODE** has its lolcat keywords (`HAI`, `I HAS A`, `VISIBLE`, `O RLY?`, `KTHXBYE`), `BTW` and `OBTW … TLDR` comments, and suggestions for keywords and variables. Neither has built-in VS Code support, so auto-close comes from their VS Code extensions (Brainfuck: only `[`).
- **Testing & QA** holds framework tracks built on a language Syntype already has: **Playwright** on TypeScript, with type-aware autocomplete for `page`, locators and `expect` matchers through a `@playwright/test` type stub; **Selenium** on Python (`webdriver`, `By`, `WebDriverWait`, expected conditions); and **pytest** on Python (`pytest.mark`, `raises`, `approx`, built-in fixtures). Each keeps its base language's highlighting, auto-close and indentation.
- **AI & LLM** holds **LangChain** on Python: LangChain 1.x chat models, prompts, LCEL chains (`prompt | model | parser`), structured output, tools, `create_agent` and retrieval, with suggestions for its names (`init_chat_model`, `ChatPromptTemplate`, `with_structured_output`, `bind_tools`). Snippets take the model from configuration rather than naming one. **LangGraph**, also on Python, covers LangGraph 1.x graphs: typed state, nodes and edges, conditional routing, loops, checkpoints per thread and pausing for approval with `interrupt` and `Command`.
- After a member trigger (`.`, `::`, `->`), in languages without a type engine, the vocabulary's methods are listed before words from the file, and the language's keywords are never offered as members.
- **Autocomplete is type-aware** for JavaScript and TypeScript: their snippets both get suggestions from TypeScript's real language service, the engine VS Code uses for both, running in a Web Worker. JavaScript is analysed for inference only (no type errors), as VS Code does without `// @ts-check`. Names it can't resolve are offered as plain words, as in VS Code. It knows the types declared in the snippet: after `interface User { name: string }`, `u.` offers `name`, `users.filter((x) => x.` knows `x` is a `User`, and `Pick<>`, generics, union narrowing, enums and string-literal unions (`"up"`) all work. It only sees what you've typed so far, as a real editor would, so a typo breaks suggestions there too. The status bar shows "… autocomplete starting…" while it loads (about a second). Until then, and if it can't start, basic suggestions (keywords and words you've typed) are used. If it can't start, hovering over the status-bar label shows why.
- **Commit characters** (VS Code's): with the list open, typing `.` `,` `;` or `(` accepts the selected item and then types the character. They apply everywhere except where you're declaring a new name, because the service knows those spots. Basic suggestions have none, since they can't tell when a new name is being declared. An exact, fully typed word always outranks longer words it starts (VS Code's full-match boost), so typing `fetch(` commits `fetch`, not `fetchUser`.
- **Scoring with assists:** WPM counts only characters you typed. **Code speed** counts every right character on screen, including suggested and auto-inserted text, and **keys saved** shows what suggestions saved you.
- WPM is correct typed characters ÷ 5 per minute. Accuracy counts every keystroke, so fixed mistakes still cost you. Symbol accuracy covers brackets, `=>`, `;` and the like.
- **Personal bests** come from your run history on this device (IndexedDB; `localStorage` only where a browser can't keep history), separately for each language, length, and auto-close and autocomplete setting (auto-indent isn't part of it). Runs under 75% accuracy don't count.
- `Ctrl+Backspace` deletes a word.

## Pages and SEO

The site lives at https://syntype.vercel.my. Every language has its own page (`/python`, `/rust`, `/cobol` …) that opens with that language selected; choosing another language moves to its page, so the address can be shared. The build writes these pages from `src/seo/site.ts`, each with its own title, description, canonical URL, link preview (Open Graph and Twitter tags with `public/og.png`), structured data, and an intro, FAQ and language list in the HTML itself, so search engines and link previews can read them without running any script. Once the app runs, that intro moves out of the page into an **About** dialog, opened from the ⓘ button in the header; its language links switch language without reloading. `sitemap.xml` and `robots.txt` are generated from the same list.

`node scripts/og-image.mjs` re-renders the preview image (from `scripts/og/og.html`, in Syntype Light) and the home screen icon; run it after adding a language, since the image counts them.

## Shortcuts

Every plain key is typing, so shortcuts use Ctrl (⌘ on a Mac; either works everywhere). They're defined in `src/lib/shortcuts.ts`.

| Keys | Does |
|---|---|
| `Ctrl+Enter` / `⌘+Enter` | New snippet, while typing or on the results screen |
| `Ctrl+Shift+L` / `⌘+Shift+L` | Change language |
| `Ctrl+K`, then `T` / `⌘+K`, then `T` | Change theme. Two steps, like VS Code's `Ctrl+K Ctrl+T`; the second is a plain `T` because browsers keep `Ctrl+T` for a new tab. Any other second key cancels without typing anything. |
| `Esc` | Closes the suggestion list or a picker; otherwise does nothing |
| `Enter`, `r`, `v`, `s` | On the results screen: next snippet, retry, review, share |
| `Ctrl+Backspace` | Deletes a word |

## Project layout

```
src/
  languages/
    index.ts            the LANGUAGES registry: every language in full, for tests, the server and the build
    catalog.ts          what the browser's first load knows (names, sections); loadLanguage() fetches the rest
    types.ts            Language, Snippet and HighlightRules types
    snippets.ts         parses snippets files, picks a random snippet
    javascript/
      meta.ts           id, name, section, extension, aliases (in the first load, through the catalog)
      index.ts          highlighting, auto-close and completion settings, and the snippets (its own file, loaded on demand)
      snippets.txt      the snippets: "=== name.js" header, then the code
    typescript/         the same for TypeScript (its service lives in lib/ts/)
    python/             the same for Python, plus completions.ts (built-in and stdlib vocabulary)
    rust/               the same for Rust, plus completions.ts (prelude and std vocabulary)
    go/                 the same for Go, plus completions.ts (built-ins and stdlib packages)
    php/                the same for PHP, plus completions.ts (built-in functions, classes, constants)
    yaml/               the same for YAML, plus completions.ts (keys of recognised file formats)
    dockerfile/         the same for Dockerfile, plus completions.ts (instruction flags)
    docker-compose/     a track on YAML: Compose files and the Compose Specification's keys
    postgresql/         the same for PostgreSQL, plus completions.ts (built-in functions and types)
    assembly/           the same for x86-64 Assembly, plus completions.ts (registers) and a test
                        that assembles and runs every snippet with NASM
    cobol/              the same for COBOL, plus completions.ts (intrinsic functions)
    brainfuck/          the same for Brainfuck, plus a test that runs every snippet
    lolcode/            the same for LOLCODE
    playwright/         a TypeScript track: snippets (its types are in lib/ts/stubs.ts)
    selenium/, pytest/  Python tracks: snippets plus a vocabulary pack each
  lib/engine.ts         pure typing engine (type, backspace, auto-indent, auto-close, →/End/↓)
  lib/suggest.ts        autocomplete: context (word or member), local candidates, fuzzy matching, ranking
  lib/service.ts        the interface a language's completion service implements
  lib/ts/               TypeScript service: completer (pure), worker, client, ES library types, stubs
  lib/pairs.ts          matches brackets and quotes per snippet, with VS Code's auto-close rules
  lib/stats.ts          WPM, accuracy and the results summary
  lib/typing.ts         the typing test as a pure reducer (engine, clock, suggestions, log); shared with the server
  lib/runcore.ts        the log format and replay, shared with the server
  lib/runlog.ts         run records: record a finished run (docs/leaderboard.md)
  lib/snippetfiles.ts   the snippet data files the server checks submitted runs against
  lib/submit.ts, lib/turnstile.ts  sending finished runs to the leaderboard
  lib/boards.ts         reading the leaderboards and sending reports
  lib/history.ts        local history in IndexedDB: every run's result, logs for each snippet's best 3 and the last 10; export, import, clear
  lib/board.ts          the personal board's numbers: per-snippet stats, summary, aid filter, dates
  lib/replay.ts         a run's replay timeline, with pauses cut out
  lib/settings.ts       every setting saved on the device, read and written through one registry (useSetting)
  lib/bests.ts          personal bests and your usual speed, read from run history
  lib/navigate.ts       the page's address and title for the view and language shown
  lib/keys.ts           the page's key handling, as a pure function
  lib/http.ts, lib/apiTypes.ts  typed calls to the API's routes
  lib/tokenize.ts       highlighter driven by a language's HighlightRules
  lib/storage.ts        localStorage wrapper for settings
  hooks/useTypingTest.ts  the typing reducer as a React hook, with the clock and suggestion requests
  hooks/useSubmission.ts  submits a signed-in player's runs and reports what happened
  hooks/usePageFocus.ts whether keys can reach the game (drives the focus overlay and pausing)
  hooks/useRunOutcome.ts  records each finished run and reads the best and usual speed it's measured against
  routes.ts             the app's views: address, nav button and component of each
  components/           LeaderboardView (/leaderboard), RunsView (My runs) and ReplayView, AboutDialog, AdSlot, CodeView, ConfigBar, LanguagePicker, Picker (shared by both pickers),
                        Results, Review, SpeedChart, SuggestBox, ThemePicker
  seo/                  site.ts: the site's address, every page's title, description and intro, the sitemap; policies.ts: the privacy and fair-play pages
  themes/               themes.css (every theme's colours), index.ts (the list), themes.test.ts (rules T1–T4)
  admin/                the admin page (/admin): report queue, player search, action log, Re-check
  App.tsx               layout, the views, the typing screen and its overlays
```

## Adding a language

1. Create `src/languages/<id>/snippets.txt` with snippets in the format below. Name each file with the language's extension.
2. Create `src/languages/<id>/meta.ts` with its `id`, `name`, `category`, `extension` and `aliases`, and `src/languages/<id>/index.ts`, using `javascript/` as a model: spread `meta`, then set `blurb` (one line on what its snippets cover, which becomes its page's description), `autoCloseSource` (where its auto-close pairs come from), `indentSize` (and `indentWithTabs` if the language's formatter uses tabs), `highlight` (keywords, comment and string syntax, and optionally a `keyPattern` for languages whose keys should be coloured, like YAML, `types` for built-in type names, `caseInsensitive` for languages like SQL, `identifier` for languages whose names contain other characters (COBOL's hyphens), and `capitalizedTypes: false` where capitals don't mean a type), plus `indentOffset` and `maxLineLength` for fixed-format languages, `autoClosingPairs` and `completion`. Copy `autoClosingPairs` from the language's VS Code `language-configuration.json` so auto-close matches the editor. **Don't copy JavaScript's `completion.service`, `serviceMode` or `triggerCharacters`**: those wire in TypeScript's service. A language without its own service sets `wordChar` and, if useful, vocabulary `packs` (see below).
3. Add its id to `ORDER` in `src/languages/catalog.ts`, the picker's order; `LANGUAGES` (`src/languages/index.ts`) is read from the folders in that order, and `catalog.test.ts` fails if a folder is missing from `ORDER`. Add a row for it to the style table in `docs/languages.md`. Its rules and snippets become their own file, fetched when someone plays it, so a new language doesn't add to the first load.

It then appears in the language picker, and `npm test` holds it to every language rule (R1–R9 in `CLAUDE.md`, defined in `src/test/conformance.ts` and run by `src/languages/conformance.*.test.ts`): identity, at least 4 snippets per length, formatting, highlighting, playthroughs with and without its service, and suggestions that save keystrokes. A language with a service also needs a stand-in for it in `TEST_COMPLETERS` (`src/test/harness.ts`).

### Suggestions for a language

A language can have a **completion service** (`completion.service`, see `src/lib/service.ts`) that understands the code, like TypeScript's in `src/lib/ts/`. Services run asynchronously, usually in a worker, and are asked for suggestions at the start of a word or after a trigger character (`completion.triggerCharacters`). The list is then filtered locally as you type, as VS Code does. Languages without a service get keywords and words already typed, plus optional vocabulary packs: `completion.packs`, with `wordChar` for what makes a word and `memberTriggers` (e.g. `["."]` or `["::", "->"]`) for what opens member lists. A pack without `detect` is always on (built-ins); one with `detect` switches on when the snippet matches it, usually an import. Each pack has `globals`, and `members` keyed by receiver, with `"*"` for receivers whose type is unknown. The test language in `src/lib/suggest.test.ts` shows the shape. JavaScript and TypeScript don't use packs, because the service covers them.

`npm test` reports how many keystrokes suggestions save for each language, and fails if typing any snippet literally lets a commit character insert a wrong word.

## Adding a theme

1. Add its colours to `src/design/primitives.css` as primitives of its own family (for a theme borrowed from an editor, taken from the theme's own source files, each with its source key), then add a block to `src/themes/themes.css`: `[data-syntype-theme="<id>"] { … }`, setting every role the others set (`--background`, `--primary`, `--destructive`, the code colours, charts and so on) to those primitives, plus `--code-glow` and `color-scheme`. Name the source files in a comment above the block.
2. List it in `THEMES` in `src/themes/index.ts` with a name and a section.
3. Run `npm test`: `src/themes/themes.test.ts` checks the rules in CLAUDE.md (every role set, only its own palette, readable contrast).

## Adding snippets

A snippet can use names from code around it that isn't shown, such as `items`, `todos` or `user`. The suggestion service treats them as unknown, as a real editor would with that code missing. One case needs care: an undeclared name that fuzzy-matches something else can be swapped by a commit character. In `server.js`, an undeclared `db` made `db.` commit the `debugger` keyword, exactly as VS Code would. `npm test` types every snippet literally with suggestions on and fails if that happens. If it does, declare or import the name in the snippet, as `server.js` now imports `db`.

Append a block to the language's `snippets.txt`:

```
=== myThing.js
const myThing = () => 42;
```

Use printable ASCII, 2-space indentation, lines of 88 characters or fewer, and no trailing spaces (rule R4; the tests check this). Each language needs at least 4 short, medium and long snippets and at least 2 extended ones (R2). Length is picked from the character count: under 120 is short, up to 300 is medium, up to 800 is long, longer is extended.

## TypeScript dependency note

The project builds with TypeScript 7, the native Go compiler, which has no JavaScript API that runs in a browser. The in-browser language service is TypeScript **6.0.3**, the last JavaScript-based release, installed under the alias `ts-lang`. It ships as a separate worker file of about 1 MB gzipped, shared by JavaScript and TypeScript, and loaded on the player's first key or tap with autocomplete on (basic suggestions until it's ready, about a second), so visitors who never type don't download it. Its browser globals, React and Express types are small stubs (`src/lib/ts/stubs.ts`) rather than the full DOM, `@types/react` and `@types/express` declarations.
