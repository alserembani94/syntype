# Languages: how each one's snippets are written

The style each language's snippets follow: the version, the formatting and what they cover. Keep new snippets (and any snippets players submit later) to it, so a language reads as one codebase. The rules every language must meet (R1–R9) and the steps for adding one are in CLAUDE.md, Language rules; this is the part those rules leave to judgement.

Every snippet is real, idiomatic code of the kind people write, declares the names it uses where it can (so suggestions have something to work with), and is printable ASCII within the language's line length (88 columns unless noted).

## At a glance

| Language | Section | Version and style | Indent | Covers |
| --- | --- | --- | --- | --- |
| JavaScript | Web | Modern ES modules, semicolons, double quotes in imports | 2 | debounce, reducers, fetch helpers, React hooks, an Express server |
| TypeScript | Web | As JavaScript, with types declared | 2 | interfaces, generics, an LRU cache |
| PHP | Web | PHP 8 with types, PSR-12 (braces of functions and classes on their own line) | 4 | classes, enums, JSON responses, a repository class |
| C | Systems | C11/C17: `//` comments, `stdbool.h`, `stdint.h`, declarations in `for`, designated initialisers; K&R braces | 4 | pointers, structs, `malloc`/`realloc`, file I/O, `qsort`, a hash table |
| C++ | Systems | C++20: `auto`, lambdas, smart pointers, structured bindings, `std::format`, ranges and concepts where natural; `std::` everywhere, never `using namespace std` | 4 | classes and RAII, templates, smart pointers, ranges, an LRU cache |
| Rust | Systems | Stable Rust, rustfmt | 4 | structs, impl blocks, `Result`, iterators |
| Go | Systems | gofmt: tabs (shown 4 wide) | tab | structs, slices, interfaces, error handling |
| x86-64 Assembly | Systems | NASM syntax, Linux syscalls; labels at column 0, instructions one level in | 4 | syscalls, loops, string functions, a bubble sort |
| C# | Applications | C# 12 on .NET 8: records, pattern matching, file-scoped namespaces, primary constructors, collection expressions; Allman braces. .NET 8's implicit usings are assumed; snippets write only the others (`using System.Text;`) | 4 | records, LINQ, async/await, pattern matching, generic repositories |
| Java | Applications | Java 21 LTS: records, sealed interfaces, pattern matching in `switch` and `instanceof` (record patterns), `var`, text blocks, streams, `Optional`; Oracle's conventions, braces on the same line; standard library only. A file's snippet name is its public class (`OrderService.java`) | 4 | records, sealed types and pattern matching, streams and collectors, an LRU cache, file I/O, `CompletableFuture` |
| Kotlin | Applications | Kotlin 2.x and its standard library, following Kotlin's coding conventions: braces on the same line, `val` over `var`, expression bodies, trailing commas where wrapped; data and sealed classes, null safety, extension and scope functions, `when`. kotlinx.coroutines (suspend, `async`, `Flow`) in three snippets | 4 | data and sealed classes, extension functions, collections, scope functions, coroutines and Flow |
| Objective-C | Applications | Modern: ARC, `@property`, blocks and GCD, literals (`@[]`, `@{}`, `@42`), nullability, lightweight generics; Foundation and UIKit; Xcode's style, braces on the same line. A class's `@interface` and `@implementation` share one `.m` file. Long message sends wrap with one extra indent level, not Xcode's colon alignment (R4) | 4 | classes, categories, delegates, singletons, table views, `NSURLSession`, `NSSecureCoding`, Auto Layout, a concurrent cache |
| Swift | Applications | Swift 6 with Foundation, following Swift's API Design Guidelines: braces on the same line, `let` over `var`, structs and enums first, `guard` for early exits, trailing closures, `switch` cases aligned with `switch` (Xcode's style). async/await, an actor and a task group in three snippets; SwiftUI (`@State`, `@Observable`, `NavigationStack`) in two | 4 | structs, enums, protocols and extensions, optionals, Codable, errors, async/await and actors, SwiftUI views |
| Python | Scripting | Python 3, PEP 8, type hints where natural | 4 | comprehensions, dataclasses, async functions |
| YAML | Data & config | Real configuration files | 2 | GitHub Actions, Docker Compose, Kubernetes, OpenAPI, tool configs |
| PostgreSQL | Data & config | Upper-case keywords, one clause per line | 2 | joins, window functions, upserts, recursive queries, triggers |
| COBOL | Mainframe | Fixed format: code from column 8 (Area A), statements from column 12 (Area B), 4 columns per level, nothing past column 72 | 4 after 7 | divisions, `PERFORM` loops, `EVALUATE`, reports |
| Brainfuck | Esoteric | The eight commands; everything else is a comment | 2 | Hello World to upper-case conversion |
| LOLCODE | Esoteric | LOLCODE 1.2, `HAI 1.2` … `KTHXBYE` | 2 | variables, loops, `O RLY?`, FizzBuzz |
| Playwright | Testing & QA | Built on TypeScript: `@playwright/test` | 2 | locators, web-first assertions, fixtures, page objects |
| Selenium | Testing & QA | Built on Python: Selenium 4 WebDriver | 4 | waits, dropdowns, headless runs, page objects |
| pytest | Testing & QA | Built on Python | 4 | fixtures, `parametrize`, `pytest.raises`, `monkeypatch`, `tmp_path` |
| LangChain | AI & LLM | Built on Python: LangChain 1.x (`langchain`, `langchain_core`, `langchain_text_splitters`), Python 3.11+, type hints and Pydantic models. No model names in snippets: models come from configuration (`init_chat_model(os.environ["CHAT_MODEL"])`). No legacy `LLMChain` or `initialize_agent` | 4 | chat models, prompts, LCEL chains, structured output, tools, `create_agent`, retrieval over a vector store, batching with fallbacks |
| LangGraph | AI & LLM | Built on Python: LangGraph 1.x graph API (`StateGraph`, `TypedDict` or `MessagesState` state, reducers, conditional edges, `InMemorySaver`, `interrupt` and `Command`), Python 3.11+. Model calls take the model from configuration, as LangChain's; about half the graphs are plain Python. No prebuilt `ToolNode`, Functional API or `Send` | 4 | state graphs, reducers, routing, review loops, checkpoints and threads, pausing for approval |

The "Covers" column follows each language's line in `BLURBS` (`src/seo/site.ts`), which becomes its page's description; keep both in step with the snippets.

## Where the behaviour comes from

Auto-close pairs come from the language's VS Code `language-configuration.json`, or, where VS Code has no built-in support, from the most used extension. The languages page reads this table.

| Language | Auto-close pairs from |
| --- | --- |
| JavaScript | VS Code, `extensions/javascript/javascript-language-configuration.json` |
| TypeScript | VS Code, `extensions/typescript-basics/language-configuration.json` (as JavaScript's) |
| PHP | VS Code, `extensions/php/language-configuration.json` |
| C | VS Code, `extensions/cpp/language-configuration.json` |
| C++ | VS Code, `extensions/cpp/language-configuration.json` |
| Rust | VS Code, `extensions/rust/language-configuration.json` |
| Go | VS Code, `extensions/go/language-configuration.json` |
| x86-64 Assembly | Extension 13xforever.language-x86-64-assembly |
| C# | VS Code, `extensions/csharp/language-configuration.json` |
| Java | VS Code, `extensions/java/language-configuration.json` |
| Kotlin | Extensions mathiasfrohlich.Kotlin and fwcd.kotlin (identical pairs; VS Code has no built-in Kotlin support) |
| Objective-C | VS Code, `extensions/objective-c/language-configuration.json` |
| Swift | VS Code, `extensions/swift/language-configuration.json` |
| Python | VS Code, `extensions/python/language-configuration.json` |
| YAML | VS Code, `extensions/yaml/language-configuration.json` |
| PostgreSQL | VS Code, `extensions/sql/language-configuration.json` |
| COBOL | Extension bitlang.cobol (`cobol.configuration.json` in spgennard/vscode_cobol) |
| Brainfuck | Extension attilabuti.brainfuck-syntax |
| LOLCODE | Extension arwinneil.lolcode |
| Playwright | As TypeScript |
| Selenium | As Python |
| pytest | As Python |
| LangChain | As Python |
| LangGraph | As Python |

Suggestions: JavaScript, TypeScript and Playwright run TypeScript's own language service in a worker. Every other language has no service that can run in a browser, so it offers keywords, words already typed, and vocabulary packs (`completions.ts`) switched on by what the snippet imports: C and C++ headers, Go packages, Python and Rust modules, C# namespaces beyond the implicit ones, Objective-C's Foundation and UIKit.

## Notes per language

- **C, C++, Objective-C:** VS Code's comment pairs (`/*` → `*/`) are left out, as for PHP: Syntype's openers are brackets and quotes, and a comment closer isn't in the snippet's text to type over. C++ doesn't auto-close `<`, as VS Code can't tell `vector<int>` from `a < b`.
- **Kotlin:** VS Code has no built-in support; the pairs come from the two widely used Kotlin extensions, which agree. `{` auto-closes inside strings too, so `"${name}"` types as written.
- **C#:** as in VS Code, `{` auto-closes inside `$"…"` strings too.
- **Objective-C:** `@` is part of a word for suggestions, so `@end` offers `@end` itself, and quotes auto-close inside comments (only strings are excluded, as in VS Code's configuration).
- **Go:** indented with tabs, as gofmt does; auto-indent skips them and Tab types one.
- **Rust:** no `'` pair, because of lifetimes.
- **PHP:** brackets don't auto-close inside strings, so `"{$name}"` types as written; `$` is part of a word.
- **Framework tracks** (Playwright, Selenium, pytest, LangChain, LangGraph) spread their base language and add only snippets and vocabulary; their snippets must be self-contained (CLAUDE.md, Framework tracks).
