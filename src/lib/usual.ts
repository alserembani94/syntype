/**
 * A player's usual speed, for the status-bar cat's "you're fast" dash: the
 * median WPM of their last 10 earlier runs with the same language, length and
 * typing aids, from local history. Needs at least 3 such runs.
 */
import type { SnippetLength } from '../languages/types'
import type { TypingAids } from './runcore'

interface Earlier {
  language: string
  length: SnippetLength
  aids: TypingAids
  wpm: number
  finishedAt: string
}

const RECENT = 10
const MIN_RUNS = 3

export function usualWpm(runs: Earlier[], like: { language: string; length: SnippetLength; aids: TypingAids; before: number }): number | null {
  const same = (a: TypingAids, b: TypingAids) => a.autoIndent === b.autoIndent && a.autoClose === b.autoClose && a.autocomplete === b.autocomplete
  const wpms = runs
    .filter((r) => r.language === like.language && r.length === like.length && same(r.aids, like.aids) && Date.parse(r.finishedAt) < like.before)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, RECENT)
    .map((r) => r.wpm)
    .sort((a, b) => a - b)
  if (wpms.length < MIN_RUNS) return null
  const mid = wpms.length >> 1
  return wpms.length % 2 ? wpms[mid] : (wpms[mid - 1] + wpms[mid]) / 2
}
