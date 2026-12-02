import { describe, expect, it } from 'vitest'
import { aidsForStart, holdGhost, lockWanted, sameWanted, wantedOf, type Held } from './ghostRace'
import { lineTable } from './ghost'

describe('the off-screen marker’s line numbers come from the text, not the layout', () => {
  it('gives each place in the snippet its line, a newline belonging to the line it ends', () => {
    expect(lineTable('ab\nc\n\nd')).toEqual([1, 1, 1, 2, 2, 3, 4, 4])
    expect(lineTable('')).toEqual([1])
  })
})

describe('what is raced: chosen before a run, held once typing starts', () => {
  const g1 = { kind: 'best' as const, who: 'your best', wpm: 60, track: { times: [0], positions: [0], reached: [0], duration: 0 } }
  const g2 = { ...g1, kind: 'leader' as const, who: 'ada_l', wpm: 118 }

  it('the wanted ghost follows the choice only before a run, and after a save only between runs', () => {
    let l = lockWanted(null, 'ready', 'best', 0)
    expect(l).toEqual({ wanted: 'best', saved: 0 })
    expect(lockWanted(l, 'running', 'leader', 0)).toBe(l)
    expect(lockWanted(l, 'done', 'best', 1)).toBe(l)
    l = lockWanted(l, 'ready', 'best', 1)
    expect(l).toEqual({ wanted: 'best', saved: 1 })
    expect(lockWanted(l, 'ready', { runId: 'r1' }, 1)).toEqual({ wanted: { runId: 'r1' }, saved: 1 })
    // The same wanted ghost, as a new object, changes nothing.
    const r = lockWanted(null, 'ready', { runId: 'r1' }, 1)
    expect(lockWanted(r, 'ready', { runId: 'r1' }, 1)).toBe(r)
  })

  it('a board run and a choice are told apart, and compared by value', () => {
    expect(sameWanted({ runId: 'a' }, { runId: 'a' })).toBe(true)
    expect(sameWanted({ runId: 'a' }, 'best')).toBe(false)
    expect(wantedOf('best', null)).toBe('best')
    expect(wantedOf('best', 'r9')).toEqual({ runId: 'r9' })
  })

  it('the ghost raced is the one there at the first key: one arriving later isn’t raced, even on the results', () => {
    let h: Held = holdGhost(null, 'ready', null)
    h = holdGhost(h, 'running', g1) // arrived after the first key
    expect(h.ghost).toBeNull()
    h = holdGhost(h, 'done', g1)
    expect(h.ghost).toBeNull()
  })

  it('a ghost there before the first key is raced to the end, whatever arrives later', () => {
    let h: Held = holdGhost(null, 'ready', g1)
    h = holdGhost(h, 'running', g2)
    expect(h.ghost).toBe(g1)
    h = holdGhost(h, 'done', g2)
    expect(h.ghost).toBe(g1)
    // The next run takes whatever is found before it.
    expect(holdGhost(h, 'ready', g2).ghost).toBe(g2)
  })
})

describe('a raced run’s typing aids are for the race only (Atif, 2 December 2026)', () => {
  const mine = { autoIndent: true, autoClose: true, autocomplete: true }
  const theirs = { autoIndent: true, autoClose: false, autocomplete: false }

  it('a race starts with the run’s aids; a retry keeps them', () => {
    expect(aidsForStart({ given: theirs, racingNow: false, racingNext: true, current: mine, saved: mine })).toBe(theirs)
    expect(aidsForStart({ racingNow: true, racingNext: true, current: theirs, saved: mine })).toBe(theirs)
  })

  it('the next snippet after a race brings your own aids back', () => {
    expect(aidsForStart({ racingNow: true, racingNext: false, current: theirs, saved: mine })).toEqual(mine)
  })

  it('without a race, nothing changes them but you', () => {
    expect(aidsForStart({ racingNow: false, racingNext: false, current: mine, saved: mine })).toBe(mine)
    expect(aidsForStart({ given: theirs, racingNow: false, racingNext: false, current: mine, saved: mine })).toBe(theirs)
  })
})
