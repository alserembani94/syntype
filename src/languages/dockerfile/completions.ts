import { items, type VocabularyPack } from '../types'

/**
 * What a Dockerfile's instructions take: their flags (after `--`), the cache and
 * bind mounts' options, and the health check's settings. The instructions
 * themselves are the highlight keywords, which suggestions offer already.
 * No word here may lengthen a word a snippet's line ends with (BUILDPLATFORM after
 * `AS build`): Enter would take it (src/languages/docker.test.ts).
 */
export const packs: VocabularyPack[] = [
  {
    name: 'Dockerfile',
    globals: [
      ...items('from chown chmod link mount platform network security exclude parents checksum interval timeout retries start-period start-interval', 'property'),
      ...items('type target source id sharing required', 'property'),
      ...items('cache bind secret ssh tmpfs', 'enumMember'),
    ],
  },
]
