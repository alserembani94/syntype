import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { packs } from './completions'
import raw from './snippets.txt?raw'

export const java: Language = {
  ...meta,
  blurb: 'records, sealed types, pattern matching, streams, collectors and CompletableFuture',
  autoCloseSource: 'VS Code, `extensions/java/language-configuration.json`',
  // Oracle's code conventions and IntelliJ's default: 4 spaces, braces on the same line.
  indentSize: 4,
  highlight: {
    keywords: [
      ...'abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while'.split(
        ' ',
      ),
      // Contextual keywords, coloured as keywords where Java 21 code uses them.
      ...'record sealed permits non-sealed var yield'.split(' '),
      ...'true false null'.split(' '),
    ],
    types: 'boolean byte char short int long float double void'.split(' '),
    lineComments: ['//'],
    blockComments: [['/*', '*/']],
    // " strings and ' characters; """ text blocks span lines.
    strings: ['"', "'"],
    multilineStrings: ['"""'],
  },
  // From VS Code's Java language configuration (extensions/java/language-configuration.json).
  // Its "/**" → " */" pair is left out, as C's and PHP's are: openers here are brackets and quotes.
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string'] },
    { open: "'", close: "'", notIn: ['string'] },
  ],
  // VS Code's Java suggestions come from Red Hat's extension, which runs a Java language
  // server: none can run in the browser, so keywords, typed words and the packs in completions.ts.
  completion: {
    wordChar: /\w/,
    memberTriggers: ['.'],
    packs,
  },
  snippets: parseSnippets(raw),
}
