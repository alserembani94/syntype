/**
 * The ghost race on the typing screen (docs/rounds/2026-12-02-ghost.md), in one place
 * so App only wires it up: what's wanted (the `ghost` setting, or one board run being
 * raced), locked once typing starts; the ghost found for it (useGhost), held from the
 * first key so a late one is never raced; how the race went; and the editor's ghost
 * layer. The decisions are plain functions in src/lib/ghostRace.ts, tested there.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { GhostSlot } from '../components/GhostSlot'
import type { Language } from '../languages/types'
import type { History } from '../lib/history'
import { lineTable, raceResult, type PlayerClock } from '../lib/ghost'
import { nextGhost, raceText, type GhostChoice } from '../lib/ghostChoice'
import { holdGhost, lockWanted, wantedOf } from '../lib/ghostRace'
import type { TypingAids } from '../lib/runcore'
import type { RacedGhost } from '../lib/runlog'
import { useSetting } from '../lib/settings'
import type { Result } from '../lib/stats'
import type { TestState } from '../lib/typing'
import { useGhost, type GhostState } from './useGhost'

interface Options {
  state: TestState
  /** The finished run's result; null until it finishes. */
  result: Result | null
  language: Language
  aids: TypingAids
  history: Promise<History | null>
  /** There's a leaderboard to ask (not in the game artifact). */
  online: boolean
  /** The smooth caret's setting: the ghost glides with it. */
  smoothCaret: boolean
}

export interface GhostRace {
  choice: GhostChoice
  /** A new choice (status bar, Settings): it also ends racing a board run. */
  choose: (c: GhostChoice) => void
  /** The next choice, for Ctrl/⌘+K, then G. */
  cycle: () => void
  /** The board run being raced ("race this run"), kept by a retry and ended by the next snippet: App's start() sets it. */
  raceRun: string | null
  setRaceRun: (runId: string | null) => void
  /** This run races a board run rather than the choice. */
  racingRun: boolean
  /** What the status bar shows: the ghost raced (held from the first key), or why there's none. */
  status: GhostState
  /** How the race went, once the run is done; kept with the run on this device only. */
  raced: RacedGhost | null
  /** For CodeView's `ghost` slot; undefined without a ghost. */
  renderGhost: ((code: RefObject<HTMLPreElement | null>, scroller: RefObject<HTMLDivElement | null>) => React.ReactNode) | undefined
  /** The status bar's gap text, written by the ghost layer each frame. */
  gapRef: RefObject<HTMLSpanElement | null>
  /** A run was saved: the next run's ghost is looked for again (a new best). */
  onSaved: () => void
  /**
   * A status region the typing screen keeps mounted across runs: the race's result is written into it
   * when the run ends, so it's announced (a region that arrives already holding its words often isn't).
   */
  announceRef: RefObject<HTMLSpanElement | null>
}

export function useGhostRace({ state, result, language, aids, history, online, smoothCaret }: Options): GhostRace {
  const { run, phase, snippet } = state
  const [choice, setChoice] = useSetting('ghost')
  const [raceRun, setRaceRun] = useState<string | null>(null)
  const [saved, setSaved] = useState(0)

  // Adjusted while rendering (React's pattern for state that follows other state), not in effects.
  const [locked, setLocked] = useState(() => lockWanted(null, phase, wantedOf(choice, raceRun), saved))
  const lockedNow = lockWanted(locked, phase, wantedOf(choice, raceRun), saved)
  if (lockedNow !== locked) setLocked(lockedNow)
  const found = useGhost(lockedNow.wanted, language, snippet, aids, history, online, lockedNow.saved)
  const [held, setHeld] = useState(() => holdGhost(null, phase, found.ghost))
  const heldNow = holdGhost(held, phase, found.ghost)
  if (heldNow !== held) setHeld(heldNow)
  const ghost = heldNow.ghost

  const raced = useMemo<RacedGhost | null>(
    () => (result && ghost ? { kind: ghost.kind, who: ghost.who, wpm: ghost.wpm, ...raceResult(ghost.track, result.seconds * 1000) } : null),
    [result, ghost],
  )

  // Where the player is, for the ghost's animation frames: kept current here, read there, so
  // the ghost never makes anything render (docs/performance.md).
  const player = useRef<PlayerClock>({ pos: 0, phase: 'ready', startedAt: 0, pausedAt: 0, pausedMs: 0 })
  useLayoutEffect(() => {
    player.current = { pos: run.pos, phase, startedAt: state.startedAt, pausedAt: state.pausedAt, pausedMs: state.pausedMs }
  })
  const gapRef = useRef<HTMLSpanElement>(null)
  const lines = useMemo(() => lineTable(snippet.code), [snippet.code])
  const track = ghost?.track ?? null
  const running = phase === 'running'
  // Stable while the ghost, the caret setting and running stay the same, so the memoised CodeView
  // renders for it only when a run starts or ends.
  const renderGhost = useMemo(
    () =>
      track
        ? (code: RefObject<HTMLPreElement | null>, scroller: RefObject<HTMLDivElement | null>) => (
            <GhostSlot track={track} lines={lines} running={running} codeRef={code} scrollerRef={scroller} player={player} gapRef={gapRef} glide={smoothCaret} />
          )
        : undefined,
    [track, lines, running, smoothCaret],
  )

  const choose = useCallback(
    (c: GhostChoice) => {
      setRaceRun(null)
      setChoice(c)
    },
    [setChoice],
  )
  const cycle = useCallback(() => choose(nextGhost(choice, online)), [choose, choice, online])
  const onSaved = useCallback(() => setSaved((n) => n + 1), [])
  const announceRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (announceRef.current) announceRef.current.textContent = raced ? raceText(raced) : ''
  }, [raced])

  return {
    choice,
    choose,
    cycle,
    raceRun,
    setRaceRun,
    racingRun: typeof lockedNow.wanted === 'object',
    status: { ...found, ghost },
    raced,
    renderGhost,
    gapRef,
    onSaved,
    announceRef,
  }
}
