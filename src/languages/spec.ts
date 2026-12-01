/**
 * What the languages page (`npm run build:languages`) shows for each language:
 * its settings, blurb and auto-close source read from the language itself, plus
 * its style from docs/languages.md, so the page can't drift from the code.
 */
import { settingsOf, type Language, type SnippetLength } from './types'

export interface StyleRow {
  style: string
}

interface RuleUse {
  rule: string
  applies: 'yes' | 'no' | 'adjusted'
  note?: string
}

export interface LanguageSpec {
  id: string
  /** When it was added (YYYY-MM-DD), from git by the build script; null if not committed yet. */
  added: string | null
  name: string
  section: string
  extension: string
  aliases: string[]
  basedOn?: string
  symbolic: boolean
  style?: StyleRow
  /** What the snippets cover (the language's blurb). */
  covers: string
  autoCloseSource: string
  indent: string
  maxLineLength: number
  autoClose: { pair: string; notIn: string[] }[]
  highlight: {
    keywords: number
    types: number
    caseInsensitive: boolean
    comments: string[]
    strings: string[]
    commands?: Record<string, string>
  }
  suggestions: {
    service?: string
    wordChar: string
    memberTriggers: string[]
    triggerCharacters: string[]
    commitCharacters: string[]
    packs: { name: string; switchedOnBy?: string; words: number }[]
  }
  rules: RuleUse[]
  snippets: { name: string; length: SnippetLength; characters: number }[]
}

/** Rows of a Markdown table under the heading or paragraph that precedes it, keyed by the first cell. */
function tableAfter(markdown: string, marker: string): Map<string, string[]> {
  const start = markdown.indexOf(marker)
  if (start < 0) throw new Error(`docs/languages.md has no "${marker}"`)
  const rows = new Map<string, string[]>()
  const lines = markdown.slice(start).split('\n')
  let inTable = false
  for (const line of lines) {
    if (!line.startsWith('|')) {
      if (inTable) break
      continue
    }
    inTable = true
    const cells = line
      .slice(1, -1)
      .split(' | ')
      .map((c) => c.trim())
    if (/^-+$/.test(cells[0]) || cells[0] === 'Language') continue
    rows.set(cells[0], cells.slice(1))
  }
  return rows
}

/** The style table in docs/languages.md, keyed by language name. */
export function readLanguageDoc(markdown: string) {
  const styles = new Map<string, StyleRow>()
  for (const [name, [style]] of tableAfter(markdown, '## At a glance')) styles.set(name, { style })
  return { styles }
}

function indentOf(lang: Language): string {
  const { indentSize, indentWithTabs, indentOffset } = settingsOf(lang)
  if (indentWithTabs) return `tabs, shown ${indentSize} wide`
  const offset = indentOffset ? ` after ${indentOffset} columns` : ''
  return `${indentSize} spaces${offset}`
}

function rulesFor(lang: Language): RuleUse[] {
  const service = !!lang.completion?.service
  const symbolic = !!lang.symbolic
  return [
    { rule: 'R1 · Identity', applies: symbolic ? 'adjusted' : 'yes', note: symbolic ? 'no keywords needed' : undefined },
    { rule: 'R2 · Variety', applies: 'yes' },
    { rule: 'R3 · Snippet names', applies: 'yes' },
    { rule: 'R4 · Formatting', applies: 'yes' },
    { rule: 'R5 · Highlighting', applies: symbolic ? 'adjusted' : 'yes', note: symbolic ? 'each command its colour, the rest comments' : undefined },
    { rule: 'R6 · Playable without a service', applies: 'yes' },
    { rule: 'R7 · Service stand-in', applies: service ? 'yes' : 'no', note: service ? undefined : 'no language service' },
    { rule: 'R8 · Commit characters are safe', applies: service ? 'yes' : 'no', note: service ? undefined : 'no commit characters without a service' },
    { rule: 'R9 · Suggestions help', applies: symbolic ? 'adjusted' : 'yes', note: symbolic ? 'finishes without mistakes; no words to save' : undefined },
  ]
}

export function describeLanguage(lang: Language, doc: ReturnType<typeof readLanguageDoc>, added: string | null = null): LanguageSpec {
  const c = lang.completion
  const h = lang.highlight
  const settings = settingsOf(lang)
  return {
    id: lang.id,
    added,
    name: lang.name,
    section: lang.category,
    extension: lang.extension,
    aliases: lang.aliases ?? [],
    basedOn: lang.basedOn,
    symbolic: !!lang.symbolic,
    style: doc.styles.get(lang.name),
    covers: lang.blurb,
    autoCloseSource: lang.autoCloseSource,
    indent: indentOf(lang),
    maxLineLength: settings.maxLineLength,
    autoClose: settings.autoClosingPairs.map((p) => ({ pair: p.open + p.close, notIn: p.notIn ?? [] })),
    highlight: {
      keywords: h.keywords.length,
      types: h.types?.length ?? 0,
      caseInsensitive: !!h.caseInsensitive,
      comments: [...(h.lineComments ?? []), ...(h.blockComments ?? []).map(([a, b]) => `${a} … ${b}`)],
      strings: [...(h.strings ?? []), ...(h.multilineStrings ?? [])],
      commands: h.commands,
    },
    suggestions: {
      service: c?.service ? (c.serviceName ?? 'a language service') : undefined,
      wordChar: settings.wordChar.source,
      memberTriggers: settings.memberTriggers,
      triggerCharacters: settings.triggerCharacters,
      commitCharacters: settings.commitCharacters,
      packs: (c?.packs ?? []).map((p) => ({
        name: p.name,
        switchedOnBy: p.detect?.source,
        words: (p.globals?.length ?? 0) + Object.values(p.members ?? {}).reduce((t, m) => t + m.length, 0),
      })),
    },
    rules: rulesFor(lang),
    snippets: lang.snippets.map((s) => ({ name: s.name, length: s.length, characters: s.code.length })),
  }
}
