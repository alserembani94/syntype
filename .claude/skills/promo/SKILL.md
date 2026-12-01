---
name: promo
description: Makes promo images and draft posts for a Syntype release, from the repo's promo template and the changelog. Use when Atif says yes to "promo for this?" after a release, or asks for a promo image, launch post or social post.
---

# Make a promo

Turn a release into images and posts Atif can share: choose with Atif, preview, then deliver. The images come from the repo's template (`npm run promo`, in `scripts/promo/`), drawn with the app's real theme roles and code fonts, so they look like the game.

**Size:** small (process 1): a one-line plan, then wait for the go.

**When not:** the site's link preview image (`node scripts/og-image.mjs`, part of `add-language`); screenshots for a review (`npm run check:visual`).

## 1. Read the release

Read the entry for this release in `docs/changelog.md`, and the ones before it if the promo covers several. The promo says what that entry says, in fewer words; it never promises what the changelog doesn't.

Then check each claim you'll use against the code on `main`, as `release` step 1 does for the entry: a feature works as described, and an example of language behaviour (a key that auto-closes, a suggestion, an indent) holds for that language's settings. The code scene must show it really happening. A claim that isn't true is left out of the promo and reported to Atif, so the changelog can be corrected too.

## 2. Choose, with Atif

Read `scripts/promo/README.md` for the exact flags and sizes. The template takes:

- **Theme:** a theme id from `THEMES` (`src/themes/index.ts`), such as `dark`, `light`, `one-dark-pro`, `phosphor`. Default: Syntype Dark; a theme release shows the new theme.
- **Headline:** one short line, the release's news (`Now in COBOL`).
- **Sub-line:** one line of detail (`Fixed-format, 72 columns, typed for real`).
- **Code scene:** a language and one of its snippets, by name (`python`, `debounce.py`), shown mid-run. Pick a snippet that shows the news: a new language's own snippet, a feature's screen.

Offer two or three options for each choice in one numbered message, with your recommendation, and ask Atif to pick. A question card only for the final pick, at most 4 options.

## 3. Preview

Render the chosen options in both sizes (square and 16:9) with `npm run promo`, look at each image yourself (cut-off text, a scene that doesn't read at phone size, colours wrong for the theme), fix what you see, then show Atif the images. Ask for changes; repeat until Atif approves.

## 4. Draft the posts

Draft from the changelog entry, one per place Atif names (X, LinkedIn, Reddit, a dev forum), each in that place's length and tone: the news first, what a player can do with it, the link `https://syntype.vercel.my` (or the language's page, `/<id>`). Plain words, no hype, nothing the changelog doesn't say.

## 5. Deliver

Send the final images and a text file of the posts with SendUserFile, so Atif has them on any device. Without SendUserFile, give their full file paths, or publish a private artifact holding the images and posts. Images not chosen stay out of the delivery.

## Report to Atif

The choices made (theme, headline, sub-line, scene), the files delivered and their sizes, the posts quoted in full, any changelog claim that didn't hold, and anything the template couldn't do that a later promo would want (for `scripts/promo/`'s backlog).
