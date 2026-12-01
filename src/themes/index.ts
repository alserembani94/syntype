/**
 * The colour themes offered in the theme picker. Their colours are in
 * themes.css, one block per id; "system" has none of its own and follows the
 * computer's light or dark setting.
 */
import { load, save } from '../lib/storage'

/** Picker sections, in the order they're shown. */
export const THEME_SECTIONS = ['Syntype', 'High contrast', 'Dark', 'Light', 'Colour vision', 'Retro'] as const
type ThemeSection = (typeof THEME_SECTIONS)[number]

/** Light or dark: the theme's color-scheme, and what Tailwind's dark: variant follows (data-scheme). */
type Scheme = 'light' | 'dark'

/** The palettes in src/design/primitives.css (--<family>-…); a theme's colours are all from its own (rule T5). */
export const FAMILIES = ['syntype', 'onedark', 'primer-light', 'primer-dark', 'vscode'] as const
export type Family = (typeof FAMILIES)[number]

export interface Theme {
  /** Stable id: the data-syntype-theme value and the saved setting. */
  id: string
  name: string
  section: ThemeSection
  /** The palette its colours come from: every value in its block is a --<family>-… primitive (T5). */
  family: Family
  /** Light or dark, as its block's color-scheme says (themes.test.ts checks). System has none: it follows the computer. */
  scheme?: Scheme
  /** Where the colours come from, shown in the picker. */
  credit?: string
  /** For the picker's swatches: the theme ids to show (System shows both of its own). */
  swatches?: string[]
  /** Made for this colour vision deficiency; rule T4 checks its colours stay apart for it. */
  vision?: Deficiency
  /** Meets WCAG 2.2 AA in every colour pair it draws; rule T6 checks it (src/themes/pairs.ts). */
  wcag?: 'AA'
}

export type Deficiency = 'protanopia' | 'deuteranopia' | 'tritanopia'

export const SYSTEM_THEME = 'system'

export const THEMES: Theme[] = [
  { id: SYSTEM_THEME, name: 'System', section: 'Syntype', family: 'syntype', credit: 'light or dark, as your computer is', swatches: ['light', 'dark'], wcag: 'AA' },
  { id: 'light', name: 'Syntype Light', section: 'Syntype', family: 'syntype', scheme: 'light', wcag: 'AA' },
  { id: 'dark', name: 'Syntype Dark', section: 'Syntype', family: 'syntype', scheme: 'dark', wcag: 'AA' },
  { id: 'hc-black', name: 'Dark High Contrast', section: 'High contrast', family: 'vscode', scheme: 'dark', credit: 'VS Code', wcag: 'AA' },
  { id: 'hc-light', name: 'Light High Contrast', section: 'High contrast', family: 'vscode', scheme: 'light', credit: 'VS Code', wcag: 'AA' },
  { id: 'one-dark-pro', name: 'One Dark Pro', section: 'Dark', family: 'onedark', scheme: 'dark', credit: 'Binaryify' },
  { id: 'github-light', name: 'GitHub Light', section: 'Light', family: 'primer-light', scheme: 'light', credit: 'GitHub', wcag: 'AA' },
  { id: 'protanopia', name: 'Protanopia', section: 'Colour vision', family: 'primer-dark', scheme: 'dark', credit: 'red-blind · on GitHub Dark', vision: 'protanopia', wcag: 'AA' },
  {
    id: 'deuteranopia',
    name: 'Deuteranopia',
    section: 'Colour vision',
    family: 'primer-dark',
    scheme: 'dark',
    credit: 'green-blind · on GitHub Dark',
    vision: 'deuteranopia',
    wcag: 'AA',
  },
  {
    id: 'tritanopia',
    name: 'Tritanopia',
    section: 'Colour vision',
    family: 'primer-dark',
    scheme: 'dark',
    credit: 'blue-blind · on GitHub Dark',
    vision: 'tritanopia',
    wcag: 'AA',
  },
  { id: 'phosphor', name: 'Green Phosphor', section: 'Retro', family: 'syntype', scheme: 'dark', credit: 'terminal', wcag: 'AA' },
]

export const getTheme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0]

/** A theme's light or dark scheme; none for System (or an unknown id), which follows the computer. */
export const schemeOf = (id: string): Scheme | undefined => THEMES.find((t) => t.id === id)?.scheme

/**
 * The attributes that put a theme on an element: data-syntype-theme picks its
 * colours (themes.css) and data-scheme its light or dark (Tailwind's dark:
 * variant, tailwind-theme.css). System sets neither and follows the computer.
 * For a swatch or a themed panel: spread onto the element.
 */
export const themeAttrs = (id: string) => (id === SYSTEM_THEME ? {} : { 'data-syntype-theme': id, 'data-scheme': schemeOf(id) })

/**
 * Where the saved theme's scheme is kept (as `syntype:themeScheme`) beside the
 * theme itself, for the boot scripts: each page's <script id="theme-boot">
 * (index.html, admin.html, admin/gallery.html) can't look a theme up in
 * THEMES, so it reads the scheme from here. storage.test.ts checks they agree.
 */
export const SCHEME_KEY = 'themeScheme'

/**
 * Shows a theme on the page. Also used to preview one while the picker is open;
 * the pages' boot scripts apply the saved theme the same way before the first
 * paint, from the scheme saveTheme keeps beside it (SCHEME_KEY).
 */
export function applyTheme(id: string) {
  const root = document.documentElement
  const scheme = schemeOf(id)
  if (id === SYSTEM_THEME) root.removeAttribute('data-syntype-theme')
  else root.setAttribute('data-syntype-theme', id)
  if (scheme) root.setAttribute('data-scheme', scheme)
  else root.removeAttribute('data-scheme')
}

export const loadTheme = () => getTheme(load('theme', SYSTEM_THEME)).id
export function saveTheme(id: string) {
  save('theme', id)
  save(SCHEME_KEY, schemeOf(id) ?? null)
}

/**
 * Once per page load, from each entry (main.tsx, admin and gallery): saves the
 * saved theme's scheme if it's missing or stale (a theme saved before the
 * scheme was kept, so the next boot gets it right) and applies the saved
 * theme, so data-scheme is right even where the boot script had no scheme.
 */
export function startTheme() {
  const id = loadTheme()
  if (load<Scheme | null>(SCHEME_KEY, null) !== (schemeOf(id) ?? null)) save(SCHEME_KEY, schemeOf(id) ?? null)
  applyTheme(id)
}
