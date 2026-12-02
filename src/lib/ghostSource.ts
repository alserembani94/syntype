/**
 * Which ghost to race on a snippet, and where it comes from (docs/rounds/2026-12-02-ghost.md,
 * S1–S4, S15–S18): your best on this snippet with the same typing aids, from this device's
 * history; or the leaderboard's #1 for this snippet and those aids, from the cached board and
 * replay routes; or one given run. A ghost that can't be had falls back, and says why: the
 * leader to your best, then to none; your best to none.
 */
import type { Language, Snippet } from '../languages/types'
import { aidsKey, aidsOf } from './aids'
import type { BoardReplay, BoardRow } from './apiTypes'
import type { History, StoredRun } from './history'
import { snippetKey } from './history'
import { buildReplay } from './replay'
import { fingerprint, isEngineVersion, LEGACY_ENGINE, type LogEntry, type TypingAids } from './runcore'
import { rulesOf } from './snippetfiles'
import { MIN_ACCURACY_FOR_BEST } from './stats'
import { ghostTrack, type GhostTrack } from './ghost'

/** The saved choice (the `ghost` setting). */
export type GhostChoice = 'off' | 'best' | 'leader'
export const GHOST_CHOICES: GhostChoice[] = ['off', 'best', 'leader']

/** What to race this time: the saved choice, or one run from a board ("race this run"). */
export type GhostWanted = GhostChoice | { runId: string }

export interface Ghost {
  kind: 'best' | 'leader' | 'run'
  /** Whose run, as the status bar and results name it: "your best", or the player's name. */
  who: string
  wpm: number
  track: GhostTrack
}

/** A ghost to race, or none; `note` says why it isn't the one asked for. */
export interface GhostFound {
  ghost: Ghost | null
  note: string | null
}

export interface GhostDeps {
  history: Promise<History | null>
  /** Whether there's a leaderboard to ask (not in the game artifact). */
  online: boolean
  fetchBoard: (fingerprint: string, aids: string) => Promise<{ rows: BoardRow[] }>
  fetchReplay: (runId: string) => Promise<BoardReplay>
}

interface Wanted {
  lang: Language
  snippet: Snippet
  aids: TypingAids
}

/** A track from a log, or null if it doesn't replay (a newer engine's, or damaged). */
function trackOf(w: Wanted, log: LogEntry[], engine: number, rules?: ReturnType<typeof rulesOf>): GhostTrack | null {
  if (!isEngineVersion(engine)) return null
  try {
    const track = ghostTrack(buildReplay(w.lang, w.snippet, w.aids, log, { engine, rules }))
    // A run that never got to the end isn't a race.
    return Number.isFinite(track.reached[track.reached.length - 1]) ? track : null
  } catch {
    return null
  }
}

const sameAids = (a: TypingAids, b: TypingAids) => a.autoIndent === b.autoIndent && a.autoClose === b.autoClose && a.autocomplete === b.autocomplete

/** Your best kept run on this snippet with these aids, as a ghost. */
async function yourBest(w: Wanted, deps: GhostDeps): Promise<Ghost | null> {
  const history = await deps.history.catch(() => null)
  if (!history) return null
  const key = snippetKey({ language: w.lang.id, snippet: w.snippet.name, fingerprint: await fingerprint(w.snippet.code) })
  const runs = (await history.runs({ snippetKey: key }).catch(() => [] as StoredRun[]))
    .filter((r) => r.hasLog && sameAids(r.aids, w.aids) && r.accuracy >= MIN_ACCURACY_FOR_BEST)
    .sort((a, b) => b.wpm - a.wpm || a.finishedAt.localeCompare(b.finishedAt))
  // The best whose log replays; logs are kept for each snippet's best few, so one is usually there.
  for (const r of runs) {
    const log = await history.log(r.id).catch(() => undefined)
    const track = log && trackOf(w, log, r.engine ?? LEGACY_ENGINE)
    if (track) return { kind: 'best', who: 'your best', wpm: r.wpm, track }
  }
  return null
}

/** A run from a board, as a ghost, if it's this snippet with these aids and replays. */
async function boardRun(w: Wanted, runId: string, kind: 'leader' | 'run', deps: GhostDeps): Promise<Ghost | null> {
  const r = await deps.fetchReplay(runId)
  if (r.snippet.code !== w.snippet.code || !sameAids(aidsOf(r.aids), w.aids)) return null
  const rules = r.snippet.rules ? rulesOf({ code: r.snippet.code, ...r.snippet.rules }, w.aids.autoClose) : undefined
  const track = trackOf(w, r.log, r.engine ?? LEGACY_ENGINE, rules)
  return track && { kind, who: r.player.name, wpm: r.wpm, track }
}

/** The leader's ghost, or why there isn't one. */
async function theLeader(w: Wanted, deps: GhostDeps): Promise<Ghost | string> {
  try {
    const board = await deps.fetchBoard(await fingerprint(w.snippet.code), aidsKey(w.aids))
    const top = board.rows[0]
    if (!top) return 'No leader yet'
    if (!top.hasLog) return 'The leader’s keys weren’t kept'
    return (await boardRun(w, top.runId, 'leader', deps)) ?? 'The leader’s run can’t be raced'
  } catch {
    return 'The leaderboard couldn’t be reached'
  }
}

export async function findGhost(wanted: GhostWanted, w: Wanted, deps: GhostDeps): Promise<GhostFound> {
  if (wanted === 'off') return { ghost: null, note: null }
  const best = async (why: string | null): Promise<GhostFound> => {
    const ghost = await yourBest(w, deps)
    if (ghost) return { ghost, note: why && `${why} · racing your best` }
    return { ghost: null, note: why ?? 'No best yet with these aids' }
  }
  if (typeof wanted === 'object') {
    // One run from a board: that run, or nothing (it never turns into another ghost).
    const ghost = await boardRun(w, wanted.runId, 'run', deps).catch(() => null)
    return ghost ? { ghost, note: null } : { ghost: null, note: 'That run can’t be raced here' }
  }
  if (wanted === 'leader' && deps.online) {
    const leader = await theLeader(w, deps)
    return typeof leader === 'string' ? best(leader) : { ghost: leader, note: null }
  }
  return best(null)
}
