/**
 * Checks a submitted run (docs/leaderboard.md, "Submitting a run"): replays its
 * log through the game's own reducer (src/lib/typing.ts, keystrokes only, no
 * suggestion engine) against the snippet's exact text, and looks for typing no
 * person could do. Pure, so the tests can run it on every snippet.
 */
import { replayLog, resultOf, type LogEntry, type TypingAids } from '../../src/lib/runcore'
import { MIN_ACCURACY_FOR_BEST } from '../../src/lib/stats'
import type { LoggedAction, TestState } from '../../src/lib/typing'
import { rulesOf, type SnippetFile } from '../../src/lib/snippetfiles'

/** The result a run claims (from the game's RunRecord). */
export interface Claim {
  wpm: number
  rawWpm: number
  accuracy: number
  seconds: number
}

export interface Checked {
  wpm: number
  rawWpm: number
  accuracy: number
  seconds: number
  /** Wall time from the first key to the last, pauses included, in ms. */
  durationMs: number
}

export type Rejection = 'invalid-log' | 'too-long' | 'not-finished' | 'skipped-text' | 'impossible-suggestion' | 'result-mismatch' | 'low-accuracy' | 'too-fast' | 'too-even'

export const REJECTIONS: Record<Rejection, string> = {
  'invalid-log': 'The run’s keystroke log isn’t valid.',
  'too-long': 'The run is too long to check.',
  'not-finished': 'The keystrokes don’t finish the snippet.',
  'skipped-text': 'The keystrokes skip part of the snippet.',
  'impossible-suggestion': 'The run accepts a suggestion the game couldn’t have offered.',
  'result-mismatch': 'The result doesn’t match the keystrokes.',
  'low-accuracy': `Runs under ${MIN_ACCURACY_FOR_BEST}% accuracy don’t count.`,
  'too-fast': 'Some of the typing is faster than a person can type.',
  'too-even': 'The typing rhythm is too even to be a person’s.',
}

/** Limits that keep a replay within the Worker's CPU budget. */
const MAX_RUN_MINUTES = 30
const maxEntries = (code: string) => 4 * code.length + 200 + MAX_RUN_MINUTES * 60

/** Keys closer together than this, many in a row, aren't typed by hand. */
const FAST_GAP_MS = 15
const FAST_RUN = 10
/**
 * The fastest typing accepted: over any window of keys, and for the whole run's WPM, however
 * few keys it took (a short run never fills a window). The fair-play page promises it ("about
 * 250 WPM"). WPM counts only characters typed, so suggestions and auto-inserted text can't
 * lift a run past it. The game's typist (70-110 ms a key) scores about 110-165.
 */
export const MAX_SUSTAINED_WPM = 250
const SUSTAINED_WINDOW = 100
const MIN_SUSTAINED_WINDOW = 50
/** Gaps vary from key to key; machine rhythm barely does. */
const MIN_RHYTHM_VARIATION = 0.08
const MIN_KEYS_FOR_RHYTHM = 40

const TYPED = /^[\x20-\x7e\n\t]$/
const MOVES = ['right', 'end', 'down']
const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 3_600_000

/** A log's shape: entries the game writes, and nothing else. */
function validLog(log: unknown, aids: TypingAids): log is LogEntry[] {
  if (!Array.isArray(log) || log.length === 0) return false
  return log.every((e) => {
    if (!Array.isArray(e)) return false
    switch (e[0]) {
      case 'k':
        return e.length === 3 && typeof e[1] === 'string' && TYPED.test(e[1]) && isCount(e[2])
      case 'b':
        return e.length === 3 && (e[1] === 0 || e[1] === 1) && isCount(e[2])
      case 'm':
        return e.length === 3 && MOVES.includes(e[1]) && isCount(e[2])
      case 'a':
        // An accepted suggestion: a word, and only with autocomplete on.
        return aids.autocomplete && e.length === 4 && isCount(e[1]) && typeof e[2] === 'string' && e[2].length > 0 && e[2].length <= 80 && !/[\n\r]/.test(e[2]) && isCount(e[3])
      case 'p':
      case 'r':
      case 't':
        return e.length === 2 && isCount(e[1])
      default:
        return false
    }
  })
}

/** When each typed key landed (ms from the start), split where the run was paused. */
function keyTimes(log: LogEntry[]): number[][] {
  const stretches: number[][] = [[]]
  let now = 0
  for (const e of log) {
    now += e[e.length - 1] as number
    if (e[0] === 'k') stretches[stretches.length - 1].push(now)
    else if (e[0] === 'p') stretches.push([])
  }
  return stretches.filter((s) => s.length > 1)
}

/** Typing no person could do: long bursts of near-simultaneous keys, or a sustained speed beyond the best typists. */
export function humanProblem(log: LogEntry[]): Rejection | null {
  const stretches = keyTimes(log)
  const gaps: number[] = []
  for (const times of stretches) {
    let fast = 0
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1]
      fast = gap < FAST_GAP_MS ? fast + 1 : 0
      if (fast >= FAST_RUN) return 'too-fast'
      if (gap < 1000) gaps.push(gap)
    }
    // Sustained speed: the fastest window of keys, in WPM (5 keys a word).
    const window = Math.min(SUSTAINED_WINDOW, times.length)
    if (window >= MIN_SUSTAINED_WINDOW) {
      for (let i = window - 1; i < times.length; i++) {
        const ms = times[i] - times[i - window + 1]
        if ((window - 1) / 5 / (ms / 60_000) > MAX_SUSTAINED_WPM) return 'too-fast'
      }
    }
  }
  if (gaps.length >= MIN_KEYS_FOR_RHYTHM) {
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
    const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length)
    if (mean > 0 && sd / mean < MIN_RHYTHM_VARIATION) return 'too-even'
  }
  return null
}

/**
 * Whether an accepted suggestion's text is one the game could offer in a language without a
 * completion service: one word of the language's word characters, as the snippet's words and
 * vocabulary packs give, words with dashes (YAML's `runs-on`) included. Every snippet played
 * with suggestions accepted inserts nothing else (honest runs of all of them pass in
 * runcheck.test.ts). The rest of a line, with its spaces, brackets and operators, isn't one.
 * The `#` and `@` prefixes and `.`/`/` joins are what TypeScript's service names (`#items`,
 * `@playwright/test`), kept so a word rule never refuses them.
 */
export function possibleSuggestion(text: string, wordChar: string): boolean {
  // One pass over the characters, never a pattern like ^W+([-./]W+)*$: where the word characters
  // include a joiner (COBOL's -, Assembly's .), that backtracks for minutes on a crafted 80
  // characters. Same language: words joined by single - . or /, an optional # or @ first (which
  // may itself be a word character, as @ is in Swift).
  const isWord = new RegExp(`^(?:${wordChar})$`)
  const joined = (body: string) => {
    let previousJoiner = true // so a joiner can't come first
    for (const ch of body) {
      if (isWord.test(ch)) previousJoiner = false
      else if ((ch === '-' || ch === '.' || ch === '/') && !previousJoiner) previousJoiner = true
      else return false
    }
    return body.length > 0 && !previousJoiner
  }
  return joined(text) || ((text.startsWith('#') || text.startsWith('@')) && joined(text.slice(1)))
}

const close = (a: number, b: number, by: number) => typeof b === 'number' && Number.isFinite(b) && Math.abs(a - b) <= by

/**
 * Replays and checks a run: its numbers as the server worked them out, or why
 * it's rejected. `engine` is the engine version the game typed it with
 * (runcore.ts, ENGINE_VERSION), already checked to be one this code knows.
 */
export function checkRun(snippet: SnippetFile, aids: TypingAids, log: unknown, claim: Claim, engine: number): { ok: true; run: Checked } | { ok: false; reason: Rejection } {
  if (!validLog(log, aids)) return { ok: false, reason: 'invalid-log' }
  if (log.length > maxEntries(snippet.code)) return { ok: false, reason: 'too-long' }
  const durationMs = log.reduce((t, e) => t + (e[e.length - 1] as number), 0)
  if (durationMs > MAX_RUN_MINUTES * 60_000) return { ok: false, reason: 'too-long' }

  // Only where suggestions come from a closed vocabulary. A completion service's names are open
  // (`"GET"` for a literal type, a quoted key with a space), so its languages skip the shape
  // check; the 250 WPM cap bounds what accepted text could gain them, since only typed
  // characters count.
  if (!snippet.service && log.some((e) => e[0] === 'a' && !possibleSuggestion(e[2], snippet.wordChar))) return { ok: false, reason: 'impossible-suggestion' }

  // An accepted suggestion replaces the word being typed, which starts at or before the caret.
  // The engine would move the caret to a later start, skipping everything between, so a short
  // honest stretch and one insert at the end would finish the snippet.
  const startsAhead = (a: LoggedAction, s: TestState) => a.type === 'insert' && a.start > s.run.pos
  const state = replayLog({ name: snippet.name, code: snippet.code, length: snippet.length }, aids, rulesOf(snippet, aids.autoClose), log, engine, (a, s) => !startsAhead(a, s))
  if (!state) return { ok: false, reason: 'skipped-text' }
  if (state.phase !== 'done') return { ok: false, reason: 'not-finished' }
  const r = resultOf(state)
  if (!close(r.wpm, claim.wpm, 1) || !close(r.rawWpm, claim.rawWpm, 1) || !close(r.accuracy, claim.accuracy, 1) || !close(r.seconds, claim.seconds, 1)) {
    return { ok: false, reason: 'result-mismatch' }
  }
  if (r.accuracy < MIN_ACCURACY_FOR_BEST) return { ok: false, reason: 'low-accuracy' }
  if (r.wpm > MAX_SUSTAINED_WPM) return { ok: false, reason: 'too-fast' }
  const human = humanProblem(log)
  if (human) return { ok: false, reason: human }
  return { ok: true, run: { wpm: r.wpm, rawWpm: r.rawWpm, accuracy: r.accuracy, seconds: r.seconds, durationMs } }
}
