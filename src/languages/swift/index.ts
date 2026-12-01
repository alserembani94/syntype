import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { packs } from './completions'
import raw from './snippets.txt?raw'

export const swift: Language = {
  ...meta,
  blurb: 'structs, protocols, optionals, Codable, async/await, actors and SwiftUI views',
  autoCloseSource: 'VS Code, `extensions/swift/language-configuration.json`',
  // Xcode's default: 4 spaces, braces on the same line.
  indentSize: 4,
  highlight: {
    keywords: [
      ...'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var'.split(
        ' ',
      ),
      ...'break case catch continue default defer do else fallthrough for guard if in repeat return switch throw throws try where while'.split(' '),
      ...'as is nil self Self super true false some any await async actor nonisolated mutating override final lazy weak unowned convenience required get set willSet didSet'.split(
        ' ',
      ),
      // Attributes and property wrappers: the identifier pattern below lets a name start with @.
      ...'@main @State @Binding @Observable @Published @MainActor @escaping @Sendable @ObservedObject @StateObject @Environment'.split(' '),
    ],
    types: 'Int Double Float Bool String Character Void Never Any AnyObject Optional Array Dictionary Set Data URL Error'.split(' '),
    identifier: '@?[A-Za-z_]\\w*',
    lineComments: ['//'],
    blockComments: [['/*', '*/']],
    strings: ['"'],
    multilineStrings: ['"""'],
  },
  // From VS Code's Swift language configuration (extensions/swift/language-configuration.json).
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string'] },
    { open: "'", close: "'", notIn: ['string'] },
    { open: '`', close: '`', notIn: ['string'] },
  ],
  // VS Code's Swift suggestions come from SourceKit-LSP, which needs the Swift toolchain:
  // none runs in the browser, so keywords, typed words and the packs in completions.ts.
  completion: {
    // @ is part of a word, so @main and @State match themselves (as Objective-C's @end).
    wordChar: /[\w@]/,
    memberTriggers: ['.'],
    packs,
  },
  snippets: parseSnippets(raw),
}
