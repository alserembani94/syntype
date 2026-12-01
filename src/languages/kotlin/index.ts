import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { packs } from './completions'
import raw from './snippets.txt?raw'

export const kotlin: Language = {
  ...meta,
  blurb: 'data and sealed classes, null safety, collections, scope functions and coroutines',
  autoCloseSource: 'Extensions mathiasfrohlich.Kotlin and fwcd.kotlin (identical pairs; VS Code has no built-in Kotlin support)',
  // Kotlin's coding conventions (and IntelliJ's default): 4 spaces, braces on the same line.
  indentSize: 4,
  highlight: {
    keywords: [
      // Hard keywords.
      ...'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while'.split(' '),
      // Soft keywords and modifiers, coloured where Kotlin code uses them.
      ...'by catch constructor finally get import init set where'.split(' '),
      ...'abstract annotation companion const data enum external final infix inline inner internal lateinit noinline open operator out override private protected public reified sealed suspend tailrec value vararg'.split(
        ' ',
      ),
    ],
    types: 'Int Long Short Byte Double Float Boolean Char String Unit Any Nothing'.split(' '),
    lineComments: ['//'],
    blockComments: [['/*', '*/']],
    // " strings and ' characters; """ raw strings span lines.
    strings: ['"', "'"],
    multilineStrings: ['"""'],
  },
  // VS Code has no built-in Kotlin support. Both widely used Kotlin extensions,
  // mathiasfrohlich.Kotlin (kotlin.configuration.json) and fwcd.kotlin
  // (language-configuration.json), have these same pairs; their "/*" → " */" pair is
  // left out, as C's and PHP's are: openers here are brackets and quotes.
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: "'", close: "'", notIn: ['string', 'comment'] },
    { open: '"', close: '"', notIn: ['string'] },
  ],
  // Kotlin's language servers (fwcd's, JetBrains') run on the JVM, so none runs in the
  // browser: keywords, typed words and the packs in completions.ts.
  completion: {
    wordChar: /\w/,
    memberTriggers: ['.'],
    packs,
  },
  snippets: parseSnippets(raw),
}
