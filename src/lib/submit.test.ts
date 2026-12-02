import { afterEach, expect, it, vi } from 'vitest'
import type { RunRecord } from './runlog'
import { submitRun } from './submit'

afterEach(() => vi.unstubAllGlobals())

it('never sends the ghost a run raced: it stays on this device', async () => {
  const fetch = vi.fn(
    async () => new Response(JSON.stringify({ runId: 'r1', rank: 3, best: true, bestForAids: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fetch)
  const record: RunRecord = {
    id: 'local-1',
    language: 'python',
    snippet: 'clamp.py',
    fingerprint: 'f'.repeat(64),
    length: 'short',
    aids: { autoIndent: true, autoClose: true, autocomplete: false },
    wpm: 60,
    rawWpm: 62,
    accuracy: 97,
    consistency: 80,
    seconds: 12,
    finishedAt: '2026-12-02T00:00:00.000Z',
    engine: 2,
    log: [],
    ghost: { kind: 'leader', who: 'ada_l', wpm: 118, won: false, seconds: 9.1 },
  }
  expect((await submitRun(record, 'token', 'turnstile')).status).toBe('accepted')
  const sent = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
  expect(JSON.stringify(sent)).not.toContain('ada_l')
  expect(sent).not.toHaveProperty('ghost')
  expect(Object.keys(sent).sort()).toEqual(['aids', 'engine', 'log', 'result', 'token', 'turnstile'])
})
