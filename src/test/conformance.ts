/**
 * Language conformance: the rules every language must meet (CLAUDE.md, Language
 * rules). conformanceSuite() defines them once; the conformance.*.test.ts files in
 * src/languages each run it for one group of languages, so Vitest runs the groups
 * in parallel. Every language falls in exactly one group (groupOf), and
 * src/languages/conformance.test.ts checks that each group has exactly one file, so
 * a new language is held to every rule as soon as it's registered.
 */
import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../languages'
import { CATEGORIES, settingsOf, type Language, type SnippetLength } from '../languages/types'
import { tokenize } from '../lib/tokenize'
import { counts } from '../lib/engine'
import { firstMistake, hasService, play, TEST_COMPLETERS } from './harness'

/** R2: snippets per language and length, so a session has variety; extended ones are long work, so fewer. */
const MIN_SNIPPETS_PER_LENGTH = 4
const MIN_EXTENDED_SNIPPETS = 2
const MINIMUMS: [number, SnippetLength][] = [
  [MIN_SNIPPETS_PER_LENGTH, 'short'],
  [MIN_SNIPPETS_PER_LENGTH, 'medium'],
  [MIN_SNIPPETS_PER_LENGTH, 'long'],
  [MIN_EXTENDED_SNIPPETS, 'extended'],
]

/**
 * The groups, one test file each: languages on TypeScript's service (the slowest
 * to play), framework tracks, and the rest in two halves.
 */
export const CONFORMANCE_GROUPS = ['service', 'tracks', 'rest-1', 'rest-2'] as const
type ConformanceGroup = (typeof CONFORMANCE_GROUPS)[number]

/** The group a language's conformance tests run in: exactly one for each. */
export function groupOf(lang: Language): ConformanceGroup {
  if (lang.basedOn) return 'tracks'
  if (hasService(lang)) return 'service'
  const rest = LANGUAGES.filter((l) => !l.basedOn && !hasService(l))
  return rest.indexOf(lang) % 2 === 0 ? 'rest-1' : 'rest-2'
}

/** Every rule, for each language in the group. */
export function conformanceSuite(group: ConformanceGroup) {
  const langs = LANGUAGES.filter((l) => groupOf(l) === group)
  it(`the ${group} group has languages`, () => expect(langs.length).toBeGreaterThan(0))
  describe.each(langs.map((l) => [l.name, l] as const))('%s', (_, lang) => {
    rules(lang)
  })
}

function rules(lang: Language) {
  const snippets = lang.snippets.map((s) => [s.name, s] as const)

  it('R1 · has a name, a picker section, a lowercase extension without a dot, and keywords', () => {
    expect(lang.name.trim()).not.toBe('')
    expect(CATEGORIES).toContain(lang.category)
    expect(lang.extension).toMatch(/^[a-z0-9]+$/)
    expect(lang.symbolic || lang.highlight.keywords.length > 0, 'a language with words has highlighting keywords').toBe(true)
  })

  it.each(MINIMUMS)('R2 · has at least %i %s snippets', (min, length) => {
    expect(lang.snippets.filter((s) => s.length === length).length).toBeGreaterThanOrEqual(min)
  })

  it('R3 · snippet names are unique and use the language extension', () => {
    const names = lang.snippets.map((s) => s.name)
    expect(new Set(names).size).toBe(names.length)
    for (const n of names) expect(n.endsWith(`.${lang.extension}`), n).toBe(true)
  })

  it.each(snippets)('R4 · %s is formatted for typing', (name, s) => {
    const lines = s.code.split('\n')
    const { indentSize: indent, indentWithTabs: tabs, indentOffset: offset, maxLineLength: maxLength } = settingsOf(lang)
    expect(s.code, `${name}: printable ASCII only`).toMatch(tabs ? /^[\x20-\x7e\n\t]+$/ : /^[\x20-\x7e\n]+$/)
    for (const line of lines) {
      const lead = line.match(/^[ \t]*/)![0]
      expect(line, `${name}: trailing space`).not.toMatch(/[ \t]$/)
      expect(line.slice(lead.length), `${name}: tab outside indentation: ${line}`).not.toContain('\t')
      expect(tabs ? lead : '', `${name}: indent with tabs only: ${JSON.stringify(line)}`).toMatch(/^\t*$/)
      const steps = lead.length - offset
      const spaced = tabs || lead.length === 0 || (steps >= 0 && steps % indent === 0)
      expect(spaced, `${name}: indent ${offset} + ${indent}-space steps: ${line}`).toBe(true)
      const columns = lead.length * (tabs ? indent : 1) + line.length - lead.length
      expect(columns, `${name}: line too long: ${line}`).toBeLessThanOrEqual(maxLength)
    }
    expect(lines[0].trim(), `${name}: starts with a blank line`).not.toBe('')
  })

  it.runIf(lang.symbolic)('R5 · highlighting colours every command, and everything else reads as a comment', () => {
    const commands = lang.highlight.commands ?? {}
    expect(Object.keys(commands).length, 'a symbolic language lists its commands').toBeGreaterThan(0)
    for (const s of lang.snippets) {
      const classes = tokenize(s.code, lang.highlight)
      // Each command in its colour, whitespace in whatever it got, everything else a comment.
      const expected = [...s.code].map((ch, i) => commands[ch] ?? (/\s/.test(ch) ? classes[i] : 'com'))
      expect([...classes], s.name).toEqual(expected)
    }
  })

  it.skipIf(lang.symbolic)('R5 · highlighting colours every snippet and its keywords occur in them', () => {
    const keywords = new Set(lang.highlight.keywords)
    let keywordHits = 0
    for (const s of lang.snippets) {
      const classes = tokenize(s.code, lang.highlight)
      expect(classes.length).toBe(s.code.length)
      keywordHits += classes.filter((c) => c === 'kw').length
    }
    expect(keywords.size).toBeGreaterThan(0)
    expect(keywordHits, 'no keyword was highlighted in any snippet: check highlight rules').toBeGreaterThan(0)
  })

  it.each(snippets)('R6 · %s plays through with auto-close and basic suggestions, typing literally', (_, s) => {
    const end = play(lang, s, { acceptSuggestions: false, service: false })
    expect(end.phase).toBe('done')
    expect(firstMistake(end)).toBeNull()
  })

  // R7 and R8 apply to languages with a completion service; for the rest they show as skipped.
  it.runIf(hasService(lang))('R7 · has a test completer standing in for its service', () => {
    expect(TEST_COMPLETERS[lang.id], `add ${lang.id} to TEST_COMPLETERS in src/test/harness.ts`).toBeDefined()
  })

  it.runIf(hasService(lang)).each(snippets)('R8 · %s typed literally with the service never lets a commit character insert a wrong word', (_, s) => {
    const end = play(lang, s, { acceptSuggestions: false, service: true })
    expect(end.phase).toBe('done')
    expect(firstMistake(end)).toBeNull()
  })

  // R9 plays each snippet once, accepting suggestions. One test per snippet, as R6 has: a single
  // test playing them all ran close to Vitest's 5 s limit for the languages with TypeScript's
  // service, and timed out now and then under the full suite's load. The total below reuses
  // these plays, so it costs nothing extra when they've run (and plays any that haven't).
  const accepted = new Map<string, ReturnType<typeof play>>()
  const playAccepting = (s: (typeof lang.snippets)[number]) => {
    let end = accepted.get(s.name)
    if (!end) accepted.set(s.name, (end = play(lang, s, { acceptSuggestions: true, service: true })))
    return end
  }

  it.each(snippets)('R9 · %s finishes without mistakes when suggestions are accepted', (_, s) => {
    const end = playAccepting(s)
    expect(end.phase).toBe('done')
    expect(firstMistake(end)).toBeNull()
  })

  // Symbolic languages are exempt: they have no words to suggest.
  it.skipIf(lang.symbolic)(
    'R9 · accepting suggestions saves keystrokes overall',
    () => {
      let saved = 0
      let keystrokes = 0
      for (const s of lang.snippets) {
        const end = playAccepting(s)
        saved += Math.max(0, counts(end.run).suggested - end.run.completions)
        keystrokes += end.run.keystrokes
      }
      console.info(`${lang.name}: accepting suggestions takes ${keystrokes} keystrokes and saves ${saved}`)
      expect(saved).toBeGreaterThan(0)
      // Run on its own (-t), it plays every snippet itself.
    },
    30_000,
  )
}
