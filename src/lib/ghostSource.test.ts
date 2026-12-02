import { describe, expect, it, vi } from 'vitest'
import { LANGUAGES } from '../languages'
import { play } from '../test/harness'
import { aidsKey } from './aids'
import type { BoardReplay, BoardRow } from './apiTypes'
import type { History, StoredRun } from './history'
import { snippetKey } from './history'
import { findGhost, type GhostDeps } from './ghostSource'
import { ENGINE_VERSION, encodeLog, fingerprint, type LogEntry, type TypingAids } from './runcore'

const lang = LANGUAGES.find((l) => l.id === 'python')!
const snippet = lang.snippets.find((s) => s.length === 'short')!
const aids: TypingAids = { autoIndent: true, autoClose: false, autocomplete: false }
const other: TypingAids = { autoIndent: true, autoClose: true, autocomplete: false }
const played = (seed: number) => play(lang, snippet, { acceptSuggestions: false, service: false, aids, typist: { seed, typos: 0.03 } })
const fast = played(1)
const slow = played(2)
const w = { lang, snippet, aids }

async function stored(id: string, wpm: number, log: LogEntry[], a = aids, accuracy = 98): Promise<[StoredRun, LogEntry[]]> {
  const fp = await fingerprint(snippet.code)
  const run = {
    id,
    language: lang.id,
    snippet: snippet.name,
    fingerprint: fp,
    snippetKey: snippetKey({ language: lang.id, snippet: snippet.name, fingerprint: fp }),
    length: snippet.length,
    aids: a,
    wpm,
    rawWpm: wpm,
    accuracy,
    consistency: 90,
    seconds: 10,
    finishedAt: `2026-11-0${id.length}T00:00:00.000Z`,
    engine: ENGINE_VERSION,
    hasLog: true,
  } as StoredRun
  return [run, log]
}

function historyOf(entries: [StoredRun, LogEntry[]][]): Promise<History | null> {
  return Promise.resolve({
    runs: async (f?: { snippetKey?: string }) => entries.map((e) => e[0]).filter((r) => !f?.snippetKey || r.snippetKey === f.snippetKey),
    log: async (id: string) => entries.find((e) => e[0].id === id)?.[1],
  } as unknown as History)
}

const row = (runId: string, hasLog = true): BoardRow => ({
  rank: 1,
  player: { id: 'p1', name: 'ada_l' },
  wpm: 118,
  accuracy: 99,
  aids: aidsKey(aids),
  finishedAt: '2026-11-30T00:00:00Z',
  runId,
  hasLog,
})
const replayOf = (runId: string, log: LogEntry[], over: Partial<BoardReplay['snippet']> = {}): BoardReplay => ({
  runId,
  player: { id: 'p1', name: 'ada_l' },
  wpm: 118,
  accuracy: 99,
  aids: aidsKey(aids),
  finishedAt: '2026-11-30T00:00:00Z',
  snippet: { fingerprint: 'f', language: lang.id, name: snippet.name, length: snippet.length, code: snippet.code, rules: null, ...over },
  engine: ENGINE_VERSION,
  log,
})

async function deps(over: Partial<GhostDeps> = {}): Promise<GhostDeps> {
  return {
    history: historyOf([await stored('a', 40, encodeLog(slow.log)), await stored('bb', 70, encodeLog(fast.log)), await stored('ccc', 90, encodeLog(fast.log), other)]),
    online: true,
    fetchBoard: vi.fn(async () => ({ rows: [row('lead')] })),
    fetchReplay: vi.fn(async (id: string) => replayOf(id, encodeLog(fast.log))),
    ...over,
  }
}

describe('finding a ghost', () => {
  it('off: no ghost, no note, nothing asked', async () => {
    const d = await deps()
    expect(await findGhost('off', w, d)).toEqual({ ghost: null, note: null })
    expect(d.fetchBoard).not.toHaveBeenCalled()
  })

  it('your best: the fastest kept run with exactly these aids', async () => {
    const { ghost, note } = await findGhost('best', w, await deps())
    expect(note).toBeNull()
    expect(ghost).toMatchObject({ kind: 'best', who: 'your best', wpm: 70 })
  })

  it('your best skips runs under the accuracy a best needs, and runs whose log is gone', async () => {
    const [low, lowLog] = await stored('dddd', 99, encodeLog(fast.log), aids, 50)
    const [noLog] = await stored('eeeee', 95, encodeLog(fast.log))
    const d = await deps({ history: historyOf([[low, lowLog], [{ ...noLog, hasLog: false }, []], await stored('a', 40, encodeLog(slow.log))]) })
    expect((await findGhost('best', w, d)).ghost?.wpm).toBe(40)
  })

  it('your best never falls back to the leader', async () => {
    const d = await deps({ history: historyOf([]) })
    expect(await findGhost('best', w, d)).toEqual({ ghost: null, note: 'No best yet with these aids' })
    expect(d.fetchBoard).not.toHaveBeenCalled()
  })

  it('the leader: #1 for this snippet and exactly these aids', async () => {
    const d = await deps()
    const { ghost, note } = await findGhost('leader', w, d)
    expect(note).toBeNull()
    expect(ghost).toMatchObject({ kind: 'leader', who: 'ada_l', wpm: 118 })
    expect(d.fetchBoard).toHaveBeenCalledWith(await fingerprint(snippet.code), aidsKey(aids))
    expect(d.fetchReplay).toHaveBeenCalledWith('lead')
  })

  it.each([
    ['an empty board', { fetchBoard: async () => ({ rows: [] }) }, 'No leader yet · racing your best'],
    ['a leader without kept keys', { fetchBoard: async () => ({ rows: [row('lead', false)] }) }, 'The leader’s keys weren’t kept · racing your best'],
    ['no connection', { fetchBoard: async () => Promise.reject(new Error('offline')) }, 'The leaderboard couldn’t be reached · racing your best'],
    [
      'a replay of other code',
      { fetchReplay: async (id: string) => replayOf(id, encodeLog(fast.log), { code: snippet.code + '\n# changed' }) },
      'The leader’s run can’t be raced · racing your best',
    ],
  ])('the leader falls back to your best, and says why: %s', async (_, over, note) => {
    const { ghost, note: said } = await findGhost('leader', w, await deps(over as Partial<GhostDeps>))
    expect(said).toBe(note)
    expect(ghost?.kind).toBe('best')
  })

  it('the leader, with no leader and no best: no ghost, and both reasons', async () => {
    const d = await deps({ history: historyOf([]), fetchBoard: async () => ({ rows: [] }) })
    expect(await findGhost('leader', w, d)).toEqual({ ghost: null, note: 'No leader yet · no best yet either' })
  })

  it('a leader’s replay that’s gone (hidden or removed since the board was cached) isn’t “couldn’t be reached”', async () => {
    const d = await deps({ fetchReplay: async () => Promise.reject(new Error('That run can’t be replayed.')) })
    expect((await findGhost('leader', w, d)).note).toBe('The leader’s run can’t be raced · racing your best')
  })

  it('without a leaderboard (the game artifact), the leader means your best, asking nothing', async () => {
    const d = await deps({ online: false })
    expect((await findGhost('leader', w, d)).ghost?.kind).toBe('best')
    expect(d.fetchBoard).not.toHaveBeenCalled()
  })

  it('a run from a board: that run, or none, never another ghost', async () => {
    expect((await findGhost({ runId: 'r9' }, w, await deps())).ghost).toMatchObject({ kind: 'run', who: 'ada_l' })
    const failing = await deps({ fetchReplay: async () => Promise.reject(new Error('404')) })
    expect(await findGhost({ runId: 'r9' }, w, failing)).toEqual({ ghost: null, note: 'That run can’t be raced here' })
  })

  it('a log from a newer engine than this page knows isn’t raced', async () => {
    const d = await deps({ fetchReplay: async (id: string) => ({ ...replayOf(id, encodeLog(fast.log)), engine: ENGINE_VERSION + 1 }) })
    expect((await findGhost('leader', w, d)).note).toBe('The leader’s run can’t be raced · racing your best')
  })
})

describe('the shortcut’s order', () => {
  it('goes off, your best, the leader, and round again; without a leaderboard it skips the leader', async () => {
    const { nextGhost } = await import('./ghostChoice')
    expect(['off', 'best', 'leader'].map((c) => nextGhost(c as 'off', true))).toEqual(['best', 'leader', 'off'])
    expect(nextGhost('off', false)).toBe('best')
    expect(nextGhost('best', false)).toBe('off')
    expect(nextGhost('leader', false)).toBe('off')
  })
})

describe('the race, in words', () => {
  it('says who won and by how much', async () => {
    const { raceText } = await import('./ghostChoice')
    expect(raceText({ kind: 'best', who: 'your best', won: true, seconds: 2.4 })).toBe('You beat your best by 2.4 s')
    expect(raceText({ kind: 'best', who: 'your best', won: false, seconds: 1 })).toBe('Your best was 1.0 s faster')
    expect(raceText({ kind: 'leader', who: 'ada_l', won: false, seconds: 9.1 })).toBe('ada_l finished 9.1 s ahead')
    expect(raceText({ kind: 'run', who: 'ada_l', won: true, seconds: 0.3 })).toBe('You beat ada_l by 0.3 s')
    expect(raceText({ kind: 'leader', who: 'ada_l', won: true, seconds: 0 })).toBe('Dead heat with ada_l')
  })
})
