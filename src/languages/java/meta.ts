import type { LanguageMeta } from '../types'

/** java's identity: what the first load knows about it (src/languages/catalog.ts). */
export const meta = {
  id: 'java',
  name: 'Java',
  category: 'Applications',
  aliases: ['jdk', 'java 21'],
  extension: 'java',
} satisfies LanguageMeta
