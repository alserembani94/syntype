/**
 * The ghost choices, apart from the ghost's code (src/lib/ghostSource.ts) so the
 * settings and the status-bar control can name them without loading it.
 */
export type GhostChoice = 'off' | 'best' | 'leader'
export const GHOST_CHOICES: GhostChoice[] = ['off', 'best', 'leader']

/** What each choice is called on the status bar, in its menu and in Settings. */
export const GHOST_LABELS: Record<GhostChoice, string> = { off: 'Off', best: 'Your best', leader: 'The leader' }

/**
 * The choice after `c`, for the shortcut. Without a leaderboard (the game artifact) the leader
 * is skipped, and a saved "the leader" counts as "your best", which it races there.
 */
export function nextGhost(c: GhostChoice, online: boolean): GhostChoice {
  const choices = online ? GHOST_CHOICES : GHOST_CHOICES.filter((x) => x !== 'leader')
  const now = !online && c === 'leader' ? 'best' : c
  return choices[(choices.indexOf(now) + 1) % choices.length]
}

/** How a race went, in words, for the results screen: "You beat your best by 2.4 s", "ada_l finished 9.1 s ahead". */
export function raceText(r: { kind: 'best' | 'leader' | 'run'; who: string; won: boolean; seconds: number }): string {
  const s = `${r.seconds.toFixed(1)} s`
  const them = r.kind === 'best' ? 'your best' : r.who
  if (r.seconds < 0.05) return `Dead heat with ${them}`
  if (r.won) return `You beat ${them} by ${s}`
  return r.kind === 'best' ? `Your best was ${s} faster` : `${r.who} finished ${s} ahead`
}

/** "1.2 s behind", "0.8 s ahead", "level". */
export function gapText(seconds: number): string {
  const s = Math.abs(seconds)
  if (s < 0.05) return 'level'
  return `${s.toFixed(1)} s ${seconds > 0 ? 'behind' : 'ahead'}`
}

/** What a ghost is called: "your best · 62 WPM", "ada_l · 118 WPM". */
export const ghostName = (g: { who: string; wpm: number }) => `${g.who} · ${Math.round(g.wpm)} WPM`
