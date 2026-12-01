/**
 * Property tests (fast-check) for the typing engine and run logs: random
 * keystroke sequences on real snippets, random logs of the shape the server
 * accepts, and honest runs with random aids and typists. The example tests
 * (runlog.test.ts, runcheck.test.ts) play each snippet one way; these try
 * the paths no one thought to write down.
 *
 * Seeded, so every run tries the same cases and a failure reproduces; a
 * failure prints its shrunk counterexample. Kept to a few seconds in all, so
 * they run with every `npm test`.
 */
import fc from 'fast-check'
import { beforeAll, describe, expect, it } from 'vitest'
import { checkRun, type Claim } from '../../worker/lib/runcheck'
import { LANGUAGES } from '../languages'
import type { Language, Snippet } from '../languages/types'
import { honestRun } from '../test/harness'
import { isFinished, type Move } from './engine'
import { decodeLog, encodeLog, engineOptions, ENGINE_VERSION, LEGACY_ENGINE, replayLog, resultOf, type LogEntry, type TypingAids } from './runcore'
import { snippetRules } from './runlog'
import { snippetFiles, type SnippetFile } from './snippetfiles'
import { init, reducer, type Action, type LoggedAction, type TestState } from './typing'

const SEED = 20261201
const runs = (numRuns: number) => ({ seed: SEED, numRuns })

/** Every snippet but the extended ones, which only make a case slower, not different. Printed by name in a counterexample. */
const SNIPPETS = LANGUAGES.flatMap((lang) => lang.snippets.filter((s) => s.length !== 'extended').map((s) => ({ lang, s, [fc.toStringMethod]: () => `${lang.id}/${s.name}` })))
const snippetArb = fc.constantFrom(...SNIPPETS)
const aidsArb = fc.record({ autoIndent: fc.boolean(), autoClose: fc.boolean(), autocomplete: fc.boolean() })
const MOVES: Move[] = ['right', 'end', 'down']
/** Printable ASCII, newline and tab: every character a log may hold (runcheck.ts, TYPED). */
const TYPED = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), '\n', '\t']

/** An insert goes back `back` characters from the caret, as an accepted suggestion replaces the word being typed. */
type Step =
  | { type: 'key'; ch: string }
  | { type: 'back'; word: boolean }
  | { type: 'move'; dir: Move }
  | { type: 'insert'; back: number; text: string }
  | { type: 'pause' | 'resume' | 'tick' }

/** What a player might do on this snippet: mostly its own characters, sometimes anything else. */
const stepArb = (code: string): fc.Arbitrary<Step> => {
  const own = [...new Set(code)]
  const ch = fc.oneof({ arbitrary: fc.constantFrom(...own), weight: 6 }, { arbitrary: fc.constantFrom(...TYPED), weight: 1 })
  const word = fc.string({ unit: fc.constantFrom(...own.filter((c) => c !== '\n')), minLength: 1, maxLength: 12 })
  return fc.oneof(
    { arbitrary: fc.record({ type: fc.constant('key' as const), ch }), weight: 12 },
    { arbitrary: fc.record({ type: fc.constant('back' as const), word: fc.boolean() }), weight: 3 },
    { arbitrary: fc.record({ type: fc.constant('move' as const), dir: fc.constantFrom(...MOVES) }), weight: 1 },
    { arbitrary: fc.record({ type: fc.constant('insert' as const), back: fc.nat({ max: 12 }), text: word }), weight: 1 },
    { arbitrary: fc.record({ type: fc.constantFrom('pause' as const, 'resume' as const, 'tick' as const) }), weight: 1 },
  )
}

/** A snippet, its aids, and a timed sequence of what the player did. */
const sessionArb = snippetArb.chain(({ lang, s }) =>
  fc.record({
    lang: fc.constant(lang),
    s: fc.constant(s),
    aids: aidsArb,
    steps: fc.array(fc.tuple(stepArb(s.code), fc.integer({ min: 0, max: 1500 })), { maxLength: 150 }),
  }),
)

/** The engine as the game plays it, minus suggestions (an accepted one arrives as an insert). */
function play(lang: Language, s: Snippet, aids: TypingAids, steps: [Step, number][], inPlace = false): TestState {
  let state = init(s, { ...engineOptions(aids, snippetRules(lang, s.code, aids.autoClose), ENGINE_VERSION), suggest: null, inPlace }, 1)
  let now = 1000
  for (const [step, gap] of steps) {
    now += gap
    const action: Action = step.type === 'insert' ? { type: 'insert', start: Math.max(0, state.run.pos - step.back), text: step.text, now } : { ...step, now }
    state = reducer(state, action)
  }
  return state
}

describe('the typing engine', () => {
  it('takes any sequence of keys, backspaces, moves, inserts and pauses without throwing, and stays consistent', () => {
    fc.assert(
      fc.property(sessionArb, ({ lang, s, aids, steps }) => {
        const { run, phase } = play(lang, s, aids, steps)
        expect(run.pos).toBeGreaterThanOrEqual(0)
        expect(run.pos).toBeLessThanOrEqual(run.chars.length)
        expect(run.chars.join('')).toBe(s.code)
        expect(run.correctKeystrokes).toBeLessThanOrEqual(run.keystrokes)
        expect(phase === 'done').toBe(isFinished(run))
      }),
      runs(300),
    )
  })
})

describe('run logs', () => {
  it('replaying any recorded log rebuilds the run and its result exactly', () => {
    fc.assert(
      fc.property(sessionArb, ({ lang, s, aids, steps }) => {
        const original = play(lang, s, aids, steps)
        const replayed = replayLog(s, aids, snippetRules(lang, s.code, aids.autoClose), encodeLog(original.log), ENGINE_VERSION)
        expect(replayed.phase).toBe(original.phase)
        expect(replayed.run.typed).toEqual(original.run.typed)
        expect(replayed.run.states).toEqual(original.run.states)
        expect(replayed.run.pos).toBe(original.run.pos)
        expect(replayed.run.keystrokes).toBe(original.run.keystrokes)
        expect(replayed.run.correctKeystrokes).toBe(original.run.correctKeystrokes)
        expect(replayed.samples.length).toBe(original.samples.length)
        expect(encodeLog(replayed.log)).toEqual(encodeLog(original.log))
        // Unfinished runs have no result to compare; finished ones match to the millisecond.
        const result = (state: TestState) => (state.phase === 'done' ? resultOf(state) : null)
        const [a, b] = [result(replayed), result(original)]
        expect(a && { ...a, wpm: a.wpm.toFixed(6), seconds: a.seconds.toFixed(3) }).toEqual(b && { ...b, wpm: b.wpm.toFixed(6), seconds: b.seconds.toFixed(3) })
      }),
      runs(300),
    )
  })

  /** A log entry of the shape the server accepts (runcheck.ts, validLog). */
  const entryArb: fc.Arbitrary<LogEntry> = fc.oneof(
    fc.tuple(fc.constant('k' as const), fc.constantFrom(...TYPED), fc.nat({ max: 5000 })),
    fc.tuple(fc.constant('b' as const), fc.constantFrom(0 as const, 1 as const), fc.nat({ max: 5000 })),
    fc.tuple(fc.constant('m' as const), fc.constantFrom(...MOVES), fc.nat({ max: 5000 })),
    fc.tuple(
      fc.constant('a' as const),
      fc.nat({ max: 3000 }),
      fc.string({ unit: fc.constantFrom(...TYPED.filter((c) => c !== '\n')), minLength: 1, maxLength: 80 }),
      fc.nat({ max: 5000 }),
    ),
    fc.tuple(fc.constantFrom('p' as const, 'r' as const, 't' as const), fc.nat({ max: 5000 })),
  )

  it('encodeLog undoes decodeLog for any log that starts at zero', () => {
    const logArb = fc.array(entryArb, { maxLength: 60 }).map((log) => log.map((e, i) => (i === 0 ? ([...e.slice(0, -1), 0] as LogEntry) : e)))
    fc.assert(
      fc.property(logArb, (log) => {
        expect(encodeLog(decodeLog(log))).toEqual(log)
      }),
      runs(500),
    )
  })

  it('decodeLog undoes encodeLog to within half a millisecond, however long the run', () => {
    const actionsArb = fc.array(fc.tuple(entryArb, fc.double({ min: 0, max: 2000, noNaN: true })), { maxLength: 200 }).map((pairs) => {
      let now = 12_345.678
      return pairs.map(([e, gap]) => ({ ...decodeLog([e])[0], now: (now += gap) }) as LoggedAction)
    })
    fc.assert(
      fc.property(actionsArb, (actions) => {
        const back = decodeLog(encodeLog(actions))
        const untimed = (list: LoggedAction[]) => list.map((a) => ({ ...a, now: 0 }))
        expect(untimed(back)).toEqual(untimed(actions))
        const off = back.map((a, i) => Math.abs(a.now - (actions[i].now - actions[0].now)))
        expect(Math.max(0, ...off)).toBeLessThanOrEqual(0.5)
      }),
      runs(500),
    )
  })

  it('replays any log the server would accept without throwing, with either engine', () => {
    fc.assert(
      fc.property(snippetArb, aidsArb, fc.constantFrom(LEGACY_ENGINE, ENGINE_VERSION), fc.array(entryArb, { maxLength: 200 }), ({ lang, s }, aids, engine, log) => {
        expect(() => replayLog(s, aids, snippetRules(lang, s.code, aids.autoClose), log, engine)).not.toThrow()
      }),
      runs(300),
    )
  })

  // Found by the property above, shrunk to this. The game only inserts at the start of the word
  // being typed, so honest logs never do it; a forged log can, and the server replays it. Fixing
  // it changes how such logs replay, so it needs an engine version bump (docs/backlog.md).
  it.fails('known bug: an insert that starts past the caret jumps the caret there, even past the snippet', () => {
    const s = SNIPPETS[0].s
    const state = replayLog(
      s,
      { autoIndent: false, autoClose: false, autocomplete: true },
      snippetRules(SNIPPETS[0].lang, s.code, false),
      [
        ['k', s.code[0], 0],
        ['a', s.code.length + 1, 'x', 100],
      ],
      ENGINE_VERSION,
    )
    expect(state.run.pos).toBeLessThanOrEqual(s.code.length)
  })
})

describe("the server's check", () => {
  let files: Map<string, SnippetFile>
  beforeAll(async () => {
    files = new Map((await snippetFiles(LANGUAGES)).map((f) => [`${f.language}/${f.name}`, f]))
  })

  it('passes an honest run of any snippet, with any aids and any typist', () => {
    fc.assert(
      fc.property(snippetArb, aidsArb, fc.nat(), ({ lang, s }, aids, seed) => {
        const { log, result } = honestRun(lang, s, aids, { seed })
        expect(checkRun(files.get(`${lang.id}/${s.name}`)!, aids, log, result as Claim, ENGINE_VERSION)).toMatchObject({ ok: true })
      }),
      runs(60),
    )
  })
})
