/**
 * What the page's address says. On the site itself (home or a language page
 * such as /python), the address names the language: opening /python starts in
 * Python, and choosing another language moves to its page. /runs and
 * /leaderboard name it in their query (?lang=…&length=…). Elsewhere (the
 * single-file artifact) the address is left alone.
 */
import { CATALOG, knownLanguageId } from '../languages/catalog'
import { isSnippetLength, type SnippetLength } from '../languages/types'
import { isSitePath, languageFromPath } from '../seo/site'
import { viewOfPath, type View } from '../routes'
import { readSetting } from './settings'

export const onSite = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && isSitePath(location.pathname, CATALOG)

/**
 * The view, language and length the address names now: /python, or ?lang= and ?length= on
 * /runs and /leaderboard. One language and length for the whole app. Off the site, nothing
 * but the typing view.
 */
export function addressPlace(): { view: View; language: string | null; length: SnippetLength | null } {
  if (!onSite) return { view: 'type', language: null, length: null }
  const view = viewOfPath(location.pathname)
  const query = view === 'runs' || view === 'board' ? new URLSearchParams(location.search) : null
  const lang = query?.get('lang')
  const length = query?.get('length')
  return {
    view,
    language: languageFromPath(location.pathname, CATALOG) ?? (CATALOG.some((l) => l.id === lang) ? lang! : null),
    length: isSnippetLength(length) ? length : null,
  }
}

/** The place at startup. */
const startPlace = addressPlace()
export const startView = startPlace.view
export const lengthInAddress = startPlace.length

/** The language to start in: a language page (/python) wins over the one saved from last time. main.tsx loads it before the first render. */
export const startLanguageId = () => knownLanguageId(startPlace.language ?? readSetting('language'))

