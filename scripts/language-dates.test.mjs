import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { addedDate, formatDate } from './language-dates.mjs'

const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true'

describe('when a language was added', () => {
  it.skipIf(shallow)("is the date of the commit that added its snippets (Python: \"Add Python\", 25 Nov 2026)", () => {
    expect(addedDate('python')).toBe('2026-11-25')
  })

  it('is null for a language that was never committed', () => {
    expect(addedDate('no-such-language')).toBeNull()
  })

  it('reads as a day, short month and year', () => {
    expect(formatDate('2026-11-29')).toBe('29 Nov 2026')
  })
})
