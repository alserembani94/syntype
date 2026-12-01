import type { Language } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { packs } from './completions'
import raw from './snippets.txt?raw'

export const objectivec: Language = {
  ...meta,
  blurb: 'classes, categories, blocks and GCD, table views, NSURLSession and Auto Layout',
  autoCloseSource: 'VS Code, `extensions/objective-c/language-configuration.json`',
  // Xcode's default indent; braces on the same line, as its templates write them.
  indentSize: 4,
  highlight: {
    keywords: [
      // C's keywords: Objective-C is a strict superset.
      ...'auto break case const continue default do else enum extern for goto if inline register restrict return sizeof static struct switch typedef typeof union volatile while'.split(
        ' ',
      ),
      // Directives: the identifier pattern below lets a name start with @ or #.
      ...'@interface @implementation @end @protocol @optional @required @property @synthesize @dynamic @class @selector @protocol @encode @autoreleasepool @try @catch @finally @throw @import @synchronized @available'.split(
        ' ',
      ),
      ...'#import #include #define #undef #if #ifdef #ifndef #elif #else #endif #pragma'.split(' '),
      ...'self super nil Nil YES NO NULL true false'.split(' '),
      // Property attributes, nullability and ownership qualifiers.
      ...'nonatomic atomic strong weak copy assign readonly readwrite getter setter nullable nonnull null_resettable class'.split(' '),
      ...'__weak __strong __block __unsafe_unretained __kindof _Nullable _Nonnull NS_ASSUME_NONNULL_BEGIN NS_ASSUME_NONNULL_END'.split(' '),
    ],
    types: [
      ...'void char short int long float double signed unsigned _Bool bool size_t'.split(' '),
      ...'id instancetype BOOL SEL IMP Class NSInteger NSUInteger CGFloat NSTimeInterval dispatch_once_t dispatch_queue_t'.split(' '),
    ],
    identifier: '[#@]?[A-Za-z_]\\w*',
    lineComments: ['//'],
    blockComments: [['/*', '*/']],
    // " strings (an @ before one stays outside the quote, as $ does in C#) and ' characters.
    strings: ['"', "'"],
  },
  // From VS Code's Objective-C language configuration (extensions/objective-c/
  // language-configuration.json): unlike C's, its quotes are only "notIn" strings.
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string'] },
    { open: "'", close: "'", notIn: ['string'] },
  ],
  // VS Code has no built-in Objective-C service (clangd and the C/C++ extension run a
  // compiler front end): keywords, typed words and a pack per imported framework.
  completion: {
    // @ is part of a word, so @end matches the directive @end rather than a fuzzy
    // match for "end" (NS_ASSUME_NONNULL_END), and @"…" and @[…] keep their @.
    wordChar: /[\w@]/,
    memberTriggers: ['.', '->'],
    packs,
  },
  snippets: parseSnippets(raw),
}
