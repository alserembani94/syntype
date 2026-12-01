/**
 * Personal bests, as the results screen shows them: the fastest run with the
 * same language, length, auto-close and autocomplete (auto-indent only saves
 * leading spaces, so it doesn't split them), counting runs at least
 * MIN_ACCURACY_FOR_BEST accurate.
 *
 * Run history (src/lib/history.ts) is their source, so My runs and the
 * results screen agree, and clearing runs clears their bests. Only where the
 * browser can't keep history does a small map in localStorage (the `bests`
 * setting) stand in for it.
 */
import type { SnippetLength } from '../languages/types'
import type { History } from './history'
import type { RunRecord } from './runlog'
import type { TypingAids } from './runcore'
import { readSetting, writeSetting } from './settings'
import { MIN_ACCURACY_FOR_BEST } from './stats'
import { usualWpm } from './usual'

/** What a best is kept for. */
interface BestOf {
  language: string
  length: SnippetLength
  aids: TypingAids
}

interface Scored extends BestOf {
  wpm: number
  accuracy: number
  finishedAt: string
}

/** The fallback map's key: "languageId:length", plus a suffix for each aid that splits bests. */
export const bestKey = (b: BestOf) => `${b.language}:${b.length}${b.aids.autoClose ? ':autoclose' : ''}${b.aids.autocomplete ? ':autocomplete' : ''}`

/** Whether a run counts towards `of`'s best. */
const counts = (r: Scored, of: BestOf) =>
  r.language === of.language &&
  r.length === of.length &&
  r.aids.autoClose === of.aids.autoClose &&
  r.aids.autocomplete === of.aids.autocomplete &&
  r.accuracy >= MIN_ACCURACY_FOR_BEST

/** The best WPM among `runs` for `of`; 0 if none counts. */
export const bestWpm = (runs: Scored[], of: BestOf) => runs.reduce((best, r) => (counts(r, of) && r.wpm > best ? r.wpm : best), 0)

/** What a run is measured against when it finishes: the best so far, and the player's usual speed (for the cat). */
export interface Before {
  best: number
  usual: number | null
}

/**
 * Where runs are measured from: each language's runs, read from history the
 * first time they're needed and then kept here, with every finished run added
 * as it's saved. Loading a snippet, a retry or a changed aid costs no read;
 * `forget()` drops them, to read history again (after a clear or an import).
 * Without history, the fallback map stands in.
 */
export interface BestSource {
  /** The best and usual speed before a run, once the run before it (still being saved) is in. */
  before(of: BestOf): Promise<Before>
  /** Saves a finished run, to history or (without it) the fallback map. */
  save(record: Promise<RunRecord>): Promise<RunRecord>
  forget(): void
}

export function bestSource(history: Promise<History | null>): BestSource {
  const runs = new Map<string, Promise<Scored[]>>()
  let saving: Promise<unknown> = Promise.resolve()
  return {
    async before(of) {
      await saving
      const h = await history
      if (!h) return { best: readSetting('bests')[bestKey(of)] ?? 0, usual: null }
      let list = runs.get(of.language)
      if (!list) {
        list = h.runs({ language: of.language }).catch(() => [])
        runs.set(of.language, list)
      }
      const all = await list
      return { best: bestWpm(all, of), usual: usualWpm(all, { ...of, before: Date.now() }) }
    },
    save(record) {
      const saved = record.then(async (r) => {
        const h = await history
        if (!h) {
          keepBestWithoutHistory(r)
          return r
        }
        await h.add(r)
        const list = runs.get(r.language)
        if (list)
          runs.set(
            r.language,
            list.then((all) => [...all, r]),
          )
        return r
      })
      // Chained, so before() waits for every save still running, not just the last.
      saving = Promise.all([saving, saved]).catch(() => {})
      return saved
    },
    forget: () => runs.clear(),
  }
}

/** Without history: keeps a finished run in the fallback map if it's a new best. */
function keepBestWithoutHistory(run: Scored) {
  const bests = readSetting('bests')
  const key = bestKey(run)
  if (counts(run, run) && run.wpm > (bests[key] ?? 0)) writeSetting('bests', { ...bests, [key]: run.wpm })
}
