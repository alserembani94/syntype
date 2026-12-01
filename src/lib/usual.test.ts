import { describe, expect, it } from 'vitest'
import { usualWpm } from './usual'

const ON = { autoIndent: true, autoClose: true, autocomplete: true }
const run = (wpm: number, minute: number, over: object = {}) => ({
  language: 'python',
  length: 'medium' as const,
  aids: ON,
  wpm,
  finishedAt: `2026-11-30T10:${String(minute).padStart(2, '0')}:00Z`,
  ...over,
})
const like = { language: 'python', length: 'medium' as const, aids: ON, before: Date.parse('2026-11-30T11:00:00Z') }

describe('usualWpm', () => {
  it('needs at least 3 earlier runs', () => {
    expect(usualWpm([run(40, 1), run(50, 2)], like)).toBeNull()
    expect(usualWpm([run(40, 1), run(50, 2), run(60, 3)], like)).toBe(50)
  })

  it('is the median, of even counts too', () => {
    expect(usualWpm([run(40, 1), run(50, 2), run(60, 3), run(100, 4)], like)).toBe(55)
  })

  it('counts only the last 10 runs', () => {
    const old = Array.from({ length: 10 }, (_, i) => run(10, i))
    const recent = Array.from({ length: 10 }, (_, i) => run(80, 20 + i))
    expect(usualWpm([...old, ...recent], like)).toBe(80)
  })

  it('ignores other languages, lengths and typing aids, and runs from after the one just finished', () => {
    const others = [run(10, 1, { language: 'go' }), run(10, 2, { length: 'long' }), run(10, 3, { aids: { ...ON, autocomplete: false } })]
    const later = { ...run(10, 4), finishedAt: '2026-11-30T12:00:00Z' }
    expect(usualWpm([...others, later, run(50, 5), run(50, 6), run(50, 7)], like)).toBe(50)
    expect(usualWpm([...others, later], like)).toBeNull()
  })
})
