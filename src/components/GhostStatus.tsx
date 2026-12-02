/**
 * The ghost on the status bar (docs/rounds/2026-12-02-ghost.md, S3, S8, S11): before a
 * run, the control that chooses it, saying what you'll race or why not; while you type,
 * what you race and the gap, which GhostLayer writes into `gapRef` each frame. The gap
 * isn't announced while typing (S19); the result is, on the results screen.
 */
import { lazy, Suspense, type RefObject } from 'react'
import { GhostIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ghostName, type GhostChoice } from '../lib/ghostChoice'
import type { GhostState } from '../hooks/useGhost'

/** The control's look, the same on the placeholder and the menu's button, so nothing moves when the menu loads. */
const GHOST_BUTTON = 'h-6 max-w-full font-mono text-xs font-normal text-muted-foreground'

const GhostMenu = lazy(() => import('@/components/composites/ghost-menu').then((m) => ({ default: m.GhostMenu })))


interface Props {
  phase: 'ready' | 'running' | 'done'
  choice: GhostChoice
  /** One run from a board is being raced this time ("race this run"), whatever the choice. */
  racingRun: boolean
  found: GhostState
  online: boolean
  onChoice: (c: GhostChoice) => void
  gapRef: RefObject<HTMLSpanElement | null>
  shortcut: string
}

export function GhostStatus({ phase, choice, racingRun, found, online, onChoice, gapRef, shortcut }: Props) {
  const { ghost, note, loading } = found
  if (phase === 'done') return null
  if (phase === 'running') {
    if (!ghost) return null
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <GhostIcon className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {ghostName(ghost)} · <span ref={gapRef} className="text-foreground" />
        </span>
      </span>
    )
  }
  // What you'll race, or why not: "Ghost: your best · 62 WPM", "Ghost: No leader yet · racing your best (62 WPM)".
  const what = ghost ? (note ? `${note} (${Math.round(ghost.wpm)} WPM)` : ghostName(ghost)) : (note ?? 'none')
  const label = `Ghost: ${!racingRun && choice === 'off' ? 'off' : loading ? 'loading…' : what}`
  // Racing one board run: the choice isn't in play, so no menu, just what's raced.
  if (racingRun)
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <GhostIcon className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    )
  return (
    <Suspense
      fallback={
        <Button variant="ghost" size="xs" className={GHOST_BUTTON} isDisabled>
          <GhostIcon data-icon="inline-start" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </Button>
      }
    >
      <GhostMenu choice={choice} online={online} onChoice={onChoice} label={label} shortcut={shortcut} className={GHOST_BUTTON} />
    </Suspense>
  )
}
