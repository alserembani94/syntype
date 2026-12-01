/**
 * The parts of run logs that the server shares with the game: the log format,
 * encoding and decoding, and replaying a log into a run and its result.
 * Nothing here needs the language definitions (src/languages), so the Worker
 * can use it; src/lib/runlog.ts adds the rest.
 */
import { activeSeconds, init, reducer, type LoggedAction, type TestState } from './typing'
import { summarize, type Result } from './stats'
import { V1_WORD_CHAR, type Move, type RunOptions } from './engine'
import type { Pairs } from './pairs'
import type { Snippet } from '../languages/types'

/**
 * The version of the engine's behaviour a log was typed with, recorded with
 * every log (RunRecord, the export file, the run submission and the server's
 * `logs` table). A log only means something replayed with the behaviour it was
 * typed with, so a change that could make an existing log replay differently
 * (a rule about what a key does) bumps this, and keeps the old behaviour for
 * the old versions (engineOptions). The golden logs (src/lib/golden.test.ts)
 * fail on a behaviour change without a bump.
 *
 *   1  the first logs, until December 2026: Ctrl+Backspace deletes `[\w$]` in every language
 *   2  Ctrl+Backspace deletes the language's own word characters (Swift's `@`, COBOL's `-`)
 */
export const ENGINE_VERSION = 2

/** Logs from before versions were recorded (old local history, export files of version 1, older clients) are version 1. */
export const LEGACY_ENGINE = 1

export const isEngineVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= ENGINE_VERSION

/**
 * What a run needs from its snippet's language, beyond the text: worked out
 * from the language in the game (runlog.ts, snippetRules), and kept with the
 * snippet for the server (the snippet data files, and snippet_versions for
 * archived boards), so a replay never depends on today's language rules.
 */
export interface SnippetRules {
  /** computePairs for the snippet's language; needed when auto-close is on. */
  pairs?: Pairs
  /** The language's word characters (its suggestion config's `wordChar`), as a RegExp source. */
  wordChar: string
}

/**
 * One log entry: a code, its data, then the time in whole milliseconds since
 * the previous entry.
 *   ['k', ch, dt]           typed a character
 *   ['b', 0 | 1, dt]        backspace (1: a whole word)
 *   ['m', dir, dt]          moved past an auto-closed character (right, end, down)
 *   ['a', start, text, dt]  accepted a suggestion: text inserted from start
 *   ['p', dt] ['r', dt]     paused and resumed (the page lost or got focus)
 *   ['t', dt]               the once-a-second sample behind the chart and consistency
 */
export type LogEntry = ['k', string, number] | ['b', 0 | 1, number] | ['m', Move, number] | ['a', number, string, number] | ['p', number] | ['r', number] | ['t', number]

export interface TypingAids {
  autoIndent: boolean
  autoClose: boolean
  autocomplete: boolean
}

/**
 * Times are rounded once, relative to the first entry, and then turned into
 * gaps, so rounding never adds up along the log (under 1 ms off in total).
 */
export function encodeLog(actions: LoggedAction[]): LogEntry[] {
  if (!actions.length) return []
  const t0 = actions[0].now
  let prev = 0
  return actions.map((a) => {
    const at = Math.round(a.now - t0)
    const dt = at - prev
    prev = at
    switch (a.type) {
      case 'key':
        return ['k', a.ch, dt]
      case 'back':
        return ['b', a.word ? 1 : 0, dt]
      case 'move':
        return ['m', a.dir, dt]
      case 'insert':
        return ['a', a.start, a.text, dt]
      case 'pause':
        return ['p', dt]
      case 'resume':
        return ['r', dt]
      case 'tick':
        return ['t', dt]
    }
  })
}

export function decodeLog(log: LogEntry[]): LoggedAction[] {
  let now = 0
  return log.map((e): LoggedAction => {
    now += e[e.length - 1] as number
    switch (e[0]) {
      case 'k':
        return { type: 'key', ch: e[1], now }
      case 'b':
        return { type: 'back', word: e[1] === 1, now }
      case 'm':
        return { type: 'move', dir: e[1], now }
      case 'a':
        return { type: 'insert', start: e[1], text: e[2], now }
      case 'p':
        return { type: 'pause', now }
      case 'r':
        return { type: 'resume', now }
      case 't':
        return { type: 'tick', now }
    }
  })
}

/**
 * The engine's options for a run with these aids and rules, behaving as engine
 * `version` did: the game plays with ENGINE_VERSION, and a replay with the
 * version its log was typed with.
 */
export function engineOptions(aids: Pick<TypingAids, 'autoIndent' | 'autoClose'>, rules: SnippetRules, version: number): RunOptions {
  if (!isEngineVersion(version)) throw new Error(`Unknown engine version ${version}`)
  return {
    autoIndent: aids.autoIndent,
    autoClose: aids.autoClose,
    pairs: aids.autoClose ? rules.pairs : undefined,
    // Version 1 deleted the same word characters in every language.
    wordChar: version >= 2 ? new RegExp(rules.wordChar) : V1_WORD_CHAR,
  }
}

/** Looks at each action before a replay takes it, with the state so far; false stops the replay. */
export type ReplayGuard = (action: LoggedAction, state: TestState) => boolean

/**
 * The state a run's log leads to, typed into `snippet` with the given aids,
 * rules and no suggestions, with the behaviour of the engine version it was
 * typed with. With a guard (the server's check), null as soon as the guard
 * refuses an action; a guard only watches, so what the replay does is the same.
 */
export function replayLog(snippet: Snippet, aids: TypingAids, rules: SnippetRules, log: LogEntry[], version: number): TestState
export function replayLog(snippet: Snippet, aids: TypingAids, rules: SnippetRules, log: LogEntry[], version: number, guard: ReplayGuard): TestState | null
export function replayLog(snippet: Snippet, aids: TypingAids, rules: SnippetRules, log: LogEntry[], version: number, guard?: ReplayGuard): TestState | null {
  // Only the final state is read, so every step edits it in place (RunOptions.inPlace).
  const options = { ...engineOptions(aids, rules, version), suggest: null, inPlace: true }
  let s = init(snippet, options, 0)
  for (const a of decodeLog(log)) {
    if (guard && !guard(a, s)) return null
    s = reducer(s, a)
  }
  return s
}

/** A finished run's result, as the results screen shows it. */
export const resultOf = (s: TestState): Result => summarize(s.run, activeSeconds(s, s.finishedAt), s.samples, s.pausedMs / 1000)

/** SHA-256 of a snippet's code, as hex. */
export async function fingerprint(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
