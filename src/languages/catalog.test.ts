import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LANGUAGE_FOLDERS, LANGUAGES } from '.'
import { CATALOG, knownLanguageId, loadedLanguage, loadLanguage, ORDER } from './catalog'
import { LANGUAGE_INDEX } from './snippetIndex'
import type { LanguageInfo } from './types'

const identity = (l: LanguageInfo) => ({
  id: l.id,
  name: l.name,
  category: l.category,
  aliases: l.aliases,
  basedOn: l.basedOn,
  symbolic: l.symbolic,
  extension: l.extension,
  snippets: l.snippets.map((s) => ({ name: s.name, length: s.length })),
})

describe('the language catalog', () => {
  it('lists every language folder in ORDER, once', () => {
    expect([...ORDER].sort()).toEqual([...LANGUAGE_FOLDERS].sort())
    expect(new Set(ORDER).size).toBe(ORDER.length)
  })

  it('lists every language, in the order of LANGUAGES, with the same identity and snippets', () => {
    expect(CATALOG.map((l) => l.id)).toEqual(LANGUAGES.map((l) => l.id))
    expect(LANGUAGE_INDEX.map(identity)).toEqual(LANGUAGES.map(identity))
  })

  it('loads each language as the same object LANGUAGES holds', async () => {
    for (const l of LANGUAGES) {
      expect(await loadLanguage(l.id)).toBe(l)
      expect(loadedLanguage(l.id)).toBe(l)
    }
  })

  it('treats an unknown id as the first language, as before', () => {
    expect(knownLanguageId('klingon')).toBe(CATALOG[0].id)
    expect(knownLanguageId(null)).toBe(CATALOG[0].id)
  })
})

// The full list bundles every language's rules and snippet text; code the browser loads uses the catalog.
describe('the first load stays free of other languages', () => {
  const src = join(__dirname, '..')
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []))
  const browserCode = files(src).filter((f) => {
    const rel = relative(src, f)
    return !/\.test\.tsx?$|\.d\.ts$/.test(rel) && !rel.startsWith('languages/') && !rel.startsWith('test/')
  })

  it.each(browserCode.map((f) => [relative(src, f), f]))('%s imports languages only through the catalog and types', (_, f) => {
    const imports = [...readFileSync(f, 'utf8').matchAll(/from\s+'([^']*languages(?:\/[a-zA-Z]+)*)'/g)].map((m) => m[1])
    for (const path of imports) expect(path, `${path} in ${f}`).toMatch(/languages\/(catalog|types|snippets|snippetIndex)$/)
  })

  // Every language's snippet names and lengths: for the views loaded on demand, not the first load.
  const onDemand = ['components/LanguagePicker.tsx', 'components/RunsView.tsx', 'components/LeaderboardView.tsx']
  it.each(browserCode.map((f) => [relative(src, f), f]))('%s imports the snippet index only if it loads on demand', (rel, f) => {
    const importsIndex = /languages\/snippetIndex'/.test(readFileSync(f, 'utf8'))
    expect(!importsIndex || onDemand.includes(rel), `${rel} imports the snippet index but isn't loaded on demand`).toBe(true)
  })

  // A static import of one of those views anywhere in the first load would pull the index back in.
  it.each(browserCode.map((f) => [relative(src, f), f]))('%s imports those views only lazily, or is one of them', (rel, f) => {
    const code = readFileSync(f, 'utf8')
    const statically = onDemand
      .map((view) => view.replace(/^components\/|\.tsx$/g, ''))
      // Across lines too (import {\n  RunsView,\n} from …); type-only imports are erased, so they don't count.
      .filter((name) => new RegExp(`^import\\s+(?!type\\s)[^;'"]*?from\\s+'[^']*/${name}'`, 'm').test(code))
    expect(onDemand.includes(rel) ? [] : statically, `${rel} imports these statically`).toEqual([])
  })
})
