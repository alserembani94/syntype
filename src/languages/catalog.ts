/**
 * What the first load knows about every language: its identity (each folder's
 * meta.ts), enough for the picker's names and sections, the pages and the
 * address. Its snippets' names and lengths are in ./snippetIndex.ts, which only
 * the views loaded on demand import. A language's rules and snippet text are in
 * its own file, fetched by loadLanguage() for the language being played or
 * shown, and for all of them when the language picker opens.
 *
 * The full list (LANGUAGES, ./index.ts) is for Node only: tests, the server and
 * the build. catalog.test.ts keeps the two in step, and fails if code the
 * browser loads imports the full list.
 */
import type { Language, LanguageMeta } from './types'

/**
 * Every language, in the order of the picker. LANGUAGES (./index.ts) follows it too,
 * built from the language folders; catalog.test.ts checks every folder is listed here.
 */
export const ORDER = [
  'javascript',
  'typescript',
  'python',
  'c',
  'cpp',
  'csharp',
  'java',
  'kotlin',
  'objectivec',
  'swift',
  'rust',
  'go',
  'assembly',
  'php',
  'yaml',
  'dockerfile',
  'docker-compose',
  'postgresql',
  'cobol',
  'brainfuck',
  'lolcode',
  'playwright',
  'selenium',
  'pytest',
  'langchain',
  'langgraph',
]

const metas = import.meta.glob<LanguageMeta>('./*/meta.ts', { eager: true, import: 'meta' })
const modules = import.meta.glob<Record<string, unknown>>('./*/index.ts')

export const CATALOG: LanguageMeta[] = ORDER.map((id) => metas[`./${id}/meta.ts`])

/** A known language id: the one given, or the first language. */
export const knownLanguageId = (id: string | null | undefined) => (CATALOG.some((l) => l.id === id) ? id! : CATALOG[0].id)

export const languageInfo = (id: string): LanguageMeta => CATALOG.find((l) => l.id === knownLanguageId(id))!

/** The language a folder's index.ts exports: whichever export has the folder's id. */
export function languageIn(mod: Record<string, unknown>, id: string): Language {
  const lang = Object.values(mod).find((v): v is Language => typeof v === 'object' && v !== null && (v as Language).id === id)
  if (!lang) throw new Error(`${id}/index.ts exports no language with id ${id}`)
  return lang
}

const loaded = new Map<string, Language>()
const loading = new Map<string, Promise<Language>>()

/** Fetches a language once; later calls return the same promise or value. */
export function loadLanguage(id: string): Promise<Language> {
  const key = knownLanguageId(id)
  const ready = loaded.get(key)
  if (ready) return Promise.resolve(ready)
  let p = loading.get(key)
  if (!p) {
    p = modules[`./${key}/index.ts`]().then((mod) => {
      const lang = languageIn(mod, key)
      loaded.set(key, lang)
      return lang
    })
    p.catch(() => loading.delete(key))
    loading.set(key, p)
  }
  return p
}

/** A language already fetched by loadLanguage(); the app loads one before it switches to it. */
export function loadedLanguage(id: string): Language {
  const lang = loaded.get(knownLanguageId(id))
  if (!lang) throw new Error(`Language ${id} isn't loaded yet: await loadLanguage() first`)
  return lang
}

export const isLanguageLoaded = (id: string) => loaded.has(knownLanguageId(id))

/** Every language, in the background: when the picker opens, so choosing one is instant. */
export const loadAllLanguages = () => Promise.all(CATALOG.map((l) => loadLanguage(l.id)))
