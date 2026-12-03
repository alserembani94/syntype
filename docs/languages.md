# Languages: how each one's snippets are written

The style each language's snippets follow: the version, the formatting and what they cover. Keep new snippets (and any snippets players submit later) to it, so a language reads as one codebase. The rules every language must meet (R1–R9) and the steps for adding one are in CLAUDE.md, Language rules; this is the part those rules leave to judgement.

Every snippet is real, idiomatic code of the kind people write, declares the names it uses where it can (so suggestions have something to work with), and is printable ASCII within the language's line length (88 columns unless noted).

## At a glance

Each language's version and style. Its section, indent, line length, what its snippets cover (its `blurb`), where its auto-close pairs come from (`autoCloseSource`) and its suggestion settings live in the language's own code (`src/languages/<id>/`), and the languages page (`npm run build:languages`) shows them all together with this table; `src/languages/spec.test.ts` fails if a language has no row here.

| Language | Version and style |
| --- | --- |
| JavaScript | Modern ES modules, semicolons, double quotes in imports |
| TypeScript | As JavaScript, with types declared |
| PHP | PHP 8 with types, PSR-12 (braces of functions and classes on their own line) |
| C | C11/C17: `//` comments, `stdbool.h`, `stdint.h`, declarations in `for`, designated initialisers; K&R braces |
| C++ | C++20: `auto`, lambdas, smart pointers, structured bindings, `std::format`, ranges and concepts where natural; `std::` everywhere, never `using namespace std` |
| Rust | Stable Rust, rustfmt |
| Go | gofmt: tabs (shown 4 wide) |
| x86-64 Assembly | NASM syntax, Linux syscalls; labels at column 0, instructions one level in |
| C# | C# 12 on .NET 8: records, pattern matching, file-scoped namespaces, primary constructors, collection expressions; Allman braces. .NET 8's implicit usings are assumed; snippets write only the others (`using System.Text;`) |
| Java | Java 21 LTS: records, sealed interfaces, pattern matching in `switch` and `instanceof` (record patterns), `var`, text blocks, streams, `Optional`; Oracle's conventions, braces on the same line; standard library only. A file's snippet name is its public class (`OrderService.java`) |
| Kotlin | Kotlin 2.x and its standard library, following Kotlin's coding conventions: braces on the same line, `val` over `var`, expression bodies, trailing commas where wrapped; data and sealed classes, null safety, extension and scope functions, `when`. kotlinx.coroutines (suspend, `async`, `Flow`) in three snippets |
| Objective-C | Modern: ARC, `@property`, blocks and GCD, literals (`@[]`, `@{}`, `@42`), nullability, lightweight generics; Foundation and UIKit; Xcode's style, braces on the same line. A class's `@interface` and `@implementation` share one `.m` file. Long message sends wrap with one extra indent level, not Xcode's colon alignment (R4) |
| Swift | Swift 6 with Foundation, following Swift's API Design Guidelines: braces on the same line, `let` over `var`, structs and enums first, `guard` for early exits, trailing closures, `switch` cases aligned with `switch` (Xcode's style). async/await, an actor and a task group in three snippets; SwiftUI (`@State`, `@Observable`, `NavigationStack`) in two |
| Python | Python 3, PEP 8, type hints where natural |
| YAML | Real configuration files |
| Dockerfile | Current Dockerfile syntax (BuildKit), following hadolint's rules except pinning apt and apk package versions (DL3008, DL3018): multi-stage builds, base images pinned to the current release's tag (checked on Docker Hub when written), exec-form `CMD` and `ENTRYPOINT`, a non-root `USER` for images that run a service, `RUN` chains continued with `\` and indented 4 spaces, cache mounts (`RUN --mount=type=cache`), `HEALTHCHECK`, `ARG` and `ENV`. Node, Python, Go, Java, Rust, nginx and small utility images. A file's snippet name ends in `.dockerfile`, as VS Code recognises |
| Docker Compose | Built on YAML: the current Compose Specification, with no `version:` key; `healthcheck` with `depends_on` and `condition: service_healthy`, named volumes and networks, `secrets`, `profiles`, `develop.watch`, `deploy.resources`. Images pinned to the current release's tag (checked on Docker Hub when written); Postgres volumes mount `/var/lib/postgresql`, as its images from 18 expect. A file's snippet name ends in `.compose.yaml` |
| PostgreSQL | Upper-case keywords, one clause per line |
| COBOL | Fixed format: code from column 8 (Area A), statements from column 12 (Area B), 4 columns per level, nothing past column 72 |
| Brainfuck | The eight commands; everything else is a comment |
| LOLCODE | LOLCODE 1.2, `HAI 1.2` … `KTHXBYE` |
| Playwright | Built on TypeScript: `@playwright/test` |
| Selenium | Built on Python: Selenium 4 WebDriver |
| pytest | Built on Python |
| LangChain | Built on Python: LangChain 1.x (`langchain`, `langchain_core`, `langchain_text_splitters`), Python 3.11+, type hints and Pydantic models. No model names in snippets: models come from configuration (`init_chat_model(os.environ["CHAT_MODEL"])`). No legacy `LLMChain` or `initialize_agent` |
| LangGraph | Built on Python: LangGraph 1.x graph API (`StateGraph`, `TypedDict` or `MessagesState` state, reducers, conditional edges, `InMemorySaver`, `interrupt` and `Command`), Python 3.11+. Model calls take the model from configuration, as LangChain's; about half the graphs are plain Python. No prebuilt `ToolNode`, Functional API or `Send` |

## Where the behaviour comes from

Auto-close pairs come from the language's VS Code `language-configuration.json`, or, where VS Code has no built-in support, from the most used extension; each language names its source in `autoCloseSource`, and a framework track inherits its base language's.

Suggestions: JavaScript, TypeScript and Playwright run TypeScript's own language service in a worker. Every other language has no service that can run in a browser, so it offers keywords, words already typed, and vocabulary packs (`completions.ts`) switched on by what the snippet imports: C and C++ headers, Go packages, Python and Rust modules, C# namespaces beyond the implicit ones, Objective-C's Foundation and UIKit.

Enter with the suggestion list open follows VS Code's `acceptSuggestionOnEnter: "smart"`, not its default `"on"`: it accepts only when that changes the text (`enterAccepts`, `src/lib/typing.ts`), and the test player presses Enter the same way. The engine differs from VS Code on purpose in two places, because they're what a player expects:

- The exact typed word, same case, always ranks first in the list (`fuzzyMatch`, `src/lib/suggest.ts`). VS Code can tie it with a longer word (`@main` with `@MainActor`); ranking it first lets smart Enter make the new line after it.
- Enter at a line break that auto-close already inserted (the closer moved down by an earlier Enter) steps over it rather than adding a blank line, because that's the key players press (`src/lib/engine.ts`).

## Notes per language

- **C, C++, Objective-C:** VS Code's comment pairs (`/*` → `*/`) are left out, as for PHP: Syntype's openers are brackets and quotes, and a comment closer isn't in the snippet's text to type over. C++ doesn't auto-close `<`, as VS Code can't tell `vector<int>` from `a < b`.
- **Kotlin:** VS Code has no built-in support; the pairs come from the two widely used Kotlin extensions, which agree. `{` auto-closes inside strings too, so `"${name}"` types as written.
- **C#:** as in VS Code, `{` auto-closes inside `$"…"` strings too.
- **Objective-C:** `@` is part of a word for suggestions, so `@end` offers `@end` itself, and quotes auto-close inside comments (only strings are excluded, as in VS Code's configuration).
- **Go:** indented with tabs, as gofmt does; auto-indent skips them and Tab types one.
- **Rust:** no `'` pair, because of lifetimes.
- **PHP:** brackets don't auto-close inside strings, so `"{$name}"` types as written; `$` is part of a word.
- **Dockerfile:** instructions are keywords; a variable's name in `$NAME` and `${NAME}` is coloured as a key outside strings (inside a string it stays a string). As in every language, auto-indent skips a line's indentation; VS Code's `indentationRules` for Dockerfiles (copied from YAML's) aren't used. Continuation lines are 4 spaces (`indentSize: 4`). The style's hadolint rules include a `WORKDIR` before any relative `COPY` (DL3045); images built on an official server image whose entrypoint drops privileges (postgres, redis, nginx) keep its user.
- **Framework tracks** (Playwright, Selenium, pytest, LangChain, LangGraph, Docker Compose) spread their base language and add only snippets and vocabulary; their snippets must be self-contained (CLAUDE.md, Framework tracks).
