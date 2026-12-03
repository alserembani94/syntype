/** Snippet lengths, shortest first: what the length chips, My runs and the boards list. */
export const LENGTHS = ['short', 'medium', 'long', 'extended'] as const
export type SnippetLength = (typeof LENGTHS)[number]

/**
 * A snippet's length from its character count: short under 120, medium to 300, long to
 * 800, extended beyond. vite.config.ts's snippet index repeats it (it can't import app
 * code); snippets.test.ts checks the two agree.
 */
export function lengthOf(characters: number): SnippetLength {
  return characters < 120 ? 'short' : characters <= 300 ? 'medium' : characters <= 800 ? 'long' : 'extended'
}

export const isSnippetLength = (s: unknown): s is SnippetLength => (LENGTHS as readonly unknown[]).includes(s)

export interface Snippet {
  /** Shown as the editor tab, e.g. "debounce.js". */
  name: string
  code: string
  length: SnippetLength
}

/** How to colour a language. Everything is optional except keywords. */
export interface HighlightRules {
  keywords: string[]
  /** Match keywords and types regardless of case, as SQL does. */
  caseInsensitive?: boolean
  /** Built-in type names, coloured as types (e.g. SQL's integer, text, jsonb). */
  types?: string[]
  /**
   * Colour capitalised names as types (Promise, Vec). On by default; off for
   * languages written in uppercase throughout, like COBOL.
   */
  capitalizedTypes?: boolean
  /**
   * For languages made of single-character commands (Brainfuck): the colour of
   * each command. Every other character is a comment.
   */
  commands?: Record<string, 'kw' | 'str' | 'num' | 'fn' | 'ty' | 'pun'>
  /** What an identifier looks like, as a RegExp source. Defaults to [A-Za-z_$][\w$]*; COBOL's include hyphens. */
  identifier?: string
  /** Line comment starters, e.g. ["//"] or ["#"]. */
  lineComments?: string[]
  /** Block comment pairs, e.g. [["/*", "*\/"]]. */
  blockComments?: [string, string][]
  /** Quote delimiters that stay on one line, e.g. ['"', "'"]. */
  strings?: string[]
  /** Quote delimiters that may span lines, e.g. ["`"] or ['"""']. */
  multilineStrings?: string[]
  /**
   * Coloured as keys: the first capture group of each match outside comments and
   * strings, e.g. YAML's `runs-on` in `runs-on: ubuntu-latest`, or a Dockerfile
   * variable's name in `$NAME`. Must be a global, multiline RegExp.
   */
  keyPattern?: RegExp
}

/** Same shape as VS Code's language-configuration `autoClosingPairs`. */
export interface AutoClosingPair {
  open: string
  close: string
  notIn?: ('string' | 'comment')[]
}

import type { CompletionService } from '../lib/service'

/** Kinds of suggestion, shown as icons like VS Code's. */
export type SuggestionKind =
  | 'keyword'
  | 'word'
  | 'function'
  | 'method'
  | 'variable'
  | 'class'
  | 'property'
  | 'module'
  | 'interface'
  | 'type'
  | 'enum'
  | 'enumMember'
  | 'typeParameter'
  | 'string'

export interface CompletionItem {
  label: string
  kind: SuggestionKind
}

/**
 * A vocabulary: what the language or a library provides. A pack without
 * `detect` is always on (built-ins); one with `detect` switches on when the
 * snippet matches it, e.g. when it imports the library.
 */
export interface VocabularyPack {
  /** Shown next to the suggestion, e.g. "react". */
  name: string
  detect?: RegExp
  /** Suggested anywhere a word starts. */
  globals?: CompletionItem[]
  /**
   * Suggested after a member trigger such as ".", keyed by the word before it
   * (e.g. "Math"). "*" lists members for receivers we don't know.
   */
  members?: Record<string, CompletionItem[]>
}

/**
 * Autocomplete for a language. Keywords come from `highlight`;
 * words the user has typed are added automatically.
 */
interface CompletionConfig {
  /** A single word character, e.g. /[\w$]/ for JavaScript or /[\w-]/ for CSS. Defaults to /[\w$]/. */
  wordChar?: RegExp
  /** What opens member suggestions, e.g. ["."] or ["::", "->"]. Defaults to ["."]. */
  memberTriggers?: string[]
  /** Vocabulary for languages without a service (JavaScript and TypeScript have one). */
  packs?: VocabularyPack[]
  /**
   * A real language service (e.g. TypeScript's). Started lazily; until it's
   * ready, and if it fails, suggestions fall back to keywords, packs and typed words.
   */
  service?: () => CompletionService
  /** The service's name, shown on the languages page, e.g. "TypeScript". Required with `service`. */
  serviceName?: string
  /** Characters that ask the service for suggestions, e.g. "." or a quote. */
  triggerCharacters?: string[]
  /** Passed to the service with each request, for services that handle several languages. */
  serviceMode?: string
}

/** Sections of the language picker, in the order they're shown. */
export const CATEGORIES = ['Web', 'Systems', 'Applications', 'Scripting', 'Data & config', 'Testing & QA', 'AI & LLM', 'Mainframe', 'Esoteric'] as const
type LanguageCategory = (typeof CATEGORIES)[number]

export interface Language {
  /** Stable id, used in storage keys. */
  id: string
  /** Display name, e.g. "JavaScript". */
  name: string
  /** The picker section it's listed under. */
  category: LanguageCategory
  /** Other names people search for, e.g. "golang" or "sql". */
  aliases?: string[]
  /**
   * For a framework track (Playwright, pytest): the language it's written in.
   * The track reuses that language's settings and adds its own snippets and
   * vocabulary.
   */
  basedOn?: string
  /**
   * Built from symbols, not words (Brainfuck). Such a language has no keywords
   * and word suggestions can't help, so rules R1, R5 and R9 adapt (see CLAUDE.md).
   */
  symbolic?: boolean
  /** File extension without the dot, e.g. "js". */
  extension: string
  /**
   * One line on what the snippets cover, written from the snippets themselves:
   * its page's description and intro (src/seo/site.ts) and the languages page.
   * A track sets its own, or it would repeat its base language's.
   */
  blurb: string
  /**
   * Where the auto-close pairs come from: VS Code's language-configuration.json,
   * or the most used extension where VS Code has none. Shown on the languages page.
   */
  autoCloseSource: string
  highlight: HighlightRules
  /** Width of one indentation level: spaces per level, or how wide a tab displays. Defaults to 2. */
  indentSize?: number
  /** Indent with tab characters (gofmt) instead of spaces. */
  indentWithTabs?: boolean
  /** Columns before the first indentation level: 7 for fixed-format COBOL, whose code starts at column 8. */
  indentOffset?: number
  /** Longest line the language allows, when shorter than the general limit (COBOL: 72). */
  maxLineLength?: number
  /** What auto-closes, as in VS Code. Defaults to (), [] and {}. */
  autoClosingPairs?: AutoClosingPair[]
  /** Characters after the caret that allow auto-closing. Defaults to VS Code's. */
  autoCloseBefore?: string
  completion?: CompletionConfig
  snippets: Snippet[]
}

/** A language's identity, in its meta.ts: enough for the picker, the pages and the address. */
export type LanguageMeta = Pick<Language, 'id' | 'name' | 'category' | 'aliases' | 'basedOn' | 'symbolic' | 'extension'>

/** A snippet without its text, for lists and counts. */
export type SnippetInfo = Pick<Snippet, 'name' | 'length'>

/** A language's identity and its snippets' names and lengths (snippetIndex.ts, loaded on demand); a full Language has this and more. */
export type LanguageInfo = LanguageMeta & { snippets: readonly SnippetInfo[] }

/**
 * What the engine uses when a language leaves a setting out. Everything that
 * reads these settings goes through settingsOf() rather than repeating them.
 */
export const LANGUAGE_DEFAULTS = {
  indentSize: 2,
  indentOffset: 0,
  /** R4: longest line, roughly what the editor shows on desktop without scrolling sideways. A language may only lower it. */
  maxLineLength: 88,
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
  ] as AutoClosingPair[],
  /** VS Code's default `autoCloseBefore`: only auto-close when the next character is one of these. */
  autoCloseBefore: ';:.,=}])> \n\t',
  wordChar: /[\w$]/,
  memberTriggers: ['.'],
  /**
   * TypeScript's default commit characters, for a completion list that names none
   * (src/lib/ts/completer.ts). A language without a service has no commit characters.
   */
  serviceCommitCharacters: ['.', ',', ';'],
  /** Added to every service entry's commit characters: VS Code's "complete function calls" is off by default. */
  callCommitCharacter: '(',
}

/** The settings settingsOf() fills in; any object with some of them will do. */
type LanguageSettings = Partial<Pick<Language, 'indentSize' | 'indentWithTabs' | 'indentOffset' | 'maxLineLength' | 'autoClosingPairs' | 'autoCloseBefore' | 'completion'>>

/** A language's settings with every default filled in. */
export function settingsOf(lang: LanguageSettings) {
  const c = lang.completion
  return {
    indentSize: lang.indentSize ?? LANGUAGE_DEFAULTS.indentSize,
    indentWithTabs: !!lang.indentWithTabs,
    indentOffset: lang.indentOffset ?? LANGUAGE_DEFAULTS.indentOffset,
    maxLineLength: Math.min(LANGUAGE_DEFAULTS.maxLineLength, lang.maxLineLength ?? LANGUAGE_DEFAULTS.maxLineLength),
    autoClosingPairs: lang.autoClosingPairs ?? LANGUAGE_DEFAULTS.autoClosingPairs,
    autoCloseBefore: lang.autoCloseBefore ?? LANGUAGE_DEFAULTS.autoCloseBefore,
    wordChar: c?.wordChar ?? LANGUAGE_DEFAULTS.wordChar,
    memberTriggers: c?.memberTriggers ?? LANGUAGE_DEFAULTS.memberTriggers,
    triggerCharacters: c?.triggerCharacters ?? [],
    // Every service today is TypeScript's (serviceName), so its commit characters stand for all;
    // a language with another service would need its own here.
    commitCharacters: c?.service ? [...LANGUAGE_DEFAULTS.serviceCommitCharacters, LANGUAGE_DEFAULTS.callCommitCharacter] : [],
  }
}

/** Shorthand for a vocabulary pack: items('append extend pop', 'method'). */
export const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels
    .split(/\s+/)
    .filter(Boolean)
    .map((label) => ({ label, kind }))
