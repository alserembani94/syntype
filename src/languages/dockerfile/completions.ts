import { items, type VocabularyPack } from '../types'

/**
 * What a Dockerfile's instructions take: their flags (after `--`), the cache and
 * bind mounts' options, and the health check's settings. The instructions
 * themselves are the highlight keywords, which suggestions offer already.
 */
export const packs: VocabularyPack[] = [
  {
    name: 'Dockerfile',
    globals: [
      ...items('from chown chmod link mount platform interval timeout retries start-period', 'property'),
      ...items('type target source id sharing required', 'property'),
      ...items('cache bind secret ssh tmpfs', 'enumMember'),
      ...items('BUILDPLATFORM TARGETPLATFORM TARGETOS TARGETARCH', 'variable'),
    ],
  },
]
