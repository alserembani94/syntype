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
})

describe('each language describes itself', () => {
  it.each(LANGUAGES.map((l) => [l.name, l] as const))('%s names what its snippets cover and where its auto-close pairs come from', (_, lang) => {
    expect(lang.blurb.trim(), 'blurb').not.toBe('')
    expect(lang.autoCloseSource.trim(), 'autoCloseSource').not.toBe('')
    expect(!lang.completion?.service || !!lang.completion.serviceName, 'a service language names its service').toBe(true)
  })

  it('no two languages share a blurb, so a track never repeats its base language', () => {
    const blurbs = LANGUAGES.map((l) => l.blurb)
    expect(new Set(blurbs).size).toBe(blurbs.length)
  })
})

describe('describeLanguage', () => {
  it.each(LANGUAGES.map((l) => [l.name, l] as const))('%s', (_, lang) => {
    const spec = describeLanguage(lang, doc)
    expect(spec.style).toBeDefined()
    expect(spec.covers).toBe(lang.blurb)
    expect(spec.autoClose.length).toBeGreaterThan(0)
    expect(spec.snippets).toHaveLength(lang.snippets.length)
    expect(spec.rules).toHaveLength(9)
  })

  it('reads a service language and a symbolic one', () => {
    const byId = (id: string) =>
      describeLanguage(
        LANGUAGES.find((l) => l.id === id)!,
        doc,
      )
    expect(byId('typescript').suggestions.service).toBe('TypeScript')
    expect(byId('typescript').suggestions.commitCharacters).toEqual(['.', ',', ';', '('])
    expect(byId('python').suggestions.commitCharacters).toEqual([])
    expect(byId('typescript').rules.find((r) => r.rule.startsWith('R8'))?.applies).toBe('yes')
    expect(byId('python').rules.find((r) => r.rule.startsWith('R8'))?.applies).toBe('no')
    expect(byId('brainfuck').rules.find((r) => r.rule.startsWith('R9'))?.applies).toBe('adjusted')
    expect(byId('go').indent).toBe('tabs, shown 4 wide')
    expect(byId('cobol').indent).toBe('4 spaces after 7 columns')
    expect(byId('cobol').maxLineLength).toBe(72)
    expect(byId('python').maxLineLength).toBe(88)
  })
})
