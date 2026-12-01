/**
 * The code font: the font of the editor's code, line numbers and suggestion
 * list (the tab bar and status bar keep JetBrains Mono, as the interface).
 * Chosen in Settings. Only the chosen font is downloaded: from Google Fonts,
 * or, for the three Google doesn't have, from this site (src/assets/fonts,
 * licences in public/fonts). Monocraft is cut down to ASCII and the four
 * characters the editor draws itself (↵ ƒ · …); its licence reserves no name.
 * Maple Mono and Monaspace Neon reserve theirs, so a cut-down copy couldn't
 * keep it (OFL 1.1, section 3): they're Fontsource's latin files (npm
 * @fontsource/maple-mono and @fontsource/monaspace-neon 5.3.0), unchanged.
 * index.html's boot script requests the saved font before the first paint,
 * from what `applyCodeFont` saves.
 *
 * Every font is monospaced and keeps ligatures off (editor.css), so each
 * character typed is its own. `fit` scales a font whose letters are wider
 * than JetBrains Mono's 0.6 em, so lines stay about as wide; `grid` snaps a
 * pixel font's size to whole pixels of its design (crisp on 2x screens).
 * A font with no italic shows comments upright (`italic: false`).
 */
import { load, save } from './storage'
import monocraft400 from '../assets/fonts/monocraft-400.woff2?url&no-inline'
import monocraft400i from '../assets/fonts/monocraft-400-italic.woff2?url&no-inline'
import monocraft600 from '../assets/fonts/monocraft-600.woff2?url&no-inline'
import maple400 from '../assets/fonts/maple-mono-400.woff2?url&no-inline'
import maple400i from '../assets/fonts/maple-mono-400-italic.woff2?url&no-inline'
import maple600 from '../assets/fonts/maple-mono-600.woff2?url&no-inline'
import monaspace400 from '../assets/fonts/monaspace-neon-400.woff2?url&no-inline'
import monaspace400i from '../assets/fonts/monaspace-neon-400-italic.woff2?url&no-inline'
import monaspace600 from '../assets/fonts/monaspace-neon-600.woff2?url&no-inline'

interface Face {
  url: string
  weight: number
  style: 'normal' | 'italic'
}

export interface CodeFont {
  id: string
  name: string
  /** Google Fonts' css2 `family=` value, styles included; none for the default (index.html loads it) and self-hosted fonts. */
  google?: string
  /** Self-hosted files. */
  faces?: Face[]
  italic: boolean
  fit?: number
  grid?: string
}

const own = (regular: string, italic: string, semibold: string): Face[] => [
  { url: regular, weight: 400, style: 'normal' },
  { url: italic, weight: 400, style: 'italic' },
  { url: semibold, weight: 600, style: 'normal' },
]

export const CODE_FONTS: CodeFont[] = [
  // The interface font too; its italic is the browser's slant, as it has always been.
  { id: 'jetbrains-mono', name: 'JetBrains Mono', italic: true },
  { id: 'fira-code', name: 'Fira Code', google: 'Fira+Code:wght@400;600', italic: false },
  { id: 'intel-one-mono', name: 'Intel One Mono', google: 'Intel+One+Mono:ital,wght@0,400;0,600;1,400', italic: true },
  { id: 'geist-mono', name: 'Geist Mono', google: 'Geist+Mono:ital,wght@0,400;0,600;1,400', italic: true },
  { id: 'space-mono', name: 'Space Mono', google: 'Space+Mono:ital,wght@0,400;0,700;1,400', italic: true },
  { id: 'inconsolata', name: 'Inconsolata', google: 'Inconsolata:wght@400;600', italic: false },
  { id: 'kode-mono', name: 'Kode Mono', google: 'Kode+Mono:wght@400;600', italic: false },
  { id: 'share-tech-mono', name: 'Share Tech Mono', google: 'Share+Tech+Mono', italic: false },
  // An 8-pixel arcade font a full em wide: 0.6 of the size, on a 4 px grid (half its pixel on 2x screens).
  { id: 'press-start-2p', name: 'Press Start 2P', google: 'Press+Start+2P', italic: false, fit: 0.6, grid: '4px' },
  // A 9-pixel em, 0.667 em wide: 0.9 of the size, on its half-pixel grid.
  { id: 'monocraft', name: 'Monocraft', faces: own(monocraft400, monocraft400i, monocraft600), italic: true, fit: 0.9, grid: '4.5px' },
  { id: 'maple-mono', name: 'Maple Mono', faces: own(maple400, maple400i, maple600), italic: true },
  { id: 'monaspace-neon', name: 'Monaspace Neon', faces: own(monaspace400, monaspace400i, monaspace600), italic: true },
]

const DEFAULT_CODE_FONT = CODE_FONTS[0].id
const codeFont = (id: string) => CODE_FONTS.find((f) => f.id === id) ?? CODE_FONTS[0]

/** The CSS font-family for a code font, falling back to the default. */
export const fontFamily = (f: CodeFont) => (f.id === DEFAULT_CODE_FONT ? `"${f.name}", ui-monospace, monospace` : `"${f.name}", "JetBrains Mono", ui-monospace, monospace`)

const googleHref = (google: string, text?: string) =>
  `https://fonts.googleapis.com/css2?family=${google}&display=swap${text ? `&text=${encodeURIComponent(text)}` : ''}`

/** The code size, as a factor of the editor's text size. */
export const CODE_SIZES = [
  { id: 'small', label: 'small', scale: 0.875 },
  { id: 'medium', label: 'medium', scale: 1 },
  { id: 'large', label: 'large', scale: 1.125 },
] as const
export type CodeSize = (typeof CODE_SIZES)[number]['id']

/** What the boot script in index.html reads to request the saved font before the first paint. */
interface Boot {
  family: string
  name: string
  href?: string
  faces?: Face[]
  fit?: number
  grid?: string
  italic: boolean
  scale: number
}

const registered = new Set<string>()
/** Makes a font's files known to the page (downloaded when first drawn). */
export function registerFont(f: CodeFont) {
  if (registered.has(f.id) || typeof document === 'undefined') return
  registered.add(f.id)
  if (f.google) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = googleHref(f.google)
    link.dataset.codeFont = f.id
    document.head.append(link)
  }
  if (f.faces && typeof FontFace === 'function')
    for (const face of f.faces) document.fonts.add(new FontFace(f.name, `url(${face.url}) format("woff2")`, { weight: String(face.weight), style: face.style }))
}

/** Applies a code font and size to the page, and saves them for the next visit. */
export function applyCodeFont(id: string, size: CodeSize) {
  const f = codeFont(id)
  const scale = CODE_SIZES.find((s) => s.id === size)?.scale ?? 1
  registerFont(f)
  const root = document.documentElement
  const set = (name: string, value: string | undefined) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name))
  set('--code-font', f.id === DEFAULT_CODE_FONT ? undefined : fontFamily(f))
  set('--code-fit', f.fit ? String(f.fit) : undefined)
  set('--code-grid', f.grid)
  set('--code-scale', scale === 1 ? undefined : String(scale))
  if (f.italic) root.removeAttribute('data-code-italic')
  else root.setAttribute('data-code-italic', 'no')
  save('codeFont', f.id)
  save('codeSize', size)
  const boot: Boot = { family: fontFamily(f), name: f.name, href: f.google && googleHref(f.google), faces: f.faces, fit: f.fit, grid: f.grid, italic: f.italic, scale }
  save('codeFontBoot', f.id === DEFAULT_CODE_FONT && scale === 1 ? null : boot)
}

export const savedCodeFont = () => codeFont(load('codeFont', DEFAULT_CODE_FONT)).id
export const savedCodeSize = (): CodeSize => {
  const s = load<string>('codeSize', 'medium')
  return CODE_SIZES.some((x) => x.id === s) ? (s as CodeSize) : 'medium'
}
