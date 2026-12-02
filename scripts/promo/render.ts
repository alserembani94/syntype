/**
 * npm run promo [-- --config <file.json>] [--theme <id>] [--headline <text>] [--sub <text>]
 *               [--language <id>] [--snippet <name>] [--lines <from>-<to>] [--font <id>] [--name <name>]
 *               [--ghost <line>:<column>]
 *
 * Renders promo images from scripts/promo/promo.html into .visual/promo/:
 * <name>-square.png (1080 × 1080) and <name>-wide.png (1600 × 900). The
 * inputs come from a JSON file (default scripts/promo/sample.json), and any
 * flag overrides its field. The scene is lines of a real snippet, coloured by
 * the app's own tokenizer (src/lib/tokenize.ts). See README.md.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { LANGUAGES } from '../../src/languages'
import { settingsOf } from '../../src/languages/types'
import { tokens } from '../../src/lib/tokenize'
import { CODE_FONTS, fontFamily } from '../../src/lib/fonts'
import { SITE_URL } from '../../src/seo/site'
import { GHOST_HEAD, gridPath } from '../../src/components/cat/sprite'
import { SYSTEM_THEME, THEMES } from '../../src/themes'

interface Promo {
  /** A theme id from src/themes/index.ts (not System, which has no colours of its own). */
  theme: string
  /** The big line. *Stars* around words colour them in the theme's primary. */
  headline: string
  sub: string
  /** A language id and one of its snippet names. */
  language: string
  snippet: string
  /** Which lines of the snippet to show, 1-based and inclusive: "1-12". Default: from the top, as many as fit. */
  lines?: string
  /** A code font id from src/lib/fonts.ts. */
  font?: string
  /** The bottom-right note; the site's address is on the left. */
  footnote?: string
  /** The files' name: .visual/promo/<name>-square.png and <name>-wide.png. */
  name?: string
  /** Draw the ghost's pin (src/components/ghostPin.ts) on this letter, "<line>:<column>", 1-based in the snippet. */
  ghost?: string
}

const SIZES = [
  { layout: 'square', width: 1080, height: 1080, codeSize: '26px', maxLines: 8 },
  { layout: 'wide', width: 1600, height: 900, codeSize: '26px', maxLines: 12 },
] as const

const root = process.cwd()
const here = join(root, 'scripts/promo')
const args = process.argv.slice(2)
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)

const config = flag('config') ?? join(here, 'sample.json')
const promo: Promo = JSON.parse(readFileSync(config, 'utf8'))
for (const key of ['theme', 'headline', 'sub', 'language', 'snippet', 'lines', 'font', 'footnote', 'name', 'ghost'] as const) {
  const value = flag(key)
  if (value !== undefined) promo[key] = value
}

const fail = (message: string): never => {
  throw new Error(message)
}
const theme =
  THEMES.find((t) => t.id === promo.theme && t.id !== SYSTEM_THEME) ??
  fail(
    `No theme "${promo.theme}". One of: ${THEMES.filter((t) => t.id !== SYSTEM_THEME)
      .map((t) => t.id)
      .join(', ')}`,
  )
const language = LANGUAGES.find((l) => l.id === promo.language) ?? fail(`No language "${promo.language}". One of: ${LANGUAGES.map((l) => l.id).join(', ')}`)
const snippet =
  language.snippets.find((s) => s.name === promo.snippet) ?? fail(`No snippet "${promo.snippet}" in ${language.name}. One of: ${language.snippets.map((s) => s.name).join(', ')}`)
const font = CODE_FONTS.find((f) => f.id === (promo.font ?? 'jetbrains-mono')) ?? fail(`No code font "${promo.font}". One of: ${CODE_FONTS.map((f) => f.id).join(', ')}`)

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The snippet as highlighted lines of HTML, tokenized whole so comments and strings across lines stay right. */
function highlighted(code: string): string[] {
  let html = ''
  let at = 0
  for (const t of tokens(code, language.highlight)) {
    html += escape(code.slice(at, t.start))
    const text = escape(code.slice(t.start, t.end))
    // Close and reopen a token's span at each line break, so every line is whole HTML.
    html += t.cls
      ? text
          .split('\n')
          .map((part) => `<span class="${t.cls}">${part}</span>`)
          .join('\n')
      : text
    at = t.end
  }
  return (html + escape(code.slice(at))).split('\n')
}

/** The first and last line to show (1-based, inclusive). */
function range(count: number, max: number): [number, number] {
  if (!promo.lines) return [1, Math.min(count, max)]
  const m = promo.lines.match(/^(\d+)-(\d+)$/) ?? fail(`--lines takes a range like 1-12, not "${promo.lines}"`)
  const [from, to] = [Number(m[1]), Math.min(Number(m[2]), count)]
  if (from < 1 || from > to) fail(`--lines ${promo.lines} is outside the snippet's ${count} lines`)
  if (to - from + 1 > max) console.warn(`Lines ${from}-${to} are more than ${max}; the ones past ${from + max - 1} are cut off in the smaller layout.`)
  return [from, to]
}

/** The code font: Google Fonts' stylesheet, or the self-hosted files inlined (src/assets/fonts). */
function fontLink(): string {
  if (font.google) return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${font.google}&display=block" />`
  if (!font.faces) return '' // JetBrains Mono, in the template's own link
  const faces = font.faces.map((f) => {
    // Under Vite, the ?url import is the file's path from the root: /src/assets/fonts/….
    const data = readFileSync(join(root, f.url.split('?')[0])).toString('base64')
    return `@font-face { font-family: "${font.name}"; src: url(data:font/woff2;base64,${data}) format("woff2"); font-weight: ${f.weight}; font-style: ${f.style}; }`
  })
  return `<style>${faces.join('\n')}</style>`
}

/** Puts `mark` before the letter at `column` (1-based) of a highlighted line, counting letters, not tags or entities. */
function insertAt(html: string, column: number, mark: string): string {
  let letters = 0
  for (let i = 0; i < html.length;) {
    if (html[i] === '<') {
      i = html.indexOf('>', i) + 1
      continue
    }
    if (++letters === column) return html.slice(0, i) + mark + html.slice(i)
    i = html[i] === '&' ? html.indexOf(';', i) + 1 : i + 1
  }
  return fail(`--ghost column ${column} is past the end of its line`)
}

/** The ghost's pin, as the editor draws it: a bar with the ghost-cat head on top. */
const PIN = `<span class="ghost"><svg viewBox="0 0 ${GHOST_HEAD[0].length} ${GHOST_HEAD.length}" shape-rendering="crispEdges"><path d="${gridPath(GHOST_HEAD)}" fill="currentColor"/></svg></span>`

const lines = highlighted(snippet.code)
if (promo.ghost) {
  const m = promo.ghost.match(/^(\d+):(\d+)$/) ?? fail(`--ghost takes a letter like 4:12, not "${promo.ghost}"`)
  const line = Number(m[1])
  if (line < 1 || line > lines.length) fail(`--ghost line ${line} is outside the snippet's ${lines.length} lines`)
  lines[line - 1] = insertAt(lines[line - 1], Number(m[2]), PIN)
}
const template = readFileSync(join(here, 'promo.html'), 'utf8')
const primitives = readFileSync(join(root, 'src/design/primitives.css'), 'utf8')
// The font stacks live in primitives.css's Tailwind-only @theme block, which a plain page ignores: set them on :root.
const fontStacks = [...primitives.matchAll(/(--font-(?:sans|mono|display)):\s*([^;]+);/g)].map(([, name, value]) => `${name}: ${value};`)
if (fontStacks.length !== 3) fail('src/design/primitives.css no longer sets --font-sans, --font-mono and --font-display')
const styles = [primitives, readFileSync(join(root, 'src/themes/themes.css'), 'utf8'), `:root { ${fontStacks.join(' ')} }`].join('\n')
// The interface fonts exactly as the app loads them (index.html): JetBrains Mono at 400 and 600, its italic synthesised, as in the editor.
const uiFonts =
  readFileSync(join(root, 'index.html'), 'utf8')
    .match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?family=Bricolage[^"]+)"/)?.[1]
    .replace('display=swap', 'display=block') ?? fail('index.html no longer loads the interface fonts from Google Fonts')
const out = resolve(root, '.visual/promo')
mkdirSync(out, { recursive: true })
const name = promo.name ?? `${theme.id}-${language.id}`

const browser = await chromium.launch()
try {
  for (const size of SIZES) {
    const [from, to] = range(lines.length, size.maxLines)
    const shown = lines.slice(from - 1, to)
    const fill: Record<string, string> = {
      THEME: theme.id,
      SCHEME: theme.scheme ?? 'dark',
      LAYOUT: size.layout,
      STYLES: styles,
      UI_FONTS: uiFonts.replace(/&/g, '&amp;'),
      FONT_LINK: fontLink(),
      CODE_FONT: fontFamily(font),
      CODE_SIZE: size.codeSize,
      COMMENT_STYLE: font.italic ? 'italic' : 'normal',
      TAB_SIZE: String(settingsOf(language).indentSize),
      HEADLINE: escape(promo.headline).replace(/\*([^*]+)\*/g, '<em>$1</em>'),
      SUB: escape(promo.sub),
      FILE: escape(snippet.name),
      LANGUAGE: escape(language.name),
      GUTTER: shown.map((_, i) => (i === shown.length - 1 ? `<span class="now">${from + i}</span>` : String(from + i))).join('\n'),
      // The caret sits at the end of the last line shown, as if it was just typed.
      CODE: shown.map((l, i) => (i === shown.length - 1 ? `${l}<span class="caret"> </span>` : l)).join('\n'),
      SITE: escape(new URL(SITE_URL).host),
      FOOTNOTE: escape(promo.footnote ?? `${LANGUAGES.length} languages · free`),
    }
    const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key: string) => fill[key] ?? fail(`promo.html has an unknown slot {{${key}}}`))
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 })
    await page.setContent(html, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const missing = await page.evaluate(
      (families) => families.filter((name) => ![...document.fonts].some((f) => f.family.replace(/"/g, '') === name && f.status === 'loaded')),
      ['Bricolage Grotesque', 'IBM Plex Sans', font.name],
    )
    if (missing.length) console.warn(`Fonts not loaded (no network?): ${missing.join(', ')}; the image uses fallbacks.`)
    // A long headline or sub-line leaves the code less room: say so rather than cut lines silently.
    const clipped = await page.evaluate(() => {
      const pre = document.querySelector('pre')!
      return pre.scrollHeight > pre.clientHeight + 1 || pre.scrollWidth > pre.clientWidth + 1
    })
    if (clipped) console.warn(`${size.layout}: the code doesn't fit; show fewer lines (--lines) or shorten the words.`)
    const file = join(out, `${name}-${size.layout}.png`)
    await page.screenshot({ path: file })
    await page.close()
    console.log(`${file.slice(root.length + 1)}  ${size.width} × ${size.height}, lines ${from}-${to} of ${snippet.name}`)
  }
} finally {
  await browser.close()
}
