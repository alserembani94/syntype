import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { addedDate, formatDate } from './language-dates.mjs'

const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true'
/**
 * `git log --follow` takes about 0.06 s alone, but twice on 2 December 2026 it passed Vitest's 5 s
 * default during `verify`, with every other suite busy: git waits for the CPU, not for anything slow.
 */
const GIT_TIMEOUT = 30_000

describe('when a language was added', () => {
  it.skipIf(shallow)(
    'is the date of the commit that added its snippets (Python: "Add Python", 25 Nov 2026)',
    () => {
      expect(addedDate('python')).toBe('2026-11-25')
    },
    GIT_TIMEOUT,
  )

  it(
    'is null for a language that was never committed',
    () => {
      expect(addedDate('no-such-language')).toBeNull()
    },
    GIT_TIMEOUT,
  )

  it('reads as a day, short month and year', () => {
    expect(formatDate('2026-11-29')).toBe('29 Nov 2026')
  })
})
