import { items, type VocabularyPack } from '../types'

/**
 * What a Dockerfile's instructions take: their flags (after `--`), the cache and
 * bind mounts' options, and the health check's settings. The instructions
 * themselves are the highlight keywords, which suggestions offer already.
 * No word here may be what Enter takes at a snippet's line end (`source` for `src`,
 * matched fuzzily): src/languages/docker.test.ts plays every snippet to check.
 */
export const packs: VocabularyPack[] = [
  {
    name: 'Dockerfile',
    globals: [
      ...items('from chown chmod link mount platform network security exclude parents checksum interval timeout retries start-period start-interval', 'property'),
      ...items('type target id sharing required', 'property'),
      ...items('cache bind secret ssh tmpfs', 'enumMember'),
    ],
  },
]
