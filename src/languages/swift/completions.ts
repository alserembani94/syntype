import type { CompletionItem, SuggestionKind, VocabularyPack } from '../types'

/** Shorthand: items('print map', 'function'). */
const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/** A module, on when the snippet has `import <name>`. */
function module(name: string, globals: CompletionItem[], members: Record<string, CompletionItem[]> = {}): VocabularyPack {
  return { name, detect: new RegExp(`^\\s*import\\s+${name}\\b`, 'm'), globals, members }
}

/** The standard library, always available: always on. */
const stdlib: VocabularyPack = {
  name: 'Swift',
  globals: [
    ...items('print min max abs zip stride repeatElement precondition fatalError assert', 'function'),
    // The built-in types, as Swift's service offers them: after "let id: Int" the list then
    // shows Int itself, so Enter makes the new line (enterAccepts) instead of taking "internal".
    ...items('Int Double Float Bool String Character Void Never Any AnyObject Error', 'class'),
    ...items('Array Dictionary Set Optional Result Range ClosedRange Task TaskGroup Sendable Identifiable Hashable Equatable Comparable Codable Decodable Encodable CustomStringConvertible Sequence Collection', 'class'),
  ],
  members: {
    Task: items('sleep checkCancellation detached', 'method'),
    // Without a language service the type before "." is unknown: common collection,
    // string, optional and task members are offered.
    '*': [
      ...items('map compactMap flatMap filter reduce forEach sorted sort first last contains firstIndex lastIndex min max count isEmpty enumerated reversed prefix suffix dropFirst dropLast joined split', 'method'),
      ...items('append insert remove removeAll removeFirst removeLast keys values isMultiple description lowercased uppercased hasPrefix hasSuffix trimmingCharacters replacingOccurrences', 'method'),
      ...items('value cancel addTask toggle', 'method'),
      ...items('count first last isEmpty startIndex endIndex utf8', 'property'),
    ],
  },
}

export const packs: VocabularyPack[] = [
  stdlib,
  module('Foundation', [
    ...items('URL URLSession URLRequest HTTPURLResponse Data Date UUID JSONDecoder JSONEncoder NumberFormatter DateFormatter FileManager UserDefaults NotificationCenter Locale TimeZone Calendar', 'class'),
  ], {
    URLSession: items('shared', 'property'),
    JSONDecoder: items('KeyDecodingStrategy DateDecodingStrategy', 'class'),
    '*': [
      ...items('data decode encode appendingPathComponent appending absoluteString lastPathComponent pathExtension', 'method'),
      ...items('statusCode keyDecodingStrategy dateDecodingStrategy convertFromSnakeCase iso8601 shared', 'property'),
    ],
  }),
  module('SwiftUI', [
    ...items('View Text Button VStack HStack ZStack List ForEach NavigationStack NavigationLink TextField Toggle Image Label Spacer Form Section Color Font', 'class'),
    ...items('State Binding Observable Environment', 'class'),
  ], {
    '*': items('padding font foregroundStyle background frame navigationTitle onSubmit onAppear task sheet toolbar disabled bold', 'method'),
  }),
]
