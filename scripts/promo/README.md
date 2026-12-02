# Promo images

`npm run promo` renders two PNGs for a post or a release note into `.visual/promo/`:

- `<name>-square.png`, 1080 × 1080 (feeds, up to 8 lines of code)
- `<name>-wide.png`, 1600 × 900 (16:9: link cards, slides, up to 12 lines)

They're drawn from `promo.html` with the app's real theme roles (`src/design/primitives.css`, `src/themes/themes.css`), its code fonts (`src/lib/fonts.ts`) and a real snippet, coloured by the app's own tokenizer (`src/lib/tokenize.ts`). So an image always matches what players see.

## Inputs

A JSON file (`sample.json` by default, `--config <file>` for another), and flags that override any field:

| Field / flag | What | Example |
| --- | --- | --- |
| `theme` | A theme id from `src/themes/index.ts` (not `system`) | `dark`, `github-light`, `phosphor` |
| `headline` | The big line; `*stars*` colour words in the theme's primary | `Type *real code*` |
| `sub` | The line under it | `A typing test with VS Code-style autocomplete.` |
| `language` | A language id | `python` |
| `snippet` | One of its snippet names (an unknown name lists them) | `retry.py` |
| `lines` | Lines to show, 1-based and inclusive; default from the top | `4-11` |
| `ghost` | The ghost's pin on one letter, `<line>:<column>` (1-based), drawn as the editor draws it | `5:9` |
| `font` | A code font id; default `jetbrains-mono` | `monocraft` |
| `footnote` | Bottom right; default the language count | `New: Zig` |
| `name` | The files' name; default `<theme>-<language>` | `release-zig` |

```
npm run promo
npm run promo -- --theme phosphor --language go --snippet stack.go --lines 1-8 --name go-phosphor
```

It warns when the code doesn't fit (show fewer lines, or shorter words) and when a font didn't load (Google Fonts needs the network; the self-hosted fonts are inlined).

## Changing the template

`promo.html` is one page; `render.ts` fills its `{{…}}` slots and screenshots it at each size (its class is `square` or `wide`). Use theme roles only (`var(--primary)`, never a colour), so every theme draws it. Check both sizes by eye after a change.
