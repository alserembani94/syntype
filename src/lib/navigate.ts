/**
 * Keeps the site's address and the tab's title in step with what the app
 * shows: the only place the app itself writes history entries or the title
 * (a view's own place in its query, /runs?lang=…, is useAddressPlace's). Off
 * the site (the artifact), the address and title are left alone.
 */
import type { LanguageInfo } from '../languages/types'
import { ROUTES, viewOfPath, type View } from '../routes'
import { onSite } from './address'

/**
 * - `push`: a new step that Back returns from (changing view)
 * - `replace`: corrects the current step (the language changed; only the typing view's
 *   address names it, so on the other views only the title can follow)
 * - `popped`: the browser has already moved (Back, Forward); only the title follows
 */
type How = 'push' | 'replace' | 'popped'

/** Shows `view` (by default, the one the address shows now) in `language`. */
export function navigate(how: How, language: LanguageInfo, view: View = viewOfPath(location.pathname)) {
  if (!onSite) return
  const page = ROUTES[view].page(language)
  document.title = page.title
  if (how === 'popped' || location.pathname === page.path) return
  try {
    if (how === 'push') history.pushState(null, '', page.path)
    else history.replaceState(null, '', page.path + location.search + location.hash)
  } catch {
    /* some embedded pages can't change their address */
  }
}
