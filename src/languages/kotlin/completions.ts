import type { CompletionItem, SuggestionKind, VocabularyPack } from '../types'

/** Shorthand: items('listOf mapOf', 'function'). */
const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/** The standard library, imported by default: always on. */
const stdlib: VocabularyPack = {
  name: 'kotlin',
  globals: [
    ...items('println print listOf mutableListOf setOf mutableSetOf mapOf mutableMapOf emptyList emptyMap arrayOf buildList buildString', 'function'),
    ...items('require requireNotNull check checkNotNull error repeat run runCatching lazy maxOf minOf', 'function'),
    ...items('List MutableList Set MutableSet Map MutableMap Pair Triple Result Sequence Comparable Iterable Collection Array', 'class'),
    ...items('Exception IllegalArgumentException IllegalStateException NoSuchElementException Throwable', 'class'),
  ],
  members: {
    // Without a language service the type before "." is unknown: common collection,
    // string, scope and result members are offered.
    '*': [
      ...items('map filter filterNot filterIsInstance forEach mapNotNull flatMap first firstOrNull last lastOrNull single find any all none count sum sumOf average min max minOf maxOf', 'method'),
      ...items('sorted sortedBy sortedByDescending sortedWith reversed distinct take drop chunked windowed zip groupBy associate associateBy associateWith partition fold reduce joinToString toList toMutableList toSet toMap toMutableMap mapValues mapKeys mapIndexed withIndex', 'method'),
      ...items('let also apply run takeIf takeUnless copy getOrElse getOrNull getOrDefault getOrPut orEmpty isEmpty isNotEmpty isNullOrEmpty isBlank', 'method'),
      ...items('trim split lines lowercase uppercase startsWith endsWith contains replace substring padStart format toInt toIntOrNull toDouble', 'method'),
      ...items('add remove put clear containsKey onSuccess onFailure getOrThrow', 'method'),
      ...items('size length keys values entries indices lastIndex message', 'property'),
    ],
  },
}

/** kotlinx.coroutines, on when the snippet imports from it. */
const coroutines: VocabularyPack = {
  name: 'kotlinx.coroutines',
  detect: /^\s*import\s+kotlinx\.coroutines\b/m,
  globals: [
    ...items('runBlocking launch async coroutineScope supervisorScope withContext withTimeout delay yield awaitAll', 'function'),
    ...items('flow flowOf emptyFlow', 'function'),
    ...items('CoroutineScope Job Deferred Dispatchers Flow StateFlow MutableStateFlow SharedFlow MutableSharedFlow Channel', 'class'),
    ...items('kotlinx coroutines', 'module'),
  ],
  members: {
    Dispatchers: items('Default IO Main Unconfined', 'property'),
    '*': [
      ...items('await join cancel collect emit map filter take onEach catch first toList launchIn stateIn flowOn debounce', 'method'),
      ...items('coroutines flow', 'module'),
    ],
  },
}

export const packs: VocabularyPack[] = [stdlib, coroutines]
