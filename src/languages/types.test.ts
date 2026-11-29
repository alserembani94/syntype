import { describe, expect, it } from 'vitest'
import { isSnippetLength, lengthOf } from './types'

describe('a snippet\'s length from its character count', () => {
  it('short under 120, medium to 300, long to 800, extended beyond', () => {
    expect([119, 120, 300, 301, 800, 801].map(lengthOf)).toEqual(['short', 'medium', 'medium', 'long', 'long', 'extended'])
  })
  it('knows the four lengths and nothing else', () => {
    expect(['short', 'medium', 'long', 'extended'].every(isSnippetLength)).toBe(true)
    expect(isSnippetLength('any')).toBe(false)
  })
})
