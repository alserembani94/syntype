/**
 * The ghost to race on the current snippet (docs/rounds/2026-12-02-ghost.md, S1–S4,
 * S15): found when the snippet loads, so it's ready at the first key. The ghost's
 * code (src/lib/ghostSource.ts and what it replays with) loads only when a ghost is
 * wanted; with the ghost off, nothing is fetched or read.
 */
import { useEffect, useState } from 'react'
import type { Language, Snippet } from '../languages/types'
import { aidsKey } from '../lib/aids'
import type { GhostFound, GhostWanted } from '../lib/ghostSource'
import type { History } from '../lib/history'
import type { TypingAids } from '../lib/runcore'

export interface GhostState extends GhostFound {
  /** Still being found (a leader's board and replay, or history). */
  loading: boolean
}

const NONE: GhostState = { ghost: null, note: null, loading: false }

/** `generation` changes when history may have a new best: the ghost is found again. */
export function useGhost(wanted: GhostWanted, lang: Language, snippet: Snippet, aids: TypingAids, history: Promise<History | null>, online: boolean, generation = 0): GhostState {
  // What's asked for, as one key: any change finds the ghost again (and a stale answer is dropped).
  const key = `${typeof wanted === 'object' ? `run:${wanted.runId}` : wanted}|${generation}|${lang.id}|${aidsKey(aids)}|${snippet.name}|${snippet.code}`
  const [found, setFound] = useState<{ key: string } & GhostState>({ key: '', ...NONE })
  useEffect(() => {
    if (wanted === 'off') return
    let live = true
    void Promise.all([import('../lib/ghostSource'), import('../lib/boards')])
      .then(([{ findGhost }, { fetchBoard, fetchReplay }]) => findGhost(wanted, { lang, snippet, aids }, { history, online, fetchBoard, fetchReplay }))
      .catch((): GhostFound => ({ ghost: null, note: 'The ghost couldn’t be loaded' }))
      .then((r) => live && setFound({ key, ...r, loading: false }))
    return () => {
      live = false
    }
    // `key` stands for wanted, lang, snippet and aids.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, history, online])
  if (wanted === 'off') return NONE
  return found.key === key ? found : { ghost: null, note: null, loading: true }
}
