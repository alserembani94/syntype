/**
 * Enter with the suggestion list open follows VS Code's
 * acceptSuggestionOnEnter "smart": it accepts only when that changes the text.
 */
import { describe, expect, it } from 'vitest'
import { getLanguage } from '../languages'
import { buildSuggestConfig } from './suggest'
import { enterAccepts, init, reducer, type TestState } from './typing'

const lang = getLanguage('objectivec')
const snippet = { name: 'A.m', code: '@interface A : NSObject\n@end\n', length: 'short' as const }
const start = () => init(snippet, { autoIndent: true, autoClose: true, suggest: buildSuggestConfig(snippet.code, lang, false)! }, 0)
const type = (s: TestState, text: string) => [...text].reduce((st, ch, i) => reducer(st, { type: 'key', ch, now: 100 + i * 120 }), s)

describe('Enter with the suggestion list open', () => {
  it('makes a new line when the word typed is already the suggestion', () => {
    let s = type(start(), '@interface A : NSObject\n@end')
    expect(s.suggest?.items[s.suggest.selected].label).toBe('@end')
    expect(enterAccepts(s)).toBe(false)
    s = type(s, '\n')
    expect(s.suggest).toBeNull()
    expect(s.run.states.includes('bad')).toBe(false)
    expect(s.phase).toBe('done')
  })

  it('accepts when the suggestion would change the word', () => {
    const s = type(start(), '@interface A : NSObject\n@en')
    expect(s.suggest).not.toBeNull()
    expect(enterAccepts(s)).toBe(true)
  })

  it('is off with no list open', () => {
    expect(enterAccepts(start())).toBe(false)
  })
})
