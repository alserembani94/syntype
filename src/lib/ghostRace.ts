/**
 * The race's decisions, as plain functions (docs/rounds/2026-12-02-ghost.md, S11, S16),
 * so they're tested without React: what ghost is wanted, locked once typing starts; and
 * which ghost is raced, held from the first key to the results. useGhostRace applies them.
 */
import type { Ghost, GhostWanted } from './ghostSource'
import type { GhostChoice } from './ghostChoice'
import type { TypingAids } from './runcore'

type Phase = 'ready' | 'running' | 'done'

/** The ghost wanted: one board run being raced ("race this run"), or else the saved choice. */
export const wantedOf = (choice: GhostChoice, raceRun: string | null): GhostWanted => (raceRun ? { runId: raceRun } : choice)

export const sameWanted = (a: GhostWanted, b: GhostWanted) =>
  typeof a === 'object' || typeof b === 'object' ? typeof a === 'object' && typeof b === 'object' && a.runId === b.runId : a === b

/** What's asked for, as it was when the run started; `saved` counts saved runs, so a new best is looked for again. */
export interface Locked {
  wanted: GhostWanted
  saved: number
}

/**
 * The wanted ghost follows the choice and the saved runs only before a run: once typing starts,
 * the race is set until the next one. Returns `prev` itself when nothing changes.
 */
export function lockWanted(prev: Locked | null, phase: Phase, wanted: GhostWanted, saved: number): Locked {
  if (!prev) return { wanted, saved }
  if (phase !== 'ready' || (sameWanted(prev.wanted, wanted) && prev.saved === saved)) return prev
  return { wanted, saved }
}

/** The ghost raced, and the phase it was held in. */
export interface Held {
  phase: Phase
  ghost: Ghost | null
}

/**
 * Before a run, the ghost raced is whatever has been found. From the first key it's held: one
 * that arrives later (a slow leaderboard) isn't raced, and isn't on the results, so the results
 * and the run kept in history always name the race that was on screen. Returns `prev` itself
 * when nothing changes.
 */
export function holdGhost(prev: Held | null, phase: Phase, found: Ghost | null): Held {
  if (phase === 'ready') return prev?.phase === 'ready' && prev.ghost === found ? prev : { phase, ghost: found }
  if (!prev) return { phase, ghost: null }
  return prev.phase === phase ? prev : { phase, ghost: prev.ghost }
}

/**
 * The typing aids a snippet starts with (Atif, 2 December 2026: a raced run's aids are for the
 * race only). Aids given win (a race's, or one you switched); a retry of a race keeps the race's;
 * the first snippet after a race brings your own, saved aids back; otherwise they stay.
 */
export function aidsForStart(o: { given?: TypingAids; racingNow: boolean; racingNext: boolean; current: TypingAids; saved: TypingAids }): TypingAids {
  if (o.given) return o.given
  return o.racingNow && !o.racingNext ? o.saved : o.current
}
