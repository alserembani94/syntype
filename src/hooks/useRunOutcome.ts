/**
 * What a finished run leads to: it's recorded in local history (with its
 * keystroke log) and sent on to the leaderboard, measured against the
 * player's best for its language, length and aids (src/lib/bests.ts), and
 * greeted by the status-bar cat: a dash when it beats the player's usual
 * speed, sparkles for a personal best.
 *
 * The best and the usual speed are read from history when the run starts (and
 * again on returning to the typing view, after a clear or an import), so the
 * results screen has them the moment the run ends. That read happens once per
 * run, never per keystroke, and only re-renders the app when its answer
 * changes; the memoised header and settings row don't render for it.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Language, SnippetLength } from '../languages/types'
import { bestSource, type Before } from '../lib/bests'
import type { History } from '../lib/history'
import type { TypingAids } from '../lib/runcore'
import { recordRun, type RacedGhost, type RunRecord } from '../lib/runlog'
import { MIN_ACCURACY_FOR_BEST, type Result } from '../lib/stats'
import type { TestState } from '../lib/typing'
import type { Cheer } from '../components/Cat'

interface Options {
  state: TestState
  /** The finished run's result; null until it finishes. */
  result: Result | null
  language: Language
  length: SnippetLength
  aids: TypingAids
  history: Promise<History | null>
  /**
   * The typing view is showing with nothing over it that can change history: the best is read
   * again when this turns back on (after My runs, Settings or the account dialogs).
   */
  active: boolean
  /** Called once the run is recorded (and saved, where history is kept): sends it to the leaderboard. */
  onRecorded: (runId: number, record: RunRecord) => void
  /** The ghost the finished run raced, and how it went: kept with the run on this device only. */
  raced?: RacedGhost | null
}

export function useRunOutcome({ state, result, language, length, aids, history, active, onRecorded, raced = null }: Options) {
  const { phase, runId } = state
  const of = useMemo(() => ({ language: language.id, length, aids }), [language.id, length, aids])

  // The language's runs, read once and kept up to date (src/lib/bests.ts). Leaving the typing
  // view drops them, so a clear or an import in Settings or My runs is read on coming back.
  const [source] = useState(() => bestSource(history))
  useEffect(() => {
    if (!active) source.forget()
  }, [active, source])
  // The last run recorded: its best was read before it, and stays as it was.
  const recorded = useRef(-1)
  const [before, setBefore] = useState<{ runId: number } & Before>()
  useEffect(() => {
    if (!active || recorded.current === runId) return
    let live = true
    // before() reads bests from history, and answers "no best" when it can't.
    void source.before(of).then((b) => {
      if (live) setBefore((now) => (now?.runId === runId && now.best === b.best && now.usual === b.usual ? now : { runId, ...b }))
    })
    return () => {
      live = false
    }
  }, [source, of, runId, active])

  // Every finished run goes into local history once; where the browser won't keep it, a
  // new best goes into the fallback map instead.
  useEffect(() => {
    if (phase !== 'done' || recorded.current === runId) return
    recorded.current = runId
    // recordRun needs crypto.subtle (the snippet's fingerprint): on an insecure page it rejects,
    // and the run, and so its best, isn't recorded.
    source
      .save(recordRun(language, state, aids).then((record) => (raced ? { ...record, ghost: raced } : record)))
      .then((record) => onRecorded(runId, record))
      .catch((err) => console.warn('This run could not be saved to local history:', err))
  }, [phase, runId, state, language, aids, source, onRecorded, raced])

  const known = before?.runId === runId ? before : null
  const isBest = !!result && !!known && result.wpm > known.best && result.accuracy >= MIN_ACCURACY_FOR_BEST
  /** The best for this run's settings, this run included; undefined while it's read. */
  const best = isBest ? result.wpm : known?.best
  const cheer: Cheer | null =
    phase !== 'done' || !result || !known ? null : known.usual !== null && result.wpm > known.usual ? (isBest ? 'fastBest' : 'fast') : isBest ? 'best' : 'done'

  return { isBest, best, cheer }
}
