import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import raw from './snippets.txt?raw'

export const brainfuck: Language = {
  ...meta,
  blurb: 'eight-symbol programs, from Hello World to uppercase conversion',
  autoCloseSource: 'Extension attilabuti.brainfuck-syntax',
  indentSize: 2,
  highlight: {
    keywords: [],
    // Any character that isn't a command is a comment.
    commands: {
      '+': 'num',
      '-': 'num',
      '<': 'fn',
      '>': 'fn',
      '[': 'kw',
      ']': 'kw',
      '.': 'str',
      ',': 'str',
    },
  },
  // VS Code has no built-in Brainfuck support; this is from the brainfuck-syntax
  // extension (attilabuti.brainfuck-syntax): only [ closes.
  autoClosingPairs: [{ open: '[', close: ']' }],
  // No words to complete: no packs, nothing opens member lists.
  completion: { wordChar: /\w/, memberTriggers: [] },
  snippets: parseSnippets(raw),
}
