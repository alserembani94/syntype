import { languageIn, ORDER } from './catalog'
import type { Language } from './types'

const modules = import.meta.glob<Record<string, unknown>>('./*/index.ts', { eager: true })

/**
 * Every language the game offers, read from the language folders in the order of
 * ORDER (catalog.ts). To add one, create a folder next to `javascript/` with a
 * meta.ts, an index.ts and a snippets.txt, and add its id to ORDER. For Node only
 * (tests, the server's scripts, the build): it holds every language's snippets.
 */
export const LANGUAGES: Language[] = ORDER.map((id) => {
  const mod = modules[`./${id}/index.ts`]
  if (!mod) throw new Error(`ORDER lists ${id} but src/languages/${id}/index.ts doesn't exist`)
  return languageIn(mod, id)
})

/** The ids of the language folders, for catalog.test.ts's check that ORDER lists them all. */
export const LANGUAGE_FOLDERS = Object.keys(modules).map((path) => path.split('/')[1])

export function getLanguage(id: string): Language {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0]
}

export { CATEGORIES } from './types'
export type { Language, Snippet, SnippetLength, HighlightRules } from './types'
export { pickSnippet } from './snippets'
