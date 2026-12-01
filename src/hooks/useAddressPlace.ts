/**
 * A view's place (which snippet, which replay…) kept in the address on the
 * site, so Back, Forward and shared links work: /runs?lang=…, /leaderboard?lang=….
 * The language and length are the app's, shared by every view; the rest is
 * the view's own. Off the site (the artifact, the preview) the place lives
 * in state only.
 */
import { useEffect, useRef, useState } from 'react'
import type { SnippetLength } from '../languages/types'

/** How a view's own part of the place reads from and writes to the query string. */
export interface AddressSpec<Own> {
  path: string
  empty: Own
  read: (q: URLSearchParams) => Own
  /** Adds the view's own parameters, leaving out defaults. */
  write: (own: Own, q: URLSearchParams) => void
}

type Place<Own> = Own & { language: string; length: SnippetLength }

interface Shared {
  language: string
  length: SnippetLength
  onLanguage: (id: string) => void
  onLength: (l: SnippetLength) => void
  inAddress: boolean
}

export function useAddressPlace<Own extends object>(spec: AddressSpec<Own>, { language, length, onLanguage, onLength, inAddress }: Shared) {
  const readOwn = () => spec.read(new URLSearchParams(location.search))
  const [own, setOwn] = useState<Own>(() => (inAddress ? readOwn() : spec.empty))
  const place = { ...own, language, length } as Place<Own>

  // The back button steps out of a snippet or a replay. It can change the language and length
  // too: the app follows the address for those, for every view (App's popstate handler).
  const latest = useRef(readOwn)
  useEffect(() => {
    latest.current = readOwn
  })
  useEffect(() => {
    if (!inAddress) return
    const onPop = () => setOwn(latest.current())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [inAddress])

  /** Moves to another place; `push` makes it a step Back returns from. */
  const go = (changes: Partial<Place<Own>>, push = false) => {
    const next = { ...place, ...changes }
    setOwn(next)
    if (next.language !== language) onLanguage(next.language)
    if (next.length !== length) onLength(next.length)
    if (!inAddress) return
    const q = new URLSearchParams({ lang: next.language, length: next.length })
    spec.write(next, q)
    const url = `${spec.path}?${q}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
  }

  return [place, go] as const
}
