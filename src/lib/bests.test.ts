import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { History, StoredRun } from './history'
import type { TypingAids } from './runcore'

const ALL: TypingAids = { autoIndent: true, autoClose: true, autocomplete: true }
const of = { language: 'python', length: 'medium' as const, aids: ALL }

let n = 0
const run = (wpm: number, changes: Partial<StoredRun> = {}) =>
  ({ id: `r${n++}`, language: 'python', length: 'medium', aids: ALL, wpm, accuracy: 98, finishedAt: `2026-11-0${(n % 9) + 1}T00:00:00Z`, ...changes }) as StoredRun

/** A history holding `runs` (newest first doesn't matter here). */
const historyOf = (runs: StoredRun[]) => Promise.resolve({ runs: async ({ language }: { language?: string } = {}) => runs.filter((r) => !language || r.language === language) } as unknown as History)

// A fresh settings registry (and so an empty fallback map) for each test.
let bests: typeof import('./bests')
beforeEach(async () => {
  vi.resetModules()
  bests = await import('./bests')
})

describe('personal bests from run history', () => {
  it('is the fastest run with the same language, length, auto-close and autocomplete', () => {
    const runs = [
      run(80),
      run(95, { length: 'long' }),
      run(99, { language: 'rust' }),
      run(97, { aids: { ...ALL, autoClose: false } }),
      run(96, { aids: { ...ALL, autocomplete: false } }),
      // Auto-indent doesn't split bests.
      run(90, { aids: { ...ALL, autoIndent: false } }),
    ]
    expect(bests.bestWpm(runs, of)).toBe(90)
  })

  it('counts only runs accurate enough, and is 0 with none', () => {
    expect(bests.bestWpm([run(120, { accuracy: 60 }), run(70)], of)).toBe(70)
    expect(bests.bestWpm([run(120, { accuracy: 60 })], of)).toBe(0)
    expect(bests.bestWpm([], of)).toBe(0)
  })

  it('waits for the previous run to be saved before reading', async () => {
    const runs = [run(70)]
    let saved!: () => void
    const pending = new Promise<void>((resolve) => (saved = resolve)).then(() => void runs.push(run(85)))
    const before = bests.loadBefore(historyOf(runs), pending, of)
    saved()
    expect((await before).best).toBe(85)
  })

  it('a previous run that failed to save doesn\'t stop the read', async () => {
    const before = await bests.loadBefore(historyOf([run(70)]), Promise.reject(new Error('quota')), of)
    expect(before.best).toBe(70)
  })

  it('reads the usual speed from the same runs (3 or more like it)', async () => {
    expect((await bests.loadBefore(historyOf([run(60), run(70)]), Promise.resolve(), of)).usual).toBeNull()
    expect((await bests.loadBefore(historyOf([run(60), run(70), run(80)]), Promise.resolve(), of)).usual).toBe(70)
  })
})

describe('without run history', () => {
  it('keeps new bests in the fallback map and reads them back', async () => {
    const none = Promise.resolve(null)
    expect((await bests.loadBefore(none, Promise.resolve(), of)).best).toBe(0)
    bests.keepBestWithoutHistory(run(70))
    bests.keepBestWithoutHistory(run(60))
    bests.keepBestWithoutHistory(run(150, { accuracy: 50 }))
    expect(await bests.loadBefore(none, Promise.resolve(), of)).toEqual({ best: 70, usual: null })
    // Keyed like the old map: auto-indent left out.
    expect(bests.bestKey(of)).toBe('python:medium:autoclose:autocomplete')
  })
})
