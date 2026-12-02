/**
 * A ghost: a past run replayed beside the player, as where it was in the snippet
 * at each moment (docs/rounds/2026-12-02-ghost.md, S5–S10). Built once from the
 * run's replay (src/lib/replay.ts), which replays the log with the engine that
 * recorded it, so the ghost goes back where its typist went back.
 *
 * Everything here is numbers: the ghost layer asks for a place each animation
 * frame, so nothing here allocates per call.
 */
import type { Replay } from './replay'
import { indexAt } from './timeline'

export interface GhostTrack {
  /** When each change happens (ms since the first key, pauses removed); times[0] is 0. */
  times: number[]
  /** The caret's place in the snippet after each change. */
  positions: number[]
  /** When the ghost first got as far as each place, 0 to the snippet's length (ms). */
  reached: number[]
  /** When it finished (ms). */
  duration: number
}

export function ghostTrack(replay: Replay): GhostTrack {
  const { times } = replay
  const positions = times.map((_, i) => replay.frame(i).run.pos)
  const length = replay.frame(times.length - 1).run.chars.length
  const reached: number[] = [0]
  let furthest = 0
  for (let i = 1; i < times.length; i++) {
    while (furthest < positions[i]) reached[++furthest] = times[i]
  }
  // A run that never got to the end (it can't be kept, but a log can be anything): it never reached the rest.
  while (furthest < length) reached[++furthest] = Infinity
  return { times, positions, reached, duration: replay.duration }
}

/** Where the ghost is at time `t` (ms): its place after the last change at or before then. */
export const ghostAt = (track: GhostTrack, t: number): number => track.positions[indexAt(track.times, t)]

/**
 * How far behind the ghost you are, in seconds, when you're at `pos` after `ms` of typing:
 * how long ago the ghost first got here. Negative when you're ahead: how long before the
 * ghost will get here.
 */
export function gapSeconds(track: GhostTrack, pos: number, ms: number): number {
  const at = track.reached[Math.max(0, Math.min(pos, track.reached.length - 1))]
  return Math.round(ms - at) / 1000
}

/** How the race went, finishing after `ms` of typing: won (a tie counts) and by how many seconds. */
export function raceResult(track: GhostTrack, ms: number): { won: boolean; seconds: number } {
  const diff = Math.round(track.duration - ms) / 1000
  return { won: diff >= 0, seconds: Math.abs(diff) }
}

/** Where the player is: kept current by the app on every render, read here every frame. */
export interface PlayerClock {
  pos: number
  phase: 'ready' | 'running' | 'done'
  startedAt: number
  /** 0 while running; when the clock stopped, while paused. */
  pausedAt: number
  pausedMs: number
}

/** Milliseconds of typing so far, pauses removed: the ghost's clock runs on the player's. */
export const typingMs = (p: PlayerClock, now: number) => (p.phase === 'ready' ? 0 : Math.max(0, (p.pausedAt || now) - p.startedAt - p.pausedMs))

/** Each place's line in `code` (1-based; a newline belongs to the line it ends), for the off-screen marker: from the text, not the layout. */
export function lineTable(code: string): number[] {
  const lines = [1]
  let line = 1
  for (const ch of code) {
    if (ch === '\n') line++
    lines.push(line)
  }
  return lines
}
