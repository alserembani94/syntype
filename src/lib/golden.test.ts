/**
 * Golden logs: runs recorded through the real reducer, frozen with the run and
 * result each replays to (golden-logs.json). Every kept log, on the device and
 * on the server, is replayed with the behaviour of the engine version it was
 * typed with (ENGINE_VERSION in runcore.ts). So a change that makes any of
 * these replay differently must bump ENGINE_VERSION and keep the old
 * behaviour for the old versions; then record a log for the new version too.
 *
 * Each fixture carries its own text and rules (pairs, word characters), so
 * editing a snippet or a language's rules never changes them: only the engine can.
 */
import { describe, expect, it } from 'vitest'
import golden from './golden-logs.json'
import { ENGINE_VERSION, isEngineVersion, replayLog, resultOf, type LogEntry, type TypingAids } from './runcore'
import { rulesOf, type CompactPairs } from './snippetfiles'
import type { SnippetLength } from '../languages/types'

interface Golden {
  name: string
  about: string
  engine: number
  snippet: { name: string; code: string; length: SnippetLength }
  rules: { pairs: CompactPairs; wordChar: string }
  aids: TypingAids
  log: LogEntry[]
  expected: {
    result: unknown
    pos: number
    keystrokes: number
    correctKeystrokes: number
    completions: number
    states: string
    typed: (string | null)[]
    completed: string
    missed: Record<string, number>
  }
}

const FIXTURES = golden as unknown as Golden[]
const CODES: Record<string, string> = { ok: 'o', bad: 'x', auto: 'a', pending: 'p', skipped: 's' }

const replayed = (g: Golden, engine = g.engine) => {
  const s = replayLog(g.snippet, g.aids, rulesOf({ code: g.snippet.code, ...g.rules }, g.aids.autoClose), g.log, engine)
  return {
    result: JSON.parse(JSON.stringify(resultOf(s))) as unknown,
    pos: s.run.pos,
    keystrokes: s.run.keystrokes,
    correctKeystrokes: s.run.correctKeystrokes,
    completions: s.run.completions,
    states: s.run.states.map((x) => (x ? CODES[x] : '.')).join(''),
    typed: s.run.typed.map((c) => c ?? null),
    completed: s.run.completed.map((c) => (c ? 1 : 0)).join(''),
    missed: s.run.missed,
  }
}

describe('golden logs', () => {
  it('cover every engine version, word deletes, suggestions, auto-close moves and pauses', () => {
    for (let v = 1; v <= ENGINE_VERSION; v++)
      expect(
        FIXTURES.some((g) => g.engine === v),
        `a golden log of engine version ${v}`,
      ).toBe(true)
    expect(FIXTURES.every((g) => isEngineVersion(g.engine))).toBe(true)
    const entries = FIXTURES.flatMap((g) => g.log)
    for (const code of ['k', 'a', 'm', 'p', 'r', 't'])
      expect(
        entries.some((e) => e[0] === code),
        code,
      ).toBe(true)
    expect(entries.some((e) => e[0] === 'b' && e[1] === 1)).toBe(true)
    expect(entries.some((e) => e[0] === 'b' && e[1] === 0)).toBe(true)
  })

  it.each(FIXTURES.map((g) => [`${g.name} (engine ${g.engine})`, g] as const))('%s replays to exactly its recorded run and result', (_, g) => {
    expect(replayed(g)).toEqual(g.expected)
  })

  it('a log replays only with its own engine version: Swift’s @ in a word delete', () => {
    const v2 = FIXTURES.find((g) => g.name === 'actor.swift' && g.engine === 2)!
    // Version 1 left the @ behind, so the retyped @MainActor comes out one character off.
    expect(replayed(v2, 1).states).not.toEqual(v2.expected.states)
  })
})
