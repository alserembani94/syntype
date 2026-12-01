# Brand

What Syntype looks like outside the editor: the logo, its colours and where each version goes. The theme colours and components are in `docs/design-system.md`.

## The logo (1 December 2026)

A keycap shaped like a cat's head, with a terminal prompt `>_` on it: typing (the key), code (the prompt) and Syncat, the status-bar cat (the ears). It replaced the `{;}` text mark, which looked like any code tool's.

Two versions, drawn from the same outline:

| Version | Where | File |
| --- | --- | --- |
| **Flat mark**: one orange shape, the prompt cut in dark | The header, admin and gallery (`BrandMark`, in the theme's `primary` and `primary-foreground`), the static pages' header (language, privacy, fair-play and brand pages), the favicon, the home screen icon, promo images | `src/components/composites/brand-mark.tsx`, `scripts/build-pages.mjs` (reads its paths), `public/favicon.svg`, `scripts/promo/promo.html` |
| **Detailed logo**: the same key with depth, light and a soft glow | Large uses only, 96 px and up: the link preview (`public/og.png`), launch images | `public/brand/syntype-logo.svg` |

The flat mark's paths live in `brand-mark.tsx`; the favicon and the promo template copy them, and `brand-mark.test.ts` fails if they drift. Change the paths there first.

## The brand page (1 December 2026)

`/brand` shows all of this to people outside the project: the logo and its rules, the colours, type, Syncat (a showcase, not part of the logo), how we write, and the files to download. It's a plain page like the policy pages: its text is in `src/seo/brand.ts`, `scripts/build-pages.mjs` writes it, and the static pages' nav and the About section link to it. Its drawings come from the sources (the mark's paths, the cat's sprite, the theme roles), and `site.test.ts` checks that its colours match `primitives.css` and its downloads exist.

The downloads in `public/brand/` are made by `npm run brand:assets` (`scripts/brand-assets.ts`): the mark's SVG copies the favicon, the PNGs are rendered from the SVGs, and Syncat's image is drawn from the sprite in Syntype Dark. Run it again after changing the mark, the detailed logo or the sprite.

## Rules

- **Always beside the name** "Syntype" on the site, where the mark is decorative (`aria-hidden`); the name says what it is. Alone only as an icon (favicon, home screen).
- **Colours.** On the site the mark follows the theme: `primary` for the cat, `primary-foreground` for the prompt, like the wordmark's "type". Outside the site (favicon, home screen icon, link preview) it uses Syntype Dark's: orange `#f2a04b` (`--syntype-amber-350`), prompt `#1a1e28` (`--syntype-slate-850`), and on a background, `#12151c` (`--syntype-slate-900`). The favicon has no background, on purpose: the mark fills the tab icon's whole square, and its cat shape reads on a light tab strip even where the orange is low-contrast (about 2:1); the home screen icon needs one, since iOS fills transparent corners with black.
- **Wordmark.** "Syn" in the foreground colour and "type" in `primary`, Bricolage Grotesque Bold, tight tracking. Gap between mark and name: about a third of the mark's width.
- **Clear space.** Keep a quarter of the mark's width free on every side, apart from the name beside it.
- **Sizes.** The flat mark reads down to 16 px; the detailed logo only from 96 px.
- **Don't** redraw, recolour outside these, stretch, outline, rotate, or put the detailed logo at small sizes.

## How it was made

The prompt is JetBrains Mono ExtraBold's `>` outline; the cat keycap is drawn by hand. Drafts and the alternatives considered (a semicolon key, a prompt key, a winking cat) were reviewed with Atif on 1 December 2026.
