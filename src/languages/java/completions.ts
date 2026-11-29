import type { CompletionItem, SuggestionKind, VocabularyPack } from '../types'

/** Shorthand: items('List Map', 'class'). */
const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/** A package, on when the snippet imports from it (`import java.util.List;` or `import java.util.*;`). */
function pkg(name: string, globals: CompletionItem[], members: Record<string, CompletionItem[]> = {}): VocabularyPack {
  return { name, detect: new RegExp(`^\\s*import\\s+${name.replace(/\./g, '\\.')}\\.(\\*|[A-Z]\\w*)\\s*;`, 'm'), globals, members }
}

/** java.lang, imported implicitly: always on. */
const lang: VocabularyPack = {
  name: 'java.lang',
  globals: [
    ...items('String StringBuilder Math System Integer Long Double Boolean Character Object Record Enum Thread Runnable Iterable Comparable AutoCloseable', 'class'),
    ...items('Exception RuntimeException IllegalArgumentException IllegalStateException NullPointerException UnsupportedOperationException IndexOutOfBoundsException InterruptedException', 'class'),
    ...items('Override FunctionalInterface Deprecated SuppressWarnings', 'class'),
  ],
  members: {
    System: [...items('out err in', 'property'), ...items('currentTimeMillis nanoTime getenv exit', 'method')],
    Math: [...items('abs max min round floor ceil sqrt pow hypot random clamp floorMod', 'method'), ...items('PI E', 'property')],
    String: items('valueOf format join', 'method'),
    Integer: [...items('parseInt valueOf compare sum max min toString', 'method'), ...items('MAX_VALUE MIN_VALUE', 'property')],
    Long: [...items('parseLong valueOf compare sum max min', 'method'), ...items('MAX_VALUE MIN_VALUE', 'property')],
    Double: items('parseDouble valueOf compare', 'method'),
    // Without a language service the type before "." is unknown: common String, collection,
    // stream, Optional and object members are offered.
    '*': [
      ...items('length charAt substring indexOf contains startsWith endsWith equals equalsIgnoreCase isEmpty isBlank trim strip split toUpperCase toLowerCase replace repeat formatted chars', 'method'),
      ...items('get put add addAll remove size clear containsKey getOrDefault putIfAbsent merge computeIfAbsent entrySet keySet values forEach iterator', 'method'),
      ...items('stream map filter flatMap sorted distinct limit skip collect toList reduce count anyMatch allMatch noneMatch findFirst min max sum mapToInt mapToLong average', 'method'),
      ...items('orElse orElseGet orElseThrow isPresent ifPresent ofNullable', 'method'),
      ...items('toString hashCode getClass compareTo println printf print append build join close', 'method'),
    ],
  },
}

export const packs: VocabularyPack[] = [
  lang,
  pkg(
    'java.util',
    [
      ...items('List ArrayList LinkedList Map HashMap LinkedHashMap TreeMap Set HashSet LinkedHashSet TreeSet Deque ArrayDeque Queue PriorityQueue', 'class'),
      ...items('Optional Objects Arrays Collections Comparator Iterator Scanner Random UUID', 'class'),
    ],
    {
      List: items('of copyOf', 'method'),
      Map: [...items('of entry copyOf ofEntries', 'method'), ...items('Entry', 'class')],
      Set: items('of copyOf', 'method'),
      Optional: items('of ofNullable empty', 'method'),
      Objects: items('requireNonNull equals hash isNull nonNull', 'method'),
      Arrays: items('asList sort stream fill copyOf', 'method'),
      Collections: items('sort unmodifiableList emptyList reverse shuffle', 'method'),
      Comparator: items('comparing comparingInt naturalOrder reverseOrder', 'method'),
    },
  ),
  pkg('java.util.stream', items('Collectors Stream IntStream LongStream', 'class'), {
    Collectors: items('toList toSet toMap groupingBy mapping counting joining partitioningBy summingInt', 'method'),
    Stream: items('of iterate generate concat', 'method'),
    IntStream: items('range rangeClosed of', 'method'),
  }),
  pkg('java.util.function', items('Function BiFunction Supplier Consumer Predicate UnaryOperator', 'interface')),
  pkg('java.util.concurrent', items('CompletableFuture ExecutorService Executors Future TimeUnit ConcurrentHashMap', 'class'), {
    CompletableFuture: items('supplyAsync runAsync allOf anyOf completedFuture', 'method'),
    Executors: items('newFixedThreadPool newVirtualThreadPerTaskExecutor newSingleThreadExecutor', 'method'),
  }),
  pkg('java.time', items('LocalDate LocalDateTime LocalTime Instant Duration Period DayOfWeek ZonedDateTime ZoneId', 'class'), {
    LocalDate: items('now of parse plusDays minusDays getDayOfWeek isBefore isAfter', 'method'),
    Duration: items('ofSeconds ofMinutes ofMillis between', 'method'),
  }),
  pkg('java.nio.file', items('Files Path Paths', 'class'), {
    Files: items('readString readAllLines writeString lines newBufferedReader newBufferedWriter exists createDirectories', 'method'),
    Path: items('of', 'method'),
  }),
  pkg('java.io', items('BufferedReader BufferedWriter IOException UncheckedIOException InputStream Reader', 'class')),
]
