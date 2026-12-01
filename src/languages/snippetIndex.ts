/**
 * Every language's snippets by name and length, without their text
 * (snippets.txt?index, read at build time by snippetIndex() in vite.config.ts):
 * what the language picker's counts, My runs and the leaderboards list.
 *
 * Kept out of the first load: only the views loaded on demand import it
 * (LanguagePicker, RunsView, LeaderboardView), so it arrives in their chunk,
 * with the pickers once the page is idle. The game itself picks snippets from
 * the language it has loaded. catalog.test.ts checks who imports this.
 */
import { CATALOG } from './catalog'
import type { LanguageInfo, SnippetInfo } from './types'

const indexes = import.meta.glob<SnippetInfo[]>('./*/snippets.txt', { eager: true, query: '?index', import: 'default' })

/** Every language in the catalog's order, with its snippets' names and lengths. */
export const LANGUAGE_INDEX: LanguageInfo[] = CATALOG.map((l) => ({ ...l, snippets: indexes[`./${l.id}/snippets.txt`] }))
