/**
 * The languages page (scripts/build-languages.mjs) describes every language
 * from its code plus docs/languages.md: these fail when the two disagree.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '.'
import { describeLanguage, readLanguageDoc } from './spec'

const doc = readLanguageDoc(readFileSync('docs/languages.md', 'utf8'))
const names = LANGUAGES.map((l) => l.name)

describe('docs/languages.md', () => {
  it('has a style row for every language, and none for a language that does not exist', () => {
    expect([...doc.styles.keys()].sort()).toEqual([...names].sort())
  })

  it('names where every language auto-close pairs come from', () => {
    expect([...doc.autoClose.keys()].sort()).toEqual([...names].sort())
  })

  it("gives each language its own section, as in the code", () => {
    for (const l of LANGUAGES) expect(doc.styles.get(l.name)?.section, l.name).toBe(l.category)
  })
})

describe('describeLanguage', () => {
  it.each(LANGUAGES.map((l) => [l.name, l] as const))('%s', (_, lang) => {
    const spec = describeLanguage(lang, doc)
    expect(spec.style).toBeDefined()
    expect(spec.autoClose.length).toBeGreaterThan(0)
    expect(spec.snippets).toHaveLength(lang.snippets.length)
    expect(spec.rules).toHaveLength(9)
  })

  it('reads a service language and a symbolic one', () => {
    const byId = (id: string) => describeLanguage(LANGUAGES.find((l) => l.id === id)!, doc)
    expect(byId('typescript').suggestions.service).toBe('TypeScript')
    expect(byId('typescript').rules.find((r) => r.rule.startsWith('R8'))?.applies).toBe('yes')
    expect(byId('python').rules.find((r) => r.rule.startsWith('R8'))?.applies).toBe('no')
    expect(byId('brainfuck').rules.find((r) => r.rule.startsWith('R9'))?.applies).toBe('adjusted')
    expect(byId('go').indent).toBe('tabs, shown 4 wide')
    expect(byId('cobol').indent).toBe('4 spaces after 7 columns')
  })
})
