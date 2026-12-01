import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { History, StoredRun } from './history'
import type { RunRecord } from './runlog'
import type { TypingAids } from './runcore'

const ALL: TypingAids = { autoIndent: true, autoClose: true, autocomplete: true }
const of = { language: 'python', length: 'medium' as const, aids: ALL }

let n = 0
const run = (wpm: number, changes: Partial<StoredRun> = {}) =>
  ({ id: `r${n++}`, language: 'python', length: 'medium', aids: ALL, wpm, accuracy: 98, finishedAt: `2026-11-0${(n % 9) + 1}T00:00:00Z`, ...changes }) as StoredRun

/** A history holding `runs` (order doesn't matter here), counting reads and adds. */
function fakeHistory(initial: StoredRun[]) {
  let runs = [...initial]
  let reads = 0
  let added = 0
  const h = {
    runs: async ({ language }: { language?: string } = {}) => (reads++, runs.filter((r) => !language || r.language === language)),
    add: async (r: StoredRun) => void (added++, runs.push(r)),
  }
  return { history: Promise.resolve(h as unknown as History), reads: () => reads, added: () => added, replace: (next: StoredRun[]) => void (runs = next) }
}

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

  it('reads the usual speed from the same runs (3 or more like it)', async () => {
    expect((await bests.bestSource(fakeHistory([run(60), run(70)]).history).before(of)).usual).toBeNull()
    expect((await bests.bestSource(fakeHistory([run(60), run(70), run(80)]).history).before(of)).usual).toBe(70)
  })
})

describe('the best source', () => {
  it('reads a language from history once, and adds each saved run to what it read', async () => {
    const h = fakeHistory([run(70)])
    const source = bests.bestSource(h.history)
    expect((await source.before(of)).best).toBe(70)
    expect((await source.before({ ...of, length: 'long' })).best).toBe(0)
    expect(h.reads()).toBe(1)
    await source.save(Promise.resolve(run(85) as unknown as RunRecord))
    expect(h.added()).toBe(1)
    expect((await source.before(of)).best).toBe(85)
    expect(h.reads()).toBe(1)
  })

  it('reads again after forget() (a clear or an import elsewhere)', async () => {
    const h = fakeHistory([run(70)])
    const source = bests.bestSource(h.history)
    await source.before(of)
    h.replace([])
    expect((await source.before(of)).best).toBe(70)
    source.forget()
    expect((await source.before(of)).best).toBe(0)
    expect(h.reads()).toBe(2)
  })

  it('waits for the run being saved before measuring the next one', async () => {
    const source = bests.bestSource(fakeHistory([run(70)]).history)
    let recorded!: (r: RunRecord) => void
    void source.save(new Promise<RunRecord>((resolve) => (recorded = resolve)))
    const before = source.before(of)
    recorded(run(90) as unknown as RunRecord)
    expect((await before).best).toBe(90)
  })

  it('a run that couldn\'t be recorded (no crypto.subtle) doesn\'t stop the next one', async () => {
    const source = bests.bestSource(fakeHistory([run(70)]).history)
    await expect(source.save(Promise.reject(new Error('no crypto.subtle')))).rejects.toThrow('no crypto.subtle')
    expect((await source.before(of)).best).toBe(70)
  })
})

describe('without run history', () => {
  it('keeps new bests in the fallback map and reads them back', async () => {
    const source = bests.bestSource(Promise.resolve(null))
    expect((await source.before(of)).best).toBe(0)
    for (const r of [run(70), run(60), run(150, { accuracy: 50 })]) await source.save(Promise.resolve(r as unknown as RunRecord))
    expect(await source.before(of)).toEqual({ best: 70, usual: null })
    // Keyed like the old map: auto-indent left out.
    expect(bests.bestKey(of)).toBe('python:medium:autoclose:autocomplete')
  })
})
