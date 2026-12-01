import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../languages'
import { computePairs } from './pairs'
import { expandPairs, rulesOf, snippetFiles } from './snippetfiles'
import { snippetRules } from './runlog'

describe('snippet data files for the server', () => {
  it('covers every snippet once, with a fingerprint of its own', async () => {
    const files = await snippetFiles(LANGUAGES)
    expect(files.length).toBe(LANGUAGES.reduce((n, l) => n + l.snippets.length, 0))
    expect(new Set(files.map((f) => f.fingerprint)).size).toBe(files.length)
  })

  it('pairs come back exactly as the game computes them', async () => {
    const files = await snippetFiles(LANGUAGES)
    for (const f of files) {
      const lang = LANGUAGES.find((l) => l.id === f.language)!
      expect(expandPairs(f.pairs, f.code.length), `${f.language}/${f.name}`).toEqual(computePairs(f.code, lang))
    }
  })

  it('keep the rules the game plays with: pairs and the language’s word characters', async () => {
    for (const f of await snippetFiles(LANGUAGES)) {
      const lang = LANGUAGES.find((l) => l.id === f.language)!
      const kept = rulesOf(f)
      expect(kept, `${f.language}/${f.name}`).toEqual(snippetRules(lang, f.code))
      // A word-character rule the server can compile, as the game's own.
      expect(new RegExp(kept.wordChar).source).toBe(kept.wordChar)
    }
    const swift = (await snippetFiles(LANGUAGES)).find((f) => f.language === 'swift')!
    expect(new RegExp(swift.wordChar).test('@')).toBe(true)
  })

  it('each file is small', async () => {
    const sizes = (await snippetFiles(LANGUAGES)).map((f) => JSON.stringify(f).length)
    expect(Math.max(...sizes)).toBeLessThan(8000)
  })
})
