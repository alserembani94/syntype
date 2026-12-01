/**
 * The brand page, /brand: Syntype's logo, colours, type, Syncat, voice and
 * downloads, written by scripts/build-pages.mjs as a plain page like the
 * policy pages. The rules behind it are in docs/brand.md; keep the two
 * saying the same. The downloads in public/brand/ are made by
 * `npm run brand:assets` (scripts/brand-assets.ts).
 */
import { SITE_URL } from './site'

export const brandPage = {
  path: '/brand',
  file: 'brand.html',
  url: `${SITE_URL}/brand`,
  title: 'Brand guide | Syntype',
  description: 'Syntype’s logo, colours, type, voice and Syncat the cat, with the rules for using them and the files to download.',
  heading: 'Brand guide',
  intro: 'How Syntype looks and sounds: the logo and how to use it, the colours and type behind it, how we write, and the files to download.',
  label: 'Brand',
}

/**
 * The brand's own colours: Syntype Dark's, which the mark wears outside the site. `primitive` names the
 * source in src/design/primitives.css, `role` the theme role that draws its swatch (in Syntype Dark).
 */
export const BRAND_COLOURS = [
  { name: 'Syntype orange', hex: '#f2a04b', primitive: '--syntype-amber-350', role: 'primary', use: 'The cat-shaped key, the wordmark’s “type”, highlights.' },
  { name: 'Ink', hex: '#1a1e28', primitive: '--syntype-slate-850', role: 'card', use: 'The prompt on the key, and cards in Syntype Dark.' },
  { name: 'Night', hex: '#12151c', primitive: '--syntype-slate-900', role: 'background', use: 'Backgrounds behind the mark: the home screen icon, promo images.' },
] as const

export const BRAND_FONTS = [
  { name: 'Bricolage Grotesque', role: 'display', use: 'The wordmark and headings. Bold, with tight tracking.', sample: 'Typing speed, measured in code' },
  { name: 'IBM Plex Sans', role: 'sans', use: 'Everything you read: labels, paragraphs, buttons.', sample: 'Pick a language, then type the snippet as fast as you can.' },
  { name: 'JetBrains Mono', role: 'mono', use: 'Code, keys and numbers. Players can choose another code font in Settings.', sample: 'const wpm = chars / 5 / minutes;' },
] as const

/** Syncat's poses for the showcase: frames from src/components/cat/sprite.ts; `heart` adds the heart it sends when petted. */
export const SYNCAT_POSES = [
  { frame: 'sit', label: 'Keeping you company' },
  { frame: 'sleep', label: 'Napping while you type' },
  { frame: 'walk1', label: 'Out for a stroll' },
  { frame: 'wait', label: 'Happy, after a pet', heart: true },
] as const

export const VOICE = [
  { rule: 'Players’ words, not the code’s.', yes: 'Your best run on this snippet.', no: 'Personal best record persisted to IndexedDB.' },
  { rule: 'Short and plain.', yes: 'Pick a language and start typing.', no: 'Select your preferred programming language to initiate a typing session.' },
  { rule: 'Say what happens, then why.', yes: 'This run wasn’t saved: your browser’s storage is full.', no: 'Error: QuotaExceededError.' },
  { rule: 'Warm, never cute at the player’s expense.', yes: 'Nice run. Syncat noticed.', no: 'Too slow! Try harder lol.' },
]

export const DOWNLOADS = [
  { file: '/brand/syntype-mark.svg', label: 'Mark, SVG', note: 'The flat mark, for any size.' },
  { file: '/brand/syntype-mark.png', label: 'Mark, PNG', note: '512 × 512, transparent.' },
  { file: '/brand/syntype-logo.svg', label: 'Detailed logo, SVG', note: 'From 96 px up.' },
  { file: '/brand/syntype-logo.png', label: 'Detailed logo, PNG', note: '1024 × 1024, transparent.' },
  { file: '/brand/syncat.png', label: 'Syncat, PNG', note: '1080 × 1080, on Night, with a heart.' },
]

/** Themes the logo section shows the mark in, to show it takes each theme's colours. */
export const THEME_SHOWCASE = ['light', 'dark', 'one-dark-pro', 'phosphor'] as const
